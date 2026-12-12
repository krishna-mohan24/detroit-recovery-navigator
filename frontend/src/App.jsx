import { useState } from 'react'
import { api, applyPatch, DEMO_STORY } from './api'

const STEPS = ['Story', 'Questions', 'Uploads', 'Plan', 'Forms', 'Review', 'Handoff']
const PROGRAM_NAMES = {
  snap: 'SNAP food replacement',
  dte: 'DTE outage credit',
  dwsd: 'DWSD sewer backup claim',
  cdbg_dr: 'Private sewer repair (CDBG-DR)',
  housing: 'Emergency housing',
}
const FORM_NAMES = { snap: 'SNAP food replacement', dwsd: 'DWSD sewer backup claim' }
const PORTALS = {
  snap: { label: 'Open MI Bridges', url: 'https://newmibridges.michigan.gov', note: 'Or call 844-464-3447, or your caseworker.' },
  dwsd: { label: 'Open DWSD claim form', url: 'https://detroitmi.gov/DamageClaimForm', note: 'Call 313-267-8000 first to get your Service Request number.' },
}
const UPLOADS = [
  ['fridge', 'Fridge or spoiled food'],
  ['basement', 'Basement water or damage'],
  ['outage', 'Outage proof (DTE letter or account screenshot)'],
]
const BADGE = {
  likely: 'bg-green-100 text-green-800',
  maybe: 'bg-amber-100 text-amber-900',
  no: 'bg-gray-100 text-gray-700',
  filled: 'bg-green-100 text-green-800',
  needs_review: 'bg-amber-100 text-amber-900',
  missing: 'bg-red-100 text-red-800',
}
const URGENCY = { missed: 'text-red-700', urgent: 'text-red-700', soon: 'text-amber-800', ok: 'text-green-800', none: 'text-gray-700' }
const STATUS_LABEL = { likely: 'Likely', maybe: 'Maybe', no: 'Not eligible' }
const STATE_LABEL = { filled: 'Filled', needs_review: 'Check this', missing: 'Missing' }

const btn = 'inline-block rounded-lg px-4 py-2 font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50'
const primary = `${btn} bg-blue-700 text-white hover:bg-blue-800`
const secondary = `${btn} border border-gray-300 bg-white text-gray-900 hover:bg-gray-50`
const input = 'w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'
const h2 = 'text-2xl font-semibold'

const readFile = file =>
  new Promise(resolve => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.readAsDataURL(file)
  })
const fmtTime = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const formKeys = claim => Object.keys(FORM_NAMES).filter(k => claim.forms?.[k]?.length)
const foodText = items => items.map(f => `${f.item}, ${f.quantity}, $${f.estimated_usd}`).join('\n')

export default function App() {
  const [step, setStep] = useState(0)
  const [claim, setClaim] = useState(null)
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [photos, setPhotos] = useState([])

  async function load(promise, next) {
    setBusy(true)
    const r = await promise
    setClaim(r.claim)
    setOffline(r.offline)
    setBusy(false)
    if (next !== undefined) setStep(next)
  }
  const edit = body => setClaim(c => applyPatch(c, body))
  const sync = body => api.patch(claim.id, body)
  const Screen = [Story, Questions, Uploads, Plan, Forms, Review, Handoff][step]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-blue-800 text-white">
        <div className="mx-auto max-w-3xl px-4 py-4">
          <h1 className="text-xl font-bold">Detroit Recovery Navigator</h1>
          <p className="text-sm text-blue-100">Find storm help, gather proof, and don't miss a deadline. You always submit it yourself.</p>
        </div>
      </header>
      <nav aria-label="Steps" className="mx-auto max-w-3xl px-4 pt-4">
        <ol className="flex flex-wrap gap-2 text-sm">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                className={`rounded-full px-3 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40 ${i === step ? 'bg-blue-700 text-white' : 'bg-white border border-gray-300'}`}
                disabled={!claim && i > 0}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => setStep(i)}
              >
                {i + 1}. {s}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {offline && (
        <p role="status" className="mx-auto mt-3 max-w-3xl rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">
          We can't reach the server right now, so this shows Denise's sample plan.
        </p>
      )}
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Screen {...{ claim, setStep, load, edit, sync, busy, photos, setPhotos }} />
      </main>
    </div>
  )
}

