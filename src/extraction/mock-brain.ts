// Rule-based stand-in for the model, used when MOCK_MODE=true or there is no API key.
// It returns the same shape as Claude's tool call ({ name, input }) so the rest of the pipeline is identical.
import { SchemaType } from './schemas';

type Rec = Record<string, any>;
interface Prov { path: string; status: 'extracted' | 'inferred'; evidence: string }
export interface MockResult { name: string; input: { record: Rec; provenance: Prov[]; ambiguities: string[] } }

const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM[s.toLowerCase()]);
const title = (s: string) => s.trim().replace(/\b\w/g, (c) => c.toUpperCase());
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const FREQ: Record<string, string> = { bd: 'twice daily', bid: 'twice daily', twice: 'twice daily', od: 'once daily', once: 'once daily', tds: 'thrice daily', tid: 'thrice daily', thrice: 'thrice daily', qid: 'four times daily' };

/** Dates: an ISO date is "extracted"; relative dates are computed from today, so "inferred". */
function parseDate(text: string, today: Date): { value: string; evidence: string; explicit: boolean } | undefined {
  let m = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (m) return { value: m[1], evidence: m[0], explicit: true };
  const at = (n: number) => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };
  if ((m = text.match(/day after tomorrow/i))) return { value: at(2), evidence: m[0], explicit: false };
  if ((m = text.match(/\btomorrow\b/i))) return { value: at(1), evidence: m[0], explicit: false };
  if ((m = text.match(/\btoday\b/i))) return { value: at(0), evidence: m[0], explicit: false };
  if ((m = text.match(/\bin (\d+|a|one|two|three|four|five|six|seven|ten) (day|week|month)s?\b/i))) {
    const n = num(m[1]) * (m[2].toLowerCase() === 'week' ? 7 : m[2].toLowerCase() === 'month' ? 30 : 1);
    return { value: at(n), evidence: m[0], explicit: false };
  }
  if ((m = text.match(/\b(?:next|on|this)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i))) {
    let n = (DAYS.indexOf(m[1].toLowerCase()) - today.getDay() + 7) % 7;
    if (n === 0) n = 7;
    return { value: at(n), evidence: m[0].trim(), explicit: false };
  }
  return undefined;
}

export function mockExtract(text: string, today: Date, locked: SchemaType | undefined, existing: Rec): MockResult {
  const lower = text.toLowerCase();
  const score = (words: string[]) => words.filter((w) => lower.includes(w)).length;
  const type: SchemaType =
    locked ??
    (score(['pincode', 'carton', 'weight', 'pickup', 'truck', 'shipment', 'kg', 'tonne', 'cargo', 'freight', 'hazardous']) >
    score(['patient', 'bp', 'fever', ' mg', 'diagnos', 'complain', 'prescri', 'medicine'])
      ? 'shipment'
      : 'consultation');
  const record: Rec = {};
  const provenance: Prov[] = [];
  const set = (path: string, value: unknown, evidence: string, status: 'extracted' | 'inferred' = 'extracted') => {
    const [k, sub] = path.split('.');
    if (status === 'inferred' && (sub ? existing[k]?.[sub] : existing[k]) !== undefined) return; // never weaken a known value
    if (sub) (record[k] ??= {})[sub] = value;
    else record[k] = value;
    provenance.push({ path, status, evidence: evidence.trim() });
  };
  type === 'consultation' ? consultation(text, today, existing, record, set, provenance) : shipment(text, today, set);
  return { name: `record_${type}`, input: { record, provenance, ambiguities: [] } };
}

type Set = (path: string, value: unknown, evidence: string, status?: 'extracted' | 'inferred') => void;

