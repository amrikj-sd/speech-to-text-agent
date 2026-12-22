# Speech-to-text agent (NestJS)

Turns dictated speech or free text into a structured record using Claude tool-use. Two schemas, auto-detected from what is said:

- `consultation`: patient_name*, patient_id*, age*, sex*, chief_complaint*, duration*, vitals{bp_systolic,bp_diastolic}, history[], family_history[], medications[]{name*,dose*,frequency*,action}, investigations[], diagnosis, follow_up_date
- `shipment`: customer_name*, company*, contact_phone*, contact_email, origin_city*, origin_pincode*, destination_city*, destination_pincode*, commodity*, package_type, package_count*, weight_kg*, dimensions, hazardous*, pickup_date*, vehicle_type, insurance_required

(* = required.) Schemas live in `src/extraction/schemas.ts`; add a new one there to support another form.

## Run
    cp .env.example .env   # add ANTHROPIC_API_KEY
    npm install
    npm run start:dev      # http://localhost:3001

### Mock mode (no key)
With `MOCK_MODE=true`, or whenever `ANTHROPIC_API_KEY` is empty, a rule-based stub (`src/extraction/mock-brain.ts`) replaces the model call. Everything after that (quote verification, extracted/inferred/missing, required checks, sessions) is the same code, and responses carry `"mode": "mock"`. The stub is approximate: it handles typical English dictation with digits (e.g. "BP 130 over 85", "500 mg twice daily", "from Pune 411001 to Hyderabad 500081"), not arbitrary free text. Use Claude for real input.

Open `/` for a UI with a mic button (browser Web Speech API, Chrome/Edge). The server itself accepts text only, so any STT can feed it.

## API
    curl -X POST localhost:3001/extract -H 'content-type: application/json' \
      -d '{"text":"Patient Ravi Kumar, ID P10234, 45 year old male, fever for three days, BP 130 over 85"}'

Every field of the form comes back in one of three states:

| State | Meaning |
|---|---|
| `extracted` | Stated explicitly. `evidence` is the exact quote, and the server checks the quote really occurs in the text; if not, it is downgraded to `inferred`. |
| `inferred` | Derived or assumed (sex from "he", "tomorrow" to a date, tonnes to kg, "BD" to twice daily). `evidence` says why. Should be confirmed by a human. |
| `missing` | Not said and not derivable. Computed by the server, never by the model. |

Response: `{ sessionId, schema, fields[{path,value,status,evidence,required}], record, summary{extracted,inferred,missing,missingRequired[],inferredToConfirm[]}, complete, ambiguities[] }`.
`complete` is true when no required field is missing. Send more speech with the same `sessionId` to fill gaps or correct values.
`schema` in the request is optional (`auto` | `consultation` | `shipment`). `GET /sessions/:id`, `DELETE /sessions/:id`.

The model is told never to infer patient_id, doses, drug names, diagnosis, phone, email, pincodes or vitals.

## Structured JSON
`POST /extract` also returns `structured`: `{ meta, data }`.
- `meta`: schema, complete, engine, turns, generated_at, counts, missing_required[], inferred_to_confirm[]
- `data`: grouped into sections (consultation: patient, visit, history, medications, plan; shipment: customer, route, cargo, booking). Every field is
  `{ value, status, meaning, evidence, source: {turn,start,end}, required }`. Missing fields have `value: null`. Medications are an array of objects whose
  fields use the same shape. The UI's JSON tab offers this (Structured), the plain values (Clean record) and a flat path map (Flat + states), with copy and download.