function Story({ load, busy, photos, setPhotos }) {
  const [story, setStory] = useState('')
  const fridge = photos.find(p => p.kind === 'fridge')
  async function pick(file) {
    if (!file) return
    const photo = { kind: 'fridge', name: file.name, url: await readFile(file) }
    setPhotos(p => [...p.filter(x => x !== fridge), photo])
  }
  return (
    <section className="space-y-4">
      <h2 className={h2}>What happened?</h2>
      <p>Tell us in your own words. Say when the power went out, what you lost, and if your home flooded.</p>
      <label className="block">
        <span className="sr-only">Your story</span>
        <textarea className={input} rows={6} value={story} onChange={e => setStory(e.target.value)} placeholder="The power went out..." />
      </label>
      <button className={secondary} onClick={() => setStory(DEMO_STORY)}>Try Denise's story</button>
      <label className="block">
        <span className="font-medium">Photo of your fridge (optional)</span>
        <input type="file" accept="image/*" className="mt-1 block text-sm" onChange={e => pick(e.target.files[0])} />
      </label>
      {fridge && <img src={fridge.url} alt="Your fridge" className="h-32 rounded-lg object-cover" />}
      <div>
        <button className={primary} disabled={!story.trim() || busy} onClick={() => load(api.intake(story, fridge?.url.split(',')[1]), 1)}>
          {busy ? 'Reading your story…' : 'Next'}
        </button>
      </div>
    </section>
  )
}

function Questions({ claim, load, busy, setStep }) {
  const [answer, setAnswer] = useState('')
  if (!claim.next_question)
    return (
      <section className="space-y-4">
        <h2 className={h2}>We have what we need</h2>
        <p>Next, add photos to make your claim stronger.</p>
        <button className={primary} onClick={() => setStep(2)}>Next</button>
      </section>
    )
  const send = a => {
    setAnswer('')
    load(api.answer(claim, a))
  }
  return (
    <section className="space-y-4">
      <h2 className={h2}>A few quick questions</h2>
      <form className="space-y-3" onSubmit={e => (e.preventDefault(), send(answer))}>
        <label className="block">
          <span className="text-lg">{claim.next_question}</span>
          <input autoFocus className={`${input} mt-2`} value={answer} onChange={e => setAnswer(e.target.value)} />
        </label>
        <div className="flex gap-2">
          <button className={primary} disabled={!answer.trim() || busy}>Save answer</button>
          <button type="button" className={secondary} disabled={busy} onClick={() => send(null)}>Skip</button>
        </div>
      </form>
    </section>
  )
}

