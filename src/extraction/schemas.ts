export type SchemaType = 'consultation' | 'shipment';

export interface SchemaDef {
  type: SchemaType;
  description: string;
  /** JSON schema of the record. Nothing is marked required here so the model can omit what was not said. */
  properties: Record<string, any>;
  /** Required paths, validated server-side. `a[].b` means field b of every item in array a. */
  required: string[];
}

const str = (description: string) => ({ type: 'string', description });
const int = (description: string) => ({ type: 'integer', description });

export const SCHEMAS: Record<SchemaType, SchemaDef> = {
  consultation: {
    type: 'consultation',
    description: 'A doctor-patient clinical consultation note dictated by a clinician.',
    properties: {
      patient_name: str('Full name of the patient'),
      patient_id: str('Patient ID / MRN exactly as spoken, e.g. "P-10234"'),
      age: int('Age in years'),
      sex: { type: 'string', enum: ['male', 'female', 'other'] },
      chief_complaint: str('Main reason for the visit, short phrase'),
      duration: str('How long the complaint has lasted, e.g. "3 days"'),
      vitals: {
        type: 'object',
        properties: { bp_systolic: int('Systolic mmHg'), bp_diastolic: int('Diastolic mmHg') },
      },
      history: { type: 'array', items: { type: 'string' }, description: 'Past medical history items, one per entry' },
      family_history: { type: 'array', items: { type: 'string' }, description: 'Family history items, e.g. "father diabetic", one per entry' },
      medications: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: str('Drug name'),
            dose: str('Dose with unit, e.g. "500 mg"'),
            frequency: str('e.g. "twice daily", "BD", "at night"'),
            action: { type: 'string', enum: ['start', 'continue', 'stop'] },
          },
        },
      },
      investigations: { type: 'array', items: { type: 'string' }, description: 'Tests / scans ordered' },
      diagnosis: str('Diagnosis or working diagnosis'),
      follow_up_date: str('YYYY-MM-DD'),
    },
    required: ['patient_name', 'patient_id', 'age', 'sex', 'chief_complaint', 'duration', 'medications[].name', 'medications[].dose', 'medications[].frequency'],
  },
  shipment: {
    type: 'shipment',
    description: 'A freight / courier shipment booking request taken from a customer.',
    properties: {
      customer_name: str('Name of the person booking'),
      company: str('Company name'),
      contact_phone: str('Phone number, digits as spoken'),
      contact_email: str('Email address'),
      origin_city: str('Pickup city'),
      origin_pincode: str('Pickup 6-digit pincode'),
      destination_city: str('Delivery city'),
      destination_pincode: str('Delivery 6-digit pincode'),
      commodity: str('What is being shipped'),
      package_type: str('e.g. carton, pallet, drum, crate'),
      package_count: int('Number of packages'),
      weight_kg: { type: 'number', description: 'Total weight in kilograms (convert tonnes/lbs)' },
      dimensions: str('e.g. "120x80x100 cm"'),
      hazardous: { type: 'boolean', description: 'true only if said hazardous / dangerous goods; false only if explicitly said not' },
      pickup_date: str('YYYY-MM-DD'),
      vehicle_type: str('e.g. mini truck, 32 ft container'),
      insurance_required: { type: 'boolean' },
    },
    required: [
      'customer_name', 'company', 'contact_phone', 'origin_city', 'origin_pincode', 'destination_city',
      'destination_pincode', 'commodity', 'package_count', 'weight_kg', 'hazardous', 'pickup_date',
    ],
  },
};

export type FieldStatus = 'extracted' | 'inferred' | 'missing';
export interface Span { turn: number; start: number; end: number }
export interface Provenance { status: 'extracted' | 'inferred'; evidence?: string; span?: Span }
export const STATUS_MEANING: Record<FieldStatus, string> = {
  extracted: 'Explicitly in source',
  inferred: 'Something which has been derived or assumed',
  missing: 'Not stated in the source and not derivable from it',
};
export interface Field { path: string; value?: unknown; status: FieldStatus; meaning: string; evidence?: string; source?: Span; required: boolean }

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const generic = (path: string) => path.replace(/\[\d+\]/g, '[]');