function consultation(text: string, today: Date, existing: Rec, record: Rec, set: Set, provenance: Prov[]) {
  let m: RegExpMatchArray | null;
  if ((m = text.match(/\bpatient\s+(?:name\s+(?:is\s+)?)?([a-z]+(?:\s[a-z]+)?)(?=\s*[,.]|\s+(?:id|mrn|is|aged|age|\d))/i))) set('patient_name', title(m[1]), m[0]);
  if ((m = text.match(/\b(?:id|mrn)\s*(?:is|:|number)?\s*([A-Z]{1,3}[- ]?\d[\d ]{2,})/i))) set('patient_id', m[1].replace(/[\s-]/g, '').toUpperCase(), m[0]);
  if ((m = text.match(/\b(\d{1,3})[- ]?(?:years?|yrs?)[- ]?old\b/i) ?? text.match(/\bage(?:d| is)?\s+(\d{1,3})\b/i))) set('age', Number(m[1]), m[0]);
  if ((m = text.match(/\b(female|male)\b/i))) set('sex', m[1].toLowerCase(), m[0]);
  else if ((m = text.match(/\b(he|his|him|man|boy)\b/i))) set('sex', 'male', m[0], 'inferred');
  else if ((m = text.match(/\b(she|her|woman|girl|lady)\b/i))) set('sex', 'female', m[0], 'inferred');
  if ((m = text.match(/(?:complain(?:s|ing)? of|came with|presenting with|presents with|c\/o|suffering from)\s+(?:a\s+)?(.+?)(?=\s+(?:for|since)\b|[.,;]|$)/i))) set('chief_complaint', m[1].trim(), m[0]);
  if ((m = text.match(/\b(?:for|since)\s+(\d+|a|an|one|two|three|four|five|six|seven|ten)\s+(day|week|month|year)s?\b/i))) {
    const n = num(m[1]);
    set('duration', `${n} ${m[2].toLowerCase()}${n > 1 ? 's' : ''}`, m[0]);
  }
  if ((m = text.match(/\bbp\s*(?:is|of|:)?\s*(\d{2,3})\s*(?:\/|over)\s*(\d{2,3})/i))) {
    set('vitals.bp_systolic', Number(m[1]), m[0]);
    set('vitals.bp_diastolic', Number(m[2]), m[0]);
  }

  const list = (key: string, items: string[], evidence: string) => {
    const merged: string[] = [...(existing[key] ?? [])];
    for (const it of items.map((x) => x.trim()).filter(Boolean)) {
      if (!merged.some((x) => x.toLowerCase() === it.toLowerCase())) {
        merged.push(it);
        provenance.push({ path: `${key}[${merged.length - 1}]`, status: 'extracted', evidence });
      }
    }
    if (merged.length) record[key] = merged;
  };
  const hist: string[] = [];
  for (const h of text.matchAll(/\bhistory of ([^.,;]+)/gi)) hist.push(h[1]);
  for (const h of text.matchAll(/\b(?:he|she|patient)\s+(?:is|was)\s+(?:a\s+)?((?:known\s+)?(?:diabetic|hypertensive|asthmatic))/gi)) hist.push(h[1]);
  if (hist.length) list('history', hist, text.match(/history of [^.,;]+|(?:he|she|patient)\s+(?:is|was)\s+(?:a\s+)?(?:known\s+)?(?:diabetic|hypertensive|asthmatic)/i)![0]);
  const famM = [...text.matchAll(/\b(father|mother|brother|sister|grandfather|grandmother|parents?)\s+(?:is|was|has|had|are|were)\s+(?:a\s+)?([^.,;]+)/gi)];
  if (famM.length) list('family_history', famM.map((x) => `${x[1].toLowerCase()} ${x[2].trim()}`), famM.map((x) => x[0]).join('; '));
  if ((m = text.match(/(?:ordered|advised|advise|investigations?|get done|tests?)\s*:?\s+(.+?)(?:\.|$)/i))) {
    const items = m[1].split(/,|\band\b/i).map((x) => x.trim()).filter((x) => x && !/^(?:review|follow)/i.test(x));
    list('investigations', items, m[0]);
  }
  if ((m = text.match(/diagnos(?:is|ed)(?:\s+(?:is|with|as))?\s*:?\s+(.+?)(?=[.,;]|\s+and\b|$)/i))) set('diagnosis', m[1].trim(), m[0]);
  if ((m = text.match(/(?:follow[- ]?up|review|come back)\b[^.]*/i))) {
    const d = parseDate(m[0], today);
    if (d) set('follow_up_date', d.value, d.evidence, d.explicit ? 'extracted' : 'inferred');
  }

  // Medications: "<start|continue|stop> <drug> [dose] [frequency]". Only what is said is filled in.
  const meds: Rec[] = (existing.medications ?? []).map((x: Rec) => ({ ...x }));
  const medRe = /\b(start(?:ed)?|begin|began|continue(?:d)?|stop(?:ped)?|prescribe(?:d)?|put on)\s+(?:him |her |the patient )?(?:on )?([A-Za-z][A-Za-z-]+)((?:\s+(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)|[a-z]+\s+(?:mg|mcg|g|ml)|(?:once|twice|thrice|bd|od|tds|tid|bid|qid)(?:\s+(?:a\s+)?(?:daily|day))?|at night|daily|every\s+\w+\s+hours?|\d+\s+times\s+(?:a\s+)?day))*)/gi;
  for (const mm of text.matchAll(medRe)) {
    const verb = mm[1].toLowerCase();
    const action = verb.startsWith('stop') ? 'stop' : verb.startsWith('continue') ? 'continue' : 'start';
    const name = mm[2].toLowerCase();
    let i = meds.findIndex((x) => x.name === name);
    if (i < 0) { meds.push({ name }); i = meds.length - 1; }
    const tail = mm[3] ?? '';
    const prov = (f: string, v: unknown, e: string) => { meds[i][f] = v; provenance.push({ path: `medications[${i}].${f}`, status: 'extracted', evidence: e }); };
    provenance.push({ path: `medications[${i}].name`, status: 'extracted', evidence: mm[0].trim() });
    prov('action', action, verb);
    const dose = tail.match(/\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)/i);
    if (dose) prov('dose', dose[0].replace(/\s+/g, ' '), dose[0]);
    const fq = tail.match(/\b(once|twice|thrice|bd|od|tds|tid|bid|qid)\b/i);
    if (fq) prov('frequency', FREQ[fq[1].toLowerCase()], fq[0]);
    else if ((m = tail.match(/at night|daily|every\s+\w+\s+hours?|\d+\s+times\s+(?:a\s+)?day/i))) prov('frequency', m[0].toLowerCase(), m[0]);
  }
  // "Metformin 500 mg twice daily" with no verb: fill in blanks of a drug already on the list.
  meds.forEach((med, i) => {
    const mm = text.match(new RegExp(`\\b${med.name}\\b((?:\\s+(?:\\d+(?:\\.\\d+)?\\s*(?:mg|mcg|g|ml|iu)|(?:once|twice|thrice|bd|od|tds|tid|bid|qid)(?:\\s+(?:a\\s+)?(?:daily|day))?|at night|daily))+)`, 'i'));
    if (!mm) return;
    const dose = mm[1].match(/\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)/i);
    const fq = mm[1].match(/\b(once|twice|thrice|bd|od|tds|tid|bid|qid)\b/i);
    if (dose && !med.dose) { med.dose = dose[0].replace(/\s+/g, ' '); provenance.push({ path: `medications[${i}].dose`, status: 'extracted', evidence: dose[0] }); }
    if (fq && !med.frequency) { med.frequency = FREQ[fq[1].toLowerCase()]; provenance.push({ path: `medications[${i}].frequency`, status: 'extracted', evidence: fq[0] }); }
  });
  if (meds.length) record.medications = meds;
}