function Readiness({ value }) {
  return (
    <div>
      <p className="font-medium">Your claim is {value}% ready</p>
      <div className="mt-1 h-3 rounded-full bg-gray-200" role="progressbar" aria-label="Claim readiness" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-3 rounded-full bg-green-600" style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function Uploads({ claim, photos, setPhotos, edit, sync, load, busy }) {
  async function add(kind, files) {
    const added = await Promise.all([...files].map(async f => ({ kind, name: f.name, url: await readFile(f) })))
    setPhotos(p => [...p, ...added])
    if (kind === 'outage' && added.length) {
      const body = { field: { form: 'snap', key: 'outage_proof', value: 'Yes' } }
      edit(body)
      sync(body)
    }
  }
  return (
    <section className="space-y-4">
      <h2 className={h2}>Add proof</h2>
      <p>Photos help your claim. You can skip this and add them later.</p>
      <Readiness value={claim.readiness ?? 0} />
      {UPLOADS.map(([kind, label]) => (
        <div key={kind} className="rounded-lg border border-gray-200 bg-white p-4">
          <label className="block font-medium">
            {label}
            <input type="file" accept="image/*" multiple className="mt-2 block text-sm font-normal" onChange={e => add(kind, e.target.files)} />
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {photos.filter(p => p.kind === kind).map((p, i) => (
              <img key={i} src={p.url} alt={`${label}, photo ${i + 1}`} className="h-20 w-20 rounded object-cover" />
            ))}
          </div>
        </div>
      ))}
      <button className={primary} disabled={busy} onClick={() => load(api.plan(claim), 3)}>
        {busy ? 'Checking programs…' : 'See my plan'}
      </button>
    </section>
  )
}

function Countdown({ r, submitted }) {
  if (!r.deadline) return r.program === 'housing' && r.status === 'likely' ? 'Call now' : 'No deadline'
  const days = Math.ceil((new Date(`${r.deadline}T23:59:59`) - Date.now()) / 86400000)
  const due = new Date(`${r.deadline}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  if (submitted) return `Submitted (due ${due})`
  return days < 0 ? `Missed (was due ${due})` : `${days} day${days === 1 ? '' : 's'} left · due ${due}`
}

function ProgramCard({ r, text, check, submitted }) {
  return (
    <article className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{PROGRAM_NAMES[r.program] ?? r.program}</h3>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${BADGE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
      </div>
      {(text || r.reason) && <p className="mt-2">{text || r.reason}</p>}
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <div><dt className="text-gray-600">Estimated help</dt><dd className="font-medium">{r.amount_text}</dd></div>
        <div><dt className="text-gray-600">Deadline</dt><dd className={`font-medium ${submitted ? 'text-gray-700' : URGENCY[r.urgency]}`}><Countdown r={r} submitted={submitted} /></dd></div>
        <div><dt className="text-gray-600">Contact</dt><dd className="font-medium">{r.contact}</dd></div>
      </dl>
      {r.proof?.length > 0 && (
        <>
          <h4 className="mt-3 text-sm font-medium">Proof to gather</h4>
          <ul className="list-disc pl-5 text-sm">{r.proof.map(p => <li key={p}>{p}</li>)}</ul>
        </>
      )}
      <div className="mt-3 border-t border-gray-100 pt-2 text-xs text-gray-700">
        <p>Official source: <a className="underline" href={r.source_url} target="_blank" rel="noreferrer">{r.source_name}</a></p>
        {check ? (
          <p>Checked live {fmtTime(check.checked_at)}: {check.summary} <a className="underline" href={check.url} target="_blank" rel="noreferrer">Read the update</a></p>
        ) : (
          <p>Not checked live. Confirm with the agency.</p>
        )}
      </div>
    </article>
  )
}

function Plan({ claim, load, busy, setStep }) {
  if (!claim.rules?.length)
    return <button className={primary} disabled={busy} onClick={() => load(api.plan(claim))}>Build my plan</button>
  const order = { likely: 0, maybe: 1, no: 2 }
  const rules = [...claim.rules].sort((a, b) => order[a.status] - order[b.status])
  return (
    <section className="space-y-4">
      <h2 className={h2}>Your plan</h2>
      <p className="text-sm text-gray-700">These are estimates, not approvals. Always confirm with the agency.</p>
      {rules.map(r => (
        <ProgramCard key={r.program} r={r} text={claim.cards?.[r.program]} check={claim.live_checks?.find(l => l.program === r.program)} submitted={claim.status === 'submitted'} />
      ))}
      <button className={primary} onClick={() => setStep(4)}>See my forms</button>
    </section>
  )
}

const foodBody = items => {
  const total = items.reduce((s, f) => s + (f.estimated_usd || 0), 0)
  return { facts: { food_items: items, food_total_usd: total }, field: { form: 'snap', key: 'food_total', value: `$${total}` } }
}

function FoodList({ claim, editable, edit, sync }) {
  const items = claim.facts?.food_items ?? []
  if (!items.length) return null
  const change = (i, k, v) => foodBody(items.map((f, j) => (j === i ? { ...f, [k]: k === 'estimated_usd' ? Number(v) || 0 : v } : f)))
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <h3 className="font-medium">Food lost</h3>
      <table className="mt-2 w-full text-sm">
        <thead><tr className="text-left text-gray-600"><th className="font-normal">Item</th><th className="font-normal">Amount</th><th className="font-normal">Est. $</th></tr></thead>
        <tbody>
          {items.map((f, i) => (
            <tr key={i}>
              {['item', 'quantity', 'estimated_usd'].map(k => (
                <td key={k} className="py-1 pr-2">
                  {editable ? (
                    <input
                      aria-label={`${k === 'estimated_usd' ? 'Estimated dollars' : k} for row ${i + 1}`}
                      className={input}
                      type={k === 'estimated_usd' ? 'number' : 'text'}
                      value={f[k]}
                      onChange={e => edit(change(i, k, e.target.value))}
                      onBlur={() => sync(foodBody(items))}
                    />
                  ) : k === 'estimated_usd' ? `$${f[k]}` : f[k]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 font-medium">Total: ${claim.facts.food_total_usd}</p>
    </div>
  )
}

function FormPanel({ claim, form, editable, edit, sync }) {
  return (
    <div className="space-y-3">
      {claim.forms[form].map(f => {
        const id = `${form}-${f.key}`
        const Label = editable ? 'label' : 'span'
        const body = value => ({ field: { form, key: f.key, value } })
        return (
          <div key={f.key} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={editable ? id : undefined} className="font-medium">{f.label}</Label>
              <span className={`rounded-full px-2 py-0.5 text-xs ${BADGE[f.state]}`}>{STATE_LABEL[f.state]}</span>
            </div>
            {editable ? (
              <input id={id} className={`${input} mt-2`} value={f.value ?? ''} onChange={e => edit(body(e.target.value))} onBlur={e => sync(body(e.target.value))} />
            ) : (
              <p className="mt-1 text-gray-800">{f.value || '—'}</p>
            )}
          </div>
        )
      })}
      {form === 'snap' && <FoodList {...{ claim, editable, edit, sync }} />}
    </div>
  )
}

function FormScreen({ claim, edit, sync, setStep, title, note, editable, next, nextLabel }) {
  const keys = formKeys(claim)
  const [form, setForm] = useState(keys[0])
  if (!keys.length) return <p>No forms are needed for your plan.</p>
  return (
    <section className="space-y-4">
      <h2 className={h2}>{title}</h2>
      <p>{note}</p>
      <div role="tablist" className="flex flex-wrap gap-2">
        {keys.map(k => (
          <button key={k} role="tab" aria-selected={form === k} className={form === k ? primary : secondary} onClick={() => setForm(k)}>
            {FORM_NAMES[k]}
          </button>
        ))}
      </div>
      <FormPanel {...{ claim, form, editable, edit, sync }} />
      <button className={primary} onClick={() => setStep(next)}>{nextLabel}</button>
    </section>
  )
}

const Forms = p => (
  <FormScreen {...p} title="Your pre-filled forms" note="We filled in what we could. Red means we still need it. Yellow means please check it." editable={false} next={5} nextLabel="Review and edit" />
)
const Review = p => (
  <FormScreen {...p} title="Review your answers" note="Fix anything that looks wrong. Nothing is sent until you submit it yourself." editable next={6} nextLabel="Get ready to submit" />
)

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setDone(true)
    setTimeout(() => setDone(false), 1500)
  }
  return <button className={`${secondary} shrink-0 text-sm`} aria-label={`Copy ${label}`} onClick={copy}>{done ? 'Copied' : 'Copy'}</button>
}

function download(name, href) {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
}

function downloadProof(claim, photos) {
  const f = claim.facts ?? {}
  const lines = [
    `Storm claim proof${f.name ? ` for ${f.name}` : ''}`,
    `Power out: ${f.outage_start ?? '?'} to ${f.power_restored ?? '?'} (${f.outage_hours ?? '?'} hours)`,
    '',
    'Food lost:',
    foodText(f.food_items ?? []),
    `Total: $${f.food_total_usd ?? 0}`,
    '',
    ...formKeys(claim).flatMap(k => [FORM_NAMES[k], ...claim.forms[k].map(x => `  ${x.label}: ${x.value ?? 'MISSING'}`), '']),
    'Live checks:',
    ...(claim.live_checks ?? []).map(l => `  ${PROGRAM_NAMES[l.program]}: ${l.summary} ${l.url} (checked ${l.checked_at})`),
  ]
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }))
  download('claim-proof.txt', url)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  photos.forEach((p, i) => download(`${p.kind}-${i + 1}-${p.name}`, p.url))
}

function Handoff({ claim, photos, edit, sync }) {
  const submitted = claim.status === 'submitted'
  const toggle = () => {
    const body = { status: submitted ? 'ready' : 'submitted' }
    edit(body)
    sync(body)
  }
  return (
    <section className="space-y-6">
      <h2 className={h2}>Copy, then submit yourself</h2>
      <p>Copy each answer into the official site. You log in and press Submit there. We never ask for your password.</p>
      {formKeys(claim).map(form => (
        <div key={form} className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">{FORM_NAMES[form]}</h3>
            <a className={primary} href={PORTALS[form].url} target="_blank" rel="noreferrer">{PORTALS[form].label}</a>
          </div>
          <p className="mt-1 text-sm text-gray-700">{PORTALS[form].note}</p>
          <ul className="mt-3 divide-y divide-gray-100">
            {claim.forms[form].map(f => (
              <li key={f.key} className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-sm text-gray-600">{f.label}</p>
                  <p className={f.value ? '' : 'text-red-700'}>{f.value || 'Missing'}</p>
                </div>
                {f.value && <CopyButton text={f.value} label={f.label} />}
              </li>
            ))}
            {form === 'snap' && claim.facts?.food_items?.length > 0 && (
              <li className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-sm text-gray-600">Itemized food list</p>
                  <pre className="whitespace-pre-wrap font-sans text-sm">{foodText(claim.facts.food_items)}</pre>
                </div>
                <CopyButton text={foodText(claim.facts.food_items)} label="itemized food list" />
              </li>
            )}
          </ul>
        </div>
      ))}
      {claim.dte_letter && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Ask DTE for an outage letter</h3>
            <CopyButton text={claim.dte_letter} label="DTE letter" />
          </div>
          <p className="mt-1 text-sm text-gray-700">Use it as proof for SNAP. Send it from your DTE account or call 800-477-4747.</p>
          <pre className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-3 font-sans text-sm">{claim.dte_letter}</pre>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={secondary} onClick={() => downloadProof(claim, photos)}>Download proof</button>
        <button className={submitted ? secondary : primary} onClick={toggle}>{submitted ? 'Undo submitted' : 'I submitted my claim'}</button>
      </div>
      {submitted && <p role="status" className="font-medium text-green-800">Marked as submitted. The countdown has stopped. Keep your proof.</p>}
    </section>
  )
}