/** Every leaf the form has, in schema order, with its value from `record` (missing leaves have no value). */
export function leaves(def: SchemaDef, record: Record<string, any>): { path: string; value?: unknown }[] {
  const out: { path: string; value?: unknown }[] = [];
  const push = (path: string, value: unknown) => out.push(isBlank(value) ? { path } : { path, value });
  for (const [k, p] of Object.entries<any>(def.properties)) {
    const v = record[k];
    if (p.type === 'object') {
      for (const sub of Object.keys(p.properties)) push(`${k}.${sub}`, v?.[sub]);
    } else if (p.type === 'array') {
      const items: any[] = Array.isArray(v) ? v.filter((x) => !isBlank(x)) : [];
      if (!items.length) out.push({ path: k });
      else if (p.items.type === 'object') {
        items.forEach((it, i) => Object.keys(p.items.properties).forEach((f) => push(`${k}[${i}].${f}`, it?.[f])));
      } else items.forEach((it, i) => push(`${k}[${i}]`, it));
    } else push(k, v);
  }
  return out;
}

/** Builds the three-state view: extracted / inferred / missing for every field of the form. */
export function buildFields(def: SchemaDef, record: Record<string, any>, prov: Record<string, Provenance>): Field[] {
  return leaves(def, record).map(({ path, value }) => {
    const required = def.required.includes(generic(path));
    if (value === undefined) return { path, status: 'missing' as const, meaning: STATUS_MEANING.missing, required };
    // A value with no provenance cannot be claimed as explicitly said.
    const p = prov[path] ?? { status: 'inferred' as const, evidence: 'no source reported' };
    return { path, value, status: p.status, meaning: STATUS_MEANING[p.status], evidence: p.evidence, source: p.span, required };
  });
}

/** Sections used to group fields in the structured JSON (and mirrored by the UI). */
export const SECTIONS: Record<SchemaType, [string, string[]][]> = {
  consultation: [
    ['patient', ['patient_name', 'patient_id', 'age', 'sex']],
    ['visit', ['chief_complaint', 'duration', 'vitals']],
    ['history', ['history', 'family_history']],
    ['medications', ['medications']],
    ['plan', ['investigations', 'diagnosis', 'follow_up_date']],
  ],
  shipment: [
    ['customer', ['customer_name', 'company', 'contact_phone', 'contact_email']],
    ['route', ['origin_city', 'origin_pincode', 'destination_city', 'destination_pincode', 'pickup_date']],
    ['cargo', ['commodity', 'package_type', 'package_count', 'weight_kg', 'dimensions', 'hazardous']],
    ['booking', ['vehicle_type', 'insurance_required']],
  ],
};

const leaf = (f: Field) =>
  f.status === 'missing'
    ? { value: null, status: f.status, meaning: f.meaning, required: f.required }
    : { value: f.value, status: f.status, meaning: f.meaning, evidence: f.evidence, source: f.source, required: f.required };

/** Sectioned JSON where every field is {value, status, meaning, evidence, source, required}. */
export function buildStructured(def: SchemaDef, fields: Field[]) {
  const data: Record<string, any> = {};
  for (const [section, keys] of SECTIONS[def.type]) {
    const sec: Record<string, any> = {};
    for (const key of keys) {
      const fs = fields.filter((f) => f.path.split(/[.\[]/)[0] === key);
      if (!fs.length) continue;
      const prop = def.properties[key];
      if (prop.type === 'object') {
        sec[key] = Object.fromEntries(fs.map((f) => [f.path.slice(key.length + 1), leaf(f)]));
      } else if (prop.type === 'array') {
        if (fs.length === 1 && fs[0].path === key) sec[key] = leaf(fs[0]); // nothing captured for this list
        else if (prop.items.type === 'object') {
          const items: Record<string, any>[] = [];
          for (const f of fs) {
            const m = f.path.match(/^\w+\[(\d+)\]\.(\w+)$/)!;
            (items[+m[1]] ??= {})[m[2]] = leaf(f);
          }
          sec[key] = items;
        } else sec[key] = fs.map(leaf);
      } else sec[key] = leaf(fs[0]);
    }
    data[section] = sec;
  }
  return data;
}