function shipment(text: string, today: Date, set: Set) {
  let m: RegExpMatchArray | null;
  if ((m = text.match(/\b(?:this is|i am|i'm|my name is|name is|speaking)\s+([A-Za-z]+(?:\s[A-Z][a-z]+)?)(?=\s+(?:from|of|at|here|calling)\b|[,.])/i))) set('customer_name', title(m[1]), m[0]);
  if ((m = text.match(/\b(?:from|of|with)\s+((?:[A-Z][\w&.]*)(?:\s+[A-Z][\w&.]*)*)(?=\s*[,.])/) ?? text.match(/\bcompany\s+(?:is\s+)?([A-Za-z][\w&. ]+?)(?=[,.])/i))) {
    if (!/^\d/.test(m[1])) set('company', m[1].trim(), m[0]);
  }
  if ((m = text.match(/\b(?:phone|mobile|number|contact|call)[^\d+]{0,20}(\+?\d[\d ()-]{8,}\d)/i) ?? text.match(/(\+?\d[\d ]{9,13}\d)/))) {
    const digits = m[1].replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 13 && !/^\d{6}$/.test(digits)) set('contact_phone', m[1].replace(/[^\d+]/g, ''), m[1]);
  }
  if ((m = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/))) set('contact_email', m[0], m[0]);

  if ((m = text.match(/\bfrom\s+([A-Za-z ]+?)\s*,?\s*(\d{6})\s*,?\s*to\s+([A-Za-z ]+?)\s*,?\s*(\d{6})\b/i))) {
    set('origin_city', title(m[1]), m[0]);
    set('origin_pincode', m[2], m[0]);
    set('destination_city', title(m[3]), m[0]);
    set('destination_pincode', m[4], m[0]);
  } else if ((m = text.match(/\bfrom\s+([A-Za-z ]+?)\s+to\s+([A-Za-z]+(?: [A-Za-z]+)?)(?=[\s,.]|$)/i))) {
    set('origin_city', title(m[1]), m[0]);
    set('destination_city', title(m[2]), m[0]);
  }
  if ((m = text.match(/\b(\d+)\s+(cartons?|boxes|pallets?|drums?|crates?|bags?|packages?|parcels?|bundles?)\b(?:\s+of\s+([a-z ]+?)(?=[,.;]|\s+(?:about|weighing|weight|from|total|of)\b|$))?/i))) {
    set('package_count', Number(m[1]), m[0]);
    set('package_type', m[2].toLowerCase().replace(/^boxes$/, 'box').replace(/s$/, ''), m[0]);
    if (m[3]) set('commodity', m[3].trim(), m[0]);
  }
  if (!/commodity/.test(JSON.stringify(text)) && (m = text.match(/\b(?:commodity|material|goods|shipping|ship|moving|move|send)\s*(?:is|are|:)?\s+(?:some\s+)?([a-z ]{3,40}?)(?=[,.;]|\s+(?:from|weighing|about|to)\b|$)/i))) {
    if (!/^\d/.test(m[1])) set('commodity', m[1].trim(), m[0]);
  }
  if ((m = text.match(/(\d+(?:\.\d+)?)\s*(tonnes?|tons?|quintals?|kgs?|kilograms?)\b/i))) {
    const n = Number(m[1]);
    const u = m[2].toLowerCase();
    if (u.startsWith('k')) set('weight_kg', n, m[0]);
    else set('weight_kg', n * (u.startsWith('q') ? 100 : 1000), `${m[0]} (converted to kg)`, 'inferred');
  }
  if ((m = text.match(/\b\d+\s*(?:x|by)\s*\d+(?:\s*(?:x|by)\s*\d+)?\s*(?:cm|mm|m|inch(?:es)?|ft)\b/i))) set('dimensions', m[0], m[0]);
  if ((m = text.match(/\b(?:non[- ]?hazardous|not\s+(?:a\s+)?(?:hazardous|dangerous)|no\s+hazardous)/i))) set('hazardous', false, m[0]);
  else if ((m = text.match(/\bhazardous|dangerous goods\b/i))) set('hazardous', true, m[0]);
  if ((m = text.match(/\b(?:pick\s?-?up|collect|loading)\b[^.]*/i))) {
    const d = parseDate(m[0], today);
    if (d) set('pickup_date', d.value, d.evidence, d.explicit ? 'extracted' : 'inferred');
  }
  if ((m = text.match(/\b(mini truck|tempo|container|trailer|lorry|pickup van|\d+\s*ft(?:\s+\w+)?|truck)\b/i))) set('vehicle_type', m[0].trim(), m[0]);
  if ((m = text.match(/\b(?:no|don't need|do not need|without)\s+insurance|insurance\s+(?:is\s+)?not\s+(?:needed|required)/i))) set('insurance_required', false, m[0]);
  else if ((m = text.match(/\binsurance\b[^.]*/i))) set('insurance_required', true, m[0]);
}
