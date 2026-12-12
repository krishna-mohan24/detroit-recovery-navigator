import demo from '../../tasks/demo_claim.json'

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

export const DEMO_STORY =
  'My name is Denise. I rent in Jefferson Chalmers. The power went out 5 days ago in the big storm and came back after about 4 days. All my food spoiled. I get SNAP. Sewage came up in my basement the same night.'

// shortcut: mock gap questions cover 4 facts only; with the API on, the backend picks the questions
const MOCK_QUESTIONS = [
  { q: 'What is your home address?', fact: 'address', fields: { snap: 'address', dwsd: 'address' } },
  { q: 'What phone number can the agency call you at?', fact: 'phone', fields: { snap: 'phone' } },
  { q: 'What is your SNAP case number? You can skip this.', fact: 'snap_case_number', fields: { snap: 'snap_case_number' } },
  { q: 'What is your DWSD Service Request number? If you do not have one, call 313-267-8000 to get it.', fact: 'dwsd_sr_number', fields: { dwsd: 'sr_number' } },
]

const OPTIONAL = ['snap_case_number', 'date_signed']

function readiness(c) {
  const fields = (c.forms?.snap ?? []).filter(f => !OPTIONAL.includes(f.key))
  return fields.length ? Math.round((100 * fields.filter(f => f.state !== 'missing').length) / fields.length) : 0
}

function setField(c, form, key, value) {
  const f = c.forms?.[form]?.find(x => x.key === key)
  if (f) Object.assign(f, { value, state: value ? 'filled' : 'missing' })
}

// Local edit, same body shape as PATCH /api/claim/{id}: { field?: {form,key,value}, facts?: {...}, status? }
export function applyPatch(claim, body) {
  const c = structuredClone(claim)
  if (body.facts) Object.assign(c.facts, body.facts)
  if (body.field) setField(c, body.field.form, body.field.key, body.field.value)
  if (body.status) c.status = body.status
  c.readiness = readiness(c)
  return c
}

const mock = {
  intake: () => {
    const c = structuredClone(demo)
    c.next_question = MOCK_QUESTIONS[0].q
    c.readiness = readiness(c)
    return c
  },
  answer: (claim, answer) => {
    const c = structuredClone(claim)
    const i = MOCK_QUESTIONS.findIndex(m => m.q === c.next_question)
    const m = MOCK_QUESTIONS[i]
    if (m && answer) {
      c.facts[m.fact] = answer
      for (const [form, key] of Object.entries(m.fields)) setField(c, form, key, answer)
    }
    c.next_question = m ? (MOCK_QUESTIONS[i + 1]?.q ?? null) : null
    c.readiness = readiness(c)
    return c
  },
}

async function http(path, method, body) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}`)
  return r.json()
}

// Guardrail: if the API (or Claude/Tavily behind it) fails, show the demo/rules plan instead of an error.
async function tryApi(real, fallback) {
  if (USE_MOCK) return { claim: fallback(), offline: true }
  try {
    return { claim: await real(), offline: false }
  } catch (e) {
    console.warn('API unavailable, using demo data:', e.message)
    return { claim: fallback(), offline: true }
  }
}

export const api = {
  intake: (story, image) => tryApi(() => http('/api/intake', 'POST', { story, image, lang: 'en' }), mock.intake),
  // answer null = skip this question
  answer: (claim, answer) => tryApi(() => http('/api/answer', 'POST', { claim_id: claim.id, answer }), () => mock.answer(claim, answer)),
  plan: claim => tryApi(() => http('/api/plan', 'POST', { claim_id: claim.id }), () => (claim.rules?.length ? claim : { ...structuredClone(demo), ...claim, rules: demo.rules })),
  // Fire and forget: local state stays the source of truth for edits, so late responses can't overwrite newer typing.
  patch: (id, body) => {
    if (!USE_MOCK) http(`/api/claim/${id}`, 'PATCH', body).catch(e => console.warn('Edit not saved to server:', e.message))
  },
}
