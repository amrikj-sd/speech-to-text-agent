import { Injectable, Logger, NotFoundException, BadGatewayException, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'crypto';
import { mockExtract } from './mock-brain';
import { Provenance, SCHEMAS, STATUS_MEANING, Span, SchemaDef, SchemaType, buildFields, buildStructured, leaves } from './schemas';

interface Session {
  type?: SchemaType;
  record: Record<string, any>;
  prov: Record<string, Provenance>;
  transcript: string[];
  trace: TraceEntry[];
}

export interface TraceEntry {
  turn: number;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  engine: string;
  inputChars: number;
}

const SYSTEM = `You turn dictated speech (already transcribed, or typed free text) into a structured record by calling exactly one record_* tool.
Today is {{TODAY}}.

Rules:
- Every value you return needs a state in "provenance" (one entry per leaf path, e.g. "age", "vitals.bp_systolic", "medications[0].dose", "family_history[0]"):
  * extracted = stated explicitly in the speech. "evidence" MUST be the exact words copied from the speech/text.
  * inferred = not stated outright but derived or assumed from what was said (sex from "he", "tomorrow" -> a date, tonnes -> kg, "BD" -> twice daily, city from a pincode, hazardous=false from "just tiles"). "evidence" = the words it was derived from plus a few words of reasoning.
  * Anything neither stated nor safely derivable is MISSING: leave it out of the record and do not list it in provenance.
- Never infer or invent patient_id, doses, drug names, diagnosis, phone numbers, emails, pincodes or vitals. If it was not said, it is missing.
- Never turn a guess into "extracted". When unsure between extracted and inferred, choose inferred.
- Speech transcripts are messy: fix obvious recognition slips (e.g. "p one oh two three four" -> "P10234" only if clearly spelled out), spoken numbers ("forty five" -> 45), "one twenty over eighty" -> 120/80, relative dates ("next Monday", "in two weeks") -> YYYY-MM-DD using today's date.
- Normalise units: weight to kg, durations as short phrases, sex to the enum.
- You are given the record collected so far. Return the FULL updated record: keep everything already captured unless the speaker corrects it, and add the new information.
- If something was said but is ambiguous or contradictory (unclear drug dose, two different pincodes, mumbled number), leave that field out and describe the problem in "ambiguities".
- The input may be a doctor-patient conversation (turns labelled "Doctor:" / "Patient:", or unlabelled) instead of a dictated note. Combine both speakers: the patient usually gives name, ID, age, sex, complaint, duration and history; the doctor gives vitals, medications, investigations, diagnosis and follow-up. What a patient says about themselves counts as stated. Ignore small talk. Evidence quotes must be the exact words without the speaker label.
- Medications: one entry per drug. In a conversation, only drugs the doctor starts, continues or stops are medications; set action to continue/stop only if the doctor says so. action is start / continue / stop only if clear from speech.`;

@Injectable()
export class ExtractionService {
  private readonly log = new Logger(ExtractionService.name);
  private client?: Anthropic;
  private readonly model: string;
  private readonly geminiKey?: string;
  private readonly geminiModel: string;
  /** Which brain answers: Gemini, Claude, or the rule-based stub. */
  readonly mode: 'gemini' | 'claude' | 'mock';
  private readonly sessions = new Map<string, Session>();

  constructor(config: ConfigService) {
    const anthropicKey = config.get<string>('ANTHROPIC_API_KEY');
    this.geminiKey = config.get<string>('GEMINI_API_KEY') || undefined;
    this.geminiModel = config.get<string>('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
    const forceMock = ['true', '1'].includes(String(config.get('MOCK_MODE')).toLowerCase());
    const want = (config.get<string>('LLM_PROVIDER') ?? '').toLowerCase();
    // Order: MOCK_MODE wins; else LLM_PROVIDER if set; else Gemini key, then Anthropic key; else mock.
    if (forceMock) this.mode = 'mock';
    else if (want === 'gemini') this.mode = this.geminiKey ? 'gemini' : 'mock';
    else if (want === 'claude' || want === 'anthropic') this.mode = anthropicKey ? 'claude' : 'mock';
    else this.mode = this.geminiKey ? 'gemini' : anthropicKey ? 'claude' : 'mock';
    if (this.mode === 'mock') this.log.warn('MOCK MODE: a rule-based stub replaces the model, results are approximate (set GEMINI_API_KEY or ANTHROPIC_API_KEY and MOCK_MODE=false)');
    else this.log.log(`Using ${this.mode === 'gemini' ? `Gemini (${this.geminiModel})` : 'Claude'}`);
    if (this.mode === 'claude') this.client = new Anthropic({ apiKey: anthropicKey });
    this.model = config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5';
  }

  get(id: string) {
    const s = this.sessions.get(id);
    if (!s) throw new NotFoundException('Unknown session');
    return this.view(id, s, []);
  }

  reset(id: string) {
    return { cleared: this.sessions.delete(id) };
  }

  async extract(text: string, requested: 'auto' | SchemaType, sessionId: string = randomUUID()) {
    const startedAt = new Date();
    const session = this.sessions.get(sessionId) ?? { record: {}, prov: {}, transcript: [], trace: [] };

    // Once a session has a type it is locked, unless the caller explicitly asks for another one (then start fresh).
    if (requested !== 'auto' && session.type && session.type !== requested) {
      session.record = {};
      session.prov = {};
      session.transcript = [];
      session.trace = [];
    }
    const locked: SchemaType | undefined = requested !== 'auto' ? requested : session.type;
    const defs: SchemaDef[] = locked ? [SCHEMAS[locked]] : Object.values(SCHEMAS);

    const tools: Anthropic.Tool[] = defs.map((d) => ({
      name: `record_${d.type}`,
      description: d.description,
      input_schema: {
        type: 'object',
        properties: {
          record: { type: 'object', properties: d.properties },
          provenance: {
            type: 'array',
            description: 'One entry for every value present in record',
            items: {
              type: 'object',
              properties: {
                path: { type: 'string' },
                status: { type: 'string', enum: ['extracted', 'inferred'] },
                evidence: { type: 'string', description: 'extracted: exact quote from the speech. inferred: source words + reasoning' },
              },
              required: ['path', 'status', 'evidence'],
            },
          },
          ambiguities: { type: 'array', items: { type: 'string' }, description: 'Things that were said but unclear or contradictory' },
        },
        required: ['record', 'provenance'],
      },
    }));

    const prompt =
      (Object.keys(session.record).length ? `Record so far:\n${JSON.stringify(session.record)}\n\n` : '') +
      `New speech / text:\n"""${text}"""`;

    const system = SYSTEM.replace('{{TODAY}}', new Date().toISOString().slice(0, 10));
    let call: { name: string; input: unknown };
    if (this.mode === 'mock') call = mockExtract(text, new Date(), locked, session.record);
    else if (this.mode === 'gemini') call = await this.callGemini(system, prompt, tools);
    else call = await this.callClaude(system, prompt, tools);
    const type = call.name.replace('record_', '') as SchemaType;
    const input = call.input as { record?: Record<string, any>; provenance?: (Provenance & { path: string })[]; ambiguities?: string[] };

    if (session.type && session.type !== type) {
      session.record = {};
      session.prov = {};
      session.transcript = [];
      session.trace = [];
    }
    session.type = type;
    const before = valueMap(SCHEMAS[type], session.record);
    // Top-level merge: new values override, anything the model left out is kept.
    session.record = pruneEmpty({ ...session.record, ...(input.record ?? {}) });
    session.transcript.push(text);

    // Provenance: take what the model reported now, keep old entries only where the value did not change.
    const reported = new Map((input.provenance ?? []).map((p) => [p.path, p]));
    const after = valueMap(SCHEMAS[type], session.record);
    const prov: Record<string, Provenance> = {};
    for (const [path, value] of after) {
      const r = reported.get(path);
      // A value that did not change keeps its original state and evidence, even if the model re-reports it.
      if (before.get(path) === value && session.prov[path]) prov[path] = session.prov[path];
      else if (r) prov[path] = this.checkProvenance(r, session.transcript);
    }
    session.prov = prov;
    const endedAt = new Date();
    session.trace.push({
      turn: session.transcript.length - 1,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationMs: endedAt.getTime() - startedAt.getTime(),
      engine: this.mode === 'gemini' ? `gemini:${this.geminiModel}` : this.mode === 'claude' ? `claude:${this.model}` : 'mock',
      inputChars: text.length,
    });
    this.sessions.set(sessionId, session);
    return this.view(sessionId, session, input.ambiguities ?? []);
  }

  private async callClaude(system: string, prompt: string, tools: Anthropic.Tool[]) {
    let res: Anthropic.Message;
    try {
      res = await this.client!.messages.create({
        model: this.model,
        max_tokens: 2048,
        system,
        tools,
        tool_choice: { type: 'any' },
        messages: [{ role: 'user', content: prompt }],
      });
    } catch (e) {
      this.log.error((e as Error).message);
      throw new BadGatewayException('The language model call failed');
    }
    const tu = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (!tu) throw new BadGatewayException('Model returned no structured output');
    return { name: tu.name, input: tu.input };
  }

  /** Gemini via REST function calling (no extra dependency). */
  private async callGemini(system: string, prompt: string, tools: Anthropic.Tool[]) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent`;
    let res!: Response;
    // Gemini's free tier often answers 503 ("high demand") for a moment; retry a couple of times before giving up.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': this.geminiKey! },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.input_schema })) }],
            toolConfig: { functionCallingConfig: { mode: 'ANY' } },
            generationConfig: { temperature: 0, maxOutputTokens: 4096 },
          }),
        });
      } catch (e) {
        this.log.error((e as Error).message);
        throw new BadGatewayException('Could not reach the Gemini API');
      }
      if (res.status !== 503 || attempt === 2) break;
      this.log.warn(`Gemini 503, retrying (${attempt + 1}/2)`);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.error(`Gemini ${res.status}: ${body?.error?.message ?? 'unknown error'}`);
      if (res.status === 429) throw new HttpException('Gemini free-tier rate limit reached. Wait a minute and try again.', 429);
      throw new BadGatewayException(`Gemini call failed (${res.status}): ${body?.error?.message ?? 'unknown error'}`);
    }
    const fc = body?.candidates?.[0]?.content?.parts?.find((p: any) => p.functionCall)?.functionCall;
    if (!fc) throw new BadGatewayException('Gemini returned no structured output');
    return { name: fc.name as string, input: fc.args ?? {} };
  }

  /**
   * "extracted" is only believed if the quoted evidence really appears in what was said; otherwise it is downgraded.
   * Also records where in the source the evidence sits (turn + start/end character offsets).
   */
  private checkProvenance(p: Provenance, transcript: string[]): Provenance {
    // Models sometimes wrap the quote, e.g. extracted: "98450 12345". Strip the label and quote marks.
    const evidence = (p.evidence ?? '').replace(/^\s*(?:extracted|inferred)\s*:\s*/i, '');
    const raw = evidence.replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, '');
    // For inferred values the evidence is "source words + reasoning", so also try just the part before the reasoning.
    const candidates = p.status === 'extracted' ? [raw] : [raw, raw.split(/\s*(?:->|\u2192|\(|;| - |:)/)[0]];
    let span: Span | undefined;
    for (const c of candidates) if (!span && c.trim().length >= 2) span = locate(c, transcript);

    if (p.status === 'extracted' && !span) {
      const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const q = norm(raw);
      if (!q || !transcript.map(norm).join('').includes(q)) {
        return { status: 'inferred', evidence: `${evidence} (quote not found in source, treated as inferred)`.trim() };
      }
    }
    return { status: p.status === 'extracted' ? 'extracted' : 'inferred', evidence, span };
  }

  private view(sessionId: string, s: Session, ambiguities: string[]) {
    if (!s.type) return { sessionId, mode: this.mode, turns: [], trace: [], schema: undefined, fields: [], record: {}, summary: emptySummary(), complete: false, ambiguities };
    const fields = buildFields(SCHEMAS[s.type], s.record, s.prov);
    const count = (st: string) => fields.filter((f) => f.status === st).length;
    const missingRequired = fields.filter((f) => f.status === 'missing' && f.required).map((f) => f.path);
    return {
      sessionId,
      mode: this.mode,
      schema: s.type,
      fields,
      record: orderLike(SCHEMAS[s.type].properties, s.record),
      turns: s.transcript,
      trace: s.trace,
      statusMeaning: STATUS_MEANING,
      structured: {
        meta: {
          schema: s.type,
          complete: missingRequired.length === 0,
          engine: s.trace[s.trace.length - 1]?.engine,
          turns: s.transcript.length,
          generated_at: s.trace[s.trace.length - 1]?.endedAt,
          counts: { extracted: count('extracted'), inferred: count('inferred'), missing: count('missing') },
          missing_required: missingRequired,
          inferred_to_confirm: fields.filter((f) => f.status === 'inferred').map((f) => f.path),
        },
        data: buildStructured(SCHEMAS[s.type], fields),
      },
      summary: {
        extracted: count('extracted'),
        inferred: count('inferred'),
        missing: count('missing'),
        missingRequired,
        inferredToConfirm: fields.filter((f) => f.status === 'inferred').map((f) => f.path),
      },
      complete: missingRequired.length === 0,
      ambiguities,
    };
  }
}

function pruneEmpty(v: any): any {
  if (Array.isArray(v)) return v.map(pruneEmpty);
  if (v && typeof v === 'object') {
    const out: Record<string, any> = {};
    for (const [k, x] of Object.entries(v)) {
      const p = pruneEmpty(x);
      if (p === null || p === undefined || p === '') continue;
      if (typeof p === 'object' && !Array.isArray(p) && Object.keys(p).length === 0) continue;
      out[k] = p;
    }
    return out;
  }
  return v;
}

const emptySummary = () => ({ extracted: 0, inferred: 0, missing: 0, missingRequired: [] as string[], inferredToConfirm: [] as string[] });
const valueMap = (def: SchemaDef, record: Record<string, any>) =>
  new Map(leaves(def, record).filter((l) => l.value !== undefined).map((l) => [l.path, JSON.stringify(l.value)] as const));

/** Re-orders a record's keys to follow the schema (models return keys in arbitrary order). */
function orderLike(props: Record<string, any>, value: any): any {
  if (Array.isArray(value)) return value.map((v) => orderLike(props, v));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, any> = {};
  for (const k of Object.keys(props)) {
    if (!(k in value)) continue;
    const p = props[k];
    out[k] = p.type === 'object' ? orderLike(p.properties, value[k]) : p.type === 'array' && p.items?.type === 'object' ? (value[k] as any[]).map((v) => orderLike(p.items.properties, v)) : value[k];
  }
  return out;
}

/** Finds `quote` in the source turns (latest turn first), whole-word and case/spacing/punctuation-insensitive. Returns original offsets. */
function locate(quote: string, turns: string[]): Span | undefined {
  const norm = (t: string) => {
    let out = '';
    const map: number[] = [];
    let gap = true;
    for (let i = 0; i < t.length; i++) {
      if (/[\p{L}\p{N}]/u.test(t[i])) { out += t[i].toLowerCase(); map.push(i); gap = false; }
      else if (!gap) { out += ' '; map.push(i); gap = true; }
    }
    return { out, map };
  };
  const q = norm(quote).out.trim();
  if (!q) return undefined;
  for (let turn = turns.length - 1; turn >= 0; turn--) {
    const { out, map } = norm(turns[turn]);
    for (let i = out.indexOf(q); i >= 0; i = out.indexOf(q, i + 1)) {
      const before = i === 0 || out[i - 1] === ' ';
      const after = i + q.length === out.length || out[i + q.length] === ' ';
      if (before && after) return { turn, start: map[i], end: map[i + q.length - 1] + 1 };
    }
  }
  return undefined;
}
