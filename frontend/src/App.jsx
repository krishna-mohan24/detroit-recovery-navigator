import { useEffect, useMemo, useRef, useState } from 'react'
import { api, applyPatch, DEMO_STORY } from './api'
import { buildBookmarklet } from './dwsdBookmarklet'
import { snapCallScript } from './snapCallScript'

/* ---------- constants ---------- */

const STEPS = [
  { name: 'Your story', hint: 'Tell us what happened' },
  { name: 'Questions', hint: 'Fill a few gaps' },
  { name: 'Proof', hint: 'Add photos' },
  { name: 'Your plan', hint: 'Help you can get' },
  { name: 'Check', hint: 'Fix only what needs you' },
  { name: 'Finish', hint: 'One click or one call' },
]
const PROGRAMS = {
  snap: { name: 'SNAP food replacement', icon: 'cart', tint: 'bg-emerald-100 text-emerald-700' },
  dte: { name: 'DTE outage credit', icon: 'bolt', tint: 'bg-amber-100 text-amber-700', note: 'Automatic if you have a smart meter. With an older meter you may have to ask DTE for it (call 800-477-4747).' },
  dwsd: { name: 'DWSD sewer backup claim', icon: 'drop', tint: 'bg-sky-100 text-sky-700' },
  cdbg_dr: { name: 'Private sewer repair', icon: 'wrench', tint: 'bg-violet-100 text-violet-700' },
  housing: { name: 'Emergency housing', icon: 'home', tint: 'bg-rose-100 text-rose-700' },
}
const FORMS = {
  snap: { name: 'SNAP food replacement', portal: 'MI Bridges', url: 'https://newmibridges.michigan.gov', note: 'Or call 844-464-3447, or your caseworker.' },
  dwsd: { name: 'DWSD sewer backup claim', portal: 'DWSD claim form', url: 'https://detroitmi.gov/DamageClaimForm', note: 'Call 313-267-8000 first to get your Service Request number.' },
}
const UPLOADS = [
  { kind: 'fridge', label: 'Spoiled food', hint: 'Open fridge or freezer, food on the counter', icon: 'cart' },
  { kind: 'basement', label: 'Basement damage', hint: 'Water line, sewage, ruined items', icon: 'drop' },
  { kind: 'outage', label: 'Outage proof', hint: 'DTE letter or account screenshot', icon: 'file' },
]
const CHIPS = [
  ['Power out', 'The power went out '],
  ['Food spoiled', 'All my food spoiled. '],
  ['I get SNAP', 'I get SNAP. '],
  ['Basement flooded', 'Water or sewage came up in my basement. '],
  ['I rent', 'I rent my home. '],
  ['I own', 'I own my home. '],
]
const STATUS = {
  likely: { label: 'Likely eligible', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20' },
  maybe: { label: 'Maybe', cls: 'bg-amber-50 text-amber-900 ring-amber-600/20' },
  no: { label: 'Not eligible', cls: 'bg-stone-100 text-stone-600 ring-stone-500/20' },
}
const URGENCY = {
  missed: { bar: 'bg-rose-600', text: 'text-rose-700', chip: 'bg-rose-600 text-white', label: 'Missed' },
  urgent: { bar: 'bg-rose-500', text: 'text-rose-700', chip: 'bg-rose-600 text-white', label: 'Urgent' },
  soon: { bar: 'bg-amber-500', text: 'text-amber-800', chip: 'bg-amber-500 text-white', label: 'Act soon' },
  ok: { bar: 'bg-emerald-500', text: 'text-emerald-800', chip: 'bg-emerald-600 text-white', label: 'On track' },
  none: { bar: 'bg-stone-300', text: 'text-stone-600', chip: 'bg-stone-200 text-stone-700', label: '' },
}
const FIELD = {
  filled: { label: 'Filled', cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  needs_review: { label: 'Check this', cls: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  missing: { label: 'Missing', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
}

const ICONS = {
  check: 'M20 6 9 17l-5-5',
  copy: 'M9 9h11v11H9z M5 15V4h11',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 20h16',
  download: 'M12 4v12 M7 11l5 5 5-5 M4 20h16',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  chevron: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  back: 'M15 6l-6 6 6 6',
  x: 'M6 6l12 12 M18 6 6 18',
  send: 'M22 2 11 13 M22 2l-7 20-4-9-9-4z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  cart: 'M3 4h2l2.4 11h11L21 7H6 M9 20h.01 M18 20h.01',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  drop: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  wrench: 'M14.7 6.3a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.7-7.7z M14.7 6.3 17 4',
  home: 'M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-5h4v5',
  file: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h6 M9 17h4',
  pen: 'M4 20h4L19 9l-4-4L4 16z M14 6l4 4',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
}

/* ---------- helpers ---------- */

const cx = (...c) => c.filter(Boolean).join(' ')
const readFile = file =>
  new Promise(resolve => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.readAsDataURL(file)
  })
const daysLeft = d => Math.ceil((new Date(`${d}T23:59:59`) - Date.now()) / 86400000)
const fmtDate = d => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const fmtTime = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const formKeys = claim => Object.keys(FORMS).filter(k => claim?.forms?.[k]?.length)
const foodText = items => items.map(f => `${f.item}, ${f.quantity}, $${f.estimated_usd}`).join('\n')
const likelyTotal = claim => (claim?.rules ?? []).filter(r => r.status === 'likely').reduce((s, r) => s + (r.amount_usd || 0), 0)
const nextDeadline = claim =>
  (claim?.rules ?? []).filter(r => r.status !== 'no' && r.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline))[0]

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2'
const btnBase = `inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-semibold transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none ${focusRing}`
const primary = `${btnBase} bg-teal-700 text-white shadow-sm shadow-teal-900/20 hover:bg-teal-800`
const ghost = `${btnBase} bg-white text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50`
const card = 'rounded-2xl bg-white ring-1 ring-stone-200/80 shadow-sm'
const inputCls = `w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-stone-900 placeholder:text-stone-400 transition focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15`

function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

function Ring({ value, size = 88, label = 'ready' }) {
  const r = (size - 10) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Claim ${value}% ${label}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth="8" className="fill-none stroke-stone-200" />
        <circle
          cx={size / 2} cy={size / 2} r={r} strokeWidth="8" strokeLinecap="round"
          className={cx('fill-none transition-[stroke-dashoffset] duration-700 ease-out', value >= 80 ? 'stroke-emerald-500' : value >= 50 ? 'stroke-teal-600' : 'stroke-amber-500')}
          strokeDasharray={c} strokeDashoffset={c - (c * value) / 100}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">
        <div><div className="text-xl font-extrabold text-stone-900">{value}%</div><div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-stone-500">{label}</div></div>
      </div>
    </div>
  )
}

function ScreenHeader({ eyebrow, title, children }) {
  return (
    <header className="mb-6">
      <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">{eyebrow}</p>
      <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">{title}</h2>
      {children && <p className="mt-2 max-w-2xl text-lg text-stone-600">{children}</p>}
    </header>
  )
}

function Footer({ onBack, children }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-6">
      {onBack ? <button className={ghost} onClick={onBack}><Icon name="back" className="h-4 w-4" />Back</button> : <span />}
      <div className="flex flex-wrap gap-3">{children}</div>
    </div>
  )
}

/* ---------- app shell ---------- */

export default function App() {
  const [step, setStepRaw] = useState(0)
  const [maxStep, setMaxStep] = useState(0)
  const [claim, setClaim] = useState(null)
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [photos, setPhotos] = useState([])
  const [checked, setChecked] = useState({})
  const [copied, setCopied] = useState({})
  const [toast, setToast] = useState(null)
  const [started, setStarted] = useState(false)
  const mainRef = useRef(null)

  const setStep = s => {
    setStepRaw(s)
    setMaxStep(m => Math.max(m, s))
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setTimeout(() => mainRef.current?.focus({ preventScroll: true }), 50)
  }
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
  const notify = msg => {
    setToast(msg)
    clearTimeout(notify.t)
    notify.t = setTimeout(() => setToast(null), 1800)
  }
  if (!started) return <Welcome onStart={() => setStarted(true)} />
  const Screen = [Story, Questions, Uploads, Plan, Check, Finish][step]
  const props = { claim, setStep, load, edit, sync, busy, photos, setPhotos, checked, setChecked, copied, setCopied, notify }

  return (
    <div className="min-h-screen text-stone-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Skip to content</a>

      <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-[#f6f4ef]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-teal-700 text-white shadow-sm"><Icon name="shield" /></div>
            <div className="leading-tight">
              <p className="font-extrabold tracking-tight">Detroit Recovery Navigator</p>
              <p className="hidden text-xs text-stone-500 sm:block">Storm help, proof and deadlines in one place</p>
            </div>
          </div>
          <p className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-stone-600 ring-1 ring-stone-200 sm:flex">
            <Icon name="shield" className="h-3.5 w-3.5 text-teal-700" />You always submit yourself
          </p>
        </div>
        {/* mobile progress */}
        <div className="h-1 bg-stone-200 lg:hidden"><div className="h-1 bg-teal-600 transition-all duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
      </header>

      {offline && (
        <div role="status" className="mx-auto mt-4 flex max-w-6xl items-center gap-2 px-4 sm:px-6">
          <p className="flex w-full items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 animate-pulse-dot" />
            Sample mode: we can't reach the server, so you're seeing Denise's example plan.
          </p>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[260px_1fr] lg:py-10">
        <Sidebar {...{ step, maxStep, setStep, claim }} />
        <main id="main" ref={mainRef} tabIndex={-1} className="min-w-0 focus:outline-none">
          <div key={step} className="animate-rise">
            <Screen {...props} />
          </div>
        </main>
      </div>

      {toast && (
        <div role="status" className="animate-rise fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-stone-900 px-5 py-2.5 text-sm font-medium text-white shadow-xl">
          <span className="inline-flex items-center gap-2"><Icon name="check" className="h-4 w-4 text-emerald-400" />{toast}</span>
        </div>
      )}
    </div>
  )
}

function Welcome({ onStart }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 text-stone-900">
      <div className="animate-rise mx-auto max-w-xl text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-700 text-white shadow-sm"><Icon name="shield" className="h-7 w-7" /></div>
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight">Detroit Recovery Navigator</h1>
        <p className="mt-3 text-lg text-stone-600">After a storm, find the help you qualify for, gather your proof and track every deadline.</p>
        <ul className="mx-auto mt-6 max-w-sm space-y-2 text-left text-sm text-stone-700">
          <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />Tell your story in your own words</li>
          <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />We pre-fill your forms for you to review</li>
          <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />You always log in and submit yourself</li>
        </ul>
        <button autoFocus onClick={onStart} className="mt-8 rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white shadow-sm hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2">Get started</button>
      </div>
    </main>
  )
}

function Sidebar({ step, maxStep, setStep, claim }) {
  const next = nextDeadline(claim)
  const total = likelyTotal(claim)
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-24 space-y-5">
        <nav aria-label="Progress">
          <ol className="space-y-1">
            {STEPS.map((s, i) => {
              const done = i < step || (i <= maxStep && i !== step)
              const reachable = claim && i <= maxStep
              return (
                <li key={s.name}>
                  <button
                    disabled={!reachable && i !== 0}
                    onClick={() => setStep(i)}
                    aria-current={i === step ? 'step' : undefined}
                    className={cx('group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition disabled:cursor-not-allowed', focusRing, i === step ? 'bg-white shadow-sm ring-1 ring-stone-200' : 'hover:bg-white/60')}
                  >
                    <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition', i === step ? 'bg-teal-700 text-white' : done ? 'bg-teal-100 text-teal-800' : 'bg-stone-200 text-stone-500')}>
                      {done ? <Icon name="check" className="h-3.5 w-3.5" /> : i + 1}
                    </span>
                    <span className="leading-tight">
                      <span className={cx('block text-sm font-semibold', i === step ? 'text-stone-900' : reachable || i === 0 ? 'text-stone-700' : 'text-stone-400')}>{s.name}</span>
                      <span className="block text-xs text-stone-500">{s.hint}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        {claim && (
          <div className={cx(card, 'animate-rise space-y-4 p-4')}>
            <div className="flex items-center gap-3">
              <Ring value={claim.readiness ?? 0} size={72} />
              <div className="text-sm">
                <p className="font-semibold">Your claim</p>
                <p className="text-stone-500">{claim.status === 'submitted' ? 'Submitted' : 'Keep going to finish it'}</p>
              </div>
            </div>
            {total > 0 && (
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xs font-medium text-emerald-800">You could get about</p>
                <p className="text-2xl font-extrabold text-emerald-900">${total}</p>
              </div>
            )}
            {next && claim.status !== 'submitted' && (
              <div className={cx('rounded-xl p-3', next.urgency === 'urgent' || next.urgency === 'missed' ? 'bg-rose-50' : 'bg-amber-50')}>
                <p className="text-xs font-medium text-stone-600">Next deadline</p>
                <p className={cx('text-lg font-extrabold', URGENCY[next.urgency]?.text)}>{daysLeft(next.deadline)} days left</p>
                <p className="text-xs text-stone-600">{PROGRAMS[next.program]?.name}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

/* ---------- 1. story ---------- */

function Story({ load, busy, photos, setPhotos }) {
  const [story, setStory] = useState('')
  const [drag, setDrag] = useState(false)
  const fridge = photos.find(p => p.kind === 'fridge')
  async function pick(file) {
    if (!file?.type.startsWith('image/')) return
    const photo = { kind: 'fridge', name: file.name, url: await readFile(file) }
    setPhotos(p => [...p.filter(x => x !== fridge), photo])
  }
  const submit = () => load(api.intake(story, fridge?.url.split(',')[1]), 1)
  return (
    <section>
      <ScreenHeader eyebrow="Step 1 of 6" title="What happened in the storm?">
        Tell us in your own words. We'll find the help you can get and fill in the forms for you.
      </ScreenHeader>

      <button onClick={() => setStory(DEMO_STORY)} className={cx(card, 'group mb-5 flex w-full items-center gap-4 p-4 text-left transition hover:ring-teal-600/40', focusRing)}>
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-500 to-teal-700 text-lg font-bold text-white">D</div>
        <div className="flex-1">
          <p className="font-semibold">Try Denise's story</p>
          <p className="text-sm text-stone-500">A renter in Jefferson Chalmers: 100-hour outage, spoiled food, flooded basement.</p>
        </div>
        <Icon name="chevron" className="h-5 w-5 text-stone-400 transition group-hover:translate-x-1 group-hover:text-teal-700" />
      </button>

      <div className={cx(card, 'p-5')}>
        <label htmlFor="story" className="font-semibold">Your story</label>
        <textarea
          id="story" rows={6} value={story} onChange={e => setStory(e.target.value)}
          placeholder="When did the power go out? What did you lose? Did water come into your home?"
          className={cx(inputCls, 'mt-2 resize-y text-base leading-relaxed')}
        />
        <div className="mt-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">Tap to add</p>
          <div className="flex flex-wrap gap-2">
            {CHIPS.map(([label, text]) => (
              <button key={label} onClick={() => setStory(s => (s && !s.endsWith(' ') ? s + ' ' : s) + text)} className={cx('rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-teal-50 hover:text-teal-800', focusRing)}>
                + {label}
              </button>
            ))}
          </div>
        </div>

        <label
          onDragOver={e => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={e => (e.preventDefault(), setDrag(false), pick(e.dataTransfer.files[0]))}
          className={cx('mt-5 flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed p-4 transition focus-within:ring-2 focus-within:ring-teal-600', drag ? 'border-teal-600 bg-teal-50' : 'border-stone-300 hover:border-teal-500 hover:bg-stone-50')}
        >
          {fridge ? (
            <img src={fridge.url} alt="Your fridge" className="h-16 w-16 rounded-lg object-cover" />
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-lg bg-stone-100 text-stone-500"><Icon name="upload" className="h-6 w-6" /></div>
          )}
          <div className="text-sm">
            <p className="font-semibold">{fridge ? 'Fridge photo added' : 'Add a photo of your fridge (optional)'}</p>
            <p className="text-stone-500">{fridge ? 'Tap to change it' : 'We use it to list the food you lost. Drop it here or tap to choose.'}</p>
          </div>
          <input type="file" accept="image/*" className="sr-only" onChange={e => pick(e.target.files[0])} />
        </label>
      </div>

      <Footer>
        <button className={primary} disabled={!story.trim() || busy} onClick={submit}>
          {busy ? <><Spinner />Reading your story…</> : <>Find my help<Icon name="chevron" className="h-4 w-4" /></>}
        </button>
      </Footer>
    </section>
  )
}

const Spinner = () => <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />

/* ---------- 2. questions (chat) ---------- */

function Questions({ claim, load, busy, setStep }) {
  const [answer, setAnswer] = useState('')
  const [log, setLog] = useState([{ who: 'bot', text: "Thanks for telling me what happened. I have a few quick questions so I can fill in your forms." }])
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const done = !claim.next_question

  useEffect(() => {
    setLog(l => {
      const last = l.at(-1)
      if (claim.next_question) return last?.text === claim.next_question ? l : [...l, { who: 'bot', text: claim.next_question }]
      return last?.done ? l : [...l, { who: 'bot', text: "That's everything I need. Next, let's add some proof.", done: true }]
    })
  }, [claim.next_question])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    if (!busy) inputRef.current?.focus()
  }, [log, busy])

  const send = a => {
    setLog(l => [...l, { who: 'me', text: a ?? 'Skip for now', skip: !a }])
    setAnswer('')
    load(api.answer(claim, a))
  }
  const f = claim.facts ?? {}
  const understood = [
    f.outage_hours && `${f.outage_hours} hours without power`,
    f.gets_snap && 'Gets SNAP',
    f.food_total_usd && `About $${f.food_total_usd} of food lost`,
    f.basement_flooding && 'Basement flooded',
    f.housing && (f.housing === 'renter' ? 'Renter' : 'Homeowner'),
  ].filter(Boolean)

  return (
    <section>
      <ScreenHeader eyebrow="Step 2 of 6" title="A few quick questions">Answer what you can. Skip anything you don't know yet.</ScreenHeader>

      {understood.length > 0 && (
        <div className="mb-5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">What I understood</p>
          <div className="flex flex-wrap gap-2">
            {understood.map(u => (
              <span key={u} className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-900 ring-1 ring-teal-600/15">
                <Icon name="check" className="h-3.5 w-3.5" />{u}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className={cx(card, 'flex flex-col overflow-hidden')}>
        <div className="max-h-[50vh] min-h-[280px] space-y-3 overflow-y-auto p-5" aria-live="polite">
          {log.map((m, i) => (
            <div key={i} className={cx('flex animate-rise', m.who === 'me' ? 'justify-end' : 'justify-start')}>
              {m.who === 'bot' && <div className="mr-2 mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal-700 text-white"><Icon name="sparkle" className="h-3.5 w-3.5" /></div>}
              <p className={cx('max-w-[80%] rounded-2xl px-4 py-2.5 leading-relaxed', m.who === 'me' ? (m.skip ? 'rounded-br-md bg-stone-200 italic text-stone-600' : 'rounded-br-md bg-teal-700 text-white') : 'rounded-bl-md bg-stone-100 text-stone-800')}>
                {m.text}
              </p>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 pl-9" aria-label="Thinking">
              {[0, 150, 300].map(d => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-stone-400" style={{ animationDelay: `${d}ms` }} />)}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {!done && (
          <form onSubmit={e => (e.preventDefault(), answer.trim() && send(answer.trim()))} className="flex items-center gap-2 border-t border-stone-200 bg-stone-50 p-3">
            <label htmlFor="answer" className="sr-only">Your answer</label>
            <input id="answer" ref={inputRef} value={answer} onChange={e => setAnswer(e.target.value)} disabled={busy} placeholder="Type your answer…" className={inputCls} autoComplete="off" />
            <button type="button" onClick={() => send(null)} disabled={busy} className={cx(ghost, 'px-4')}>Skip</button>
            <button disabled={busy || !answer.trim()} className={cx(primary, 'px-4')} aria-label="Send answer"><Icon name="send" className="h-4 w-4" /></button>
          </form>
        )}
      </div>

      <Footer onBack={() => setStep(0)}>
        <button className={done ? primary : ghost} onClick={() => setStep(2)}>{done ? 'Add proof' : 'Skip the rest'}<Icon name="chevron" className="h-4 w-4" /></button>
      </Footer>
    </section>
  )
}

/* ---------- 3. uploads ---------- */

function Uploads({ claim, photos, setPhotos, edit, sync, load, busy, setStep }) {
  const [drag, setDrag] = useState(null)
  function setOutage(on) {
    const body = { field: { form: 'snap', key: 'outage_proof', value: on ? 'Yes' : '' } }
    edit(body)
    sync(body)
  }
  async function add(kind, files) {
    const added = await Promise.all([...files].filter(f => f.type.startsWith('image/')).map(async f => ({ kind, name: f.name, url: await readFile(f), id: crypto.randomUUID() })))
    if (!added.length) return
    setPhotos(p => [...p, ...added])
    if (kind === 'outage') setOutage(true)
  }
  function remove(photo) {
    const rest = photos.filter(p => p !== photo)
    setPhotos(rest)
    if (photo.kind === 'outage' && !rest.some(p => p.kind === 'outage')) setOutage(false)
  }
  return (
    <section>
      <ScreenHeader eyebrow="Step 3 of 6" title="Add your proof">Photos make your claim stronger. You can skip this and add them later.</ScreenHeader>

      <div className={cx(card, 'mb-5 flex items-center gap-5 p-5')}>
        <Ring value={claim.readiness ?? 0} />
        <div>
          <p className="text-lg font-bold">Your claim is {claim.readiness ?? 0}% ready</p>
          <p className="text-stone-600">{(claim.readiness ?? 0) >= 80 ? 'Looking strong. Add photos if you have them.' : 'Outage proof gives the biggest boost.'}</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {UPLOADS.map(u => {
          const mine = photos.filter(p => p.kind === u.kind)
          return (
            <div key={u.kind} className={cx(card, 'flex flex-col p-4')}>
              <div className="mb-3 flex items-center gap-2">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-stone-100 text-stone-600"><Icon name={u.icon} className="h-4.5 w-4.5" /></div>
                <div className="leading-tight"><p className="font-semibold">{u.label}</p><p className="text-xs text-stone-500">{mine.length ? `${mine.length} added` : 'Optional'}</p></div>
                {mine.length > 0 && <span className="ml-auto grid h-6 w-6 animate-pop place-items-center rounded-full bg-emerald-500 text-white"><Icon name="check" className="h-3.5 w-3.5" /></span>}
              </div>
              <label
                onDragOver={e => (e.preventDefault(), setDrag(u.kind))}
                onDragLeave={() => setDrag(null)}
                onDrop={e => (e.preventDefault(), setDrag(null), add(u.kind, e.dataTransfer.files))}
                className={cx('flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center text-sm transition focus-within:ring-2 focus-within:ring-teal-600', drag === u.kind ? 'border-teal-600 bg-teal-50' : 'border-stone-300 hover:border-teal-500 hover:bg-stone-50')}
              >
                <Icon name="upload" className="mb-1 h-5 w-5 text-stone-400" />
                <span className="font-medium text-stone-700">Drop or tap to add</span>
                <span className="text-xs text-stone-500">{u.hint}</span>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={e => add(u.kind, e.target.files)} />
              </label>
              {mine.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {mine.map((p, i) => (
                    <div key={p.id ?? i} className="group relative animate-pop">
                      <img src={p.url} alt={`${u.label}, photo ${i + 1}`} className="h-16 w-16 rounded-lg object-cover ring-1 ring-stone-200" />
                      <button onClick={() => remove(p)} aria-label={`Remove ${u.label} photo ${i + 1}`} className={cx('absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-stone-900 text-white opacity-90 transition hover:bg-rose-600', focusRing)}>
                        <Icon name="x" className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <Footer onBack={() => setStep(1)}>
        <button className={primary} disabled={busy} onClick={() => load(api.plan(claim), 3)}>
          {busy ? <><Spinner />Checking official sources…</> : <>See my plan<Icon name="chevron" className="h-4 w-4" /></>}
        </button>
      </Footer>
    </section>
  )
}

/* ---------- 4. plan ---------- */

function Plan({ claim, load, busy, setStep, checked, setChecked }) {
  if (!claim.rules?.length)
    return (
      <section>
        <ScreenHeader eyebrow="Step 4 of 6" title="Your plan" />
        <button className={primary} disabled={busy} onClick={() => load(api.plan(claim))}>{busy ? <><Spinner />Building…</> : 'Build my plan'}</button>
      </section>
    )
  const order = { likely: 0, maybe: 1, no: 2 }
  const rules = [...claim.rules].sort((a, b) => order[a.status] - order[b.status] || (a.deadline ?? '9').localeCompare(b.deadline ?? '9'))
  const eligible = rules.filter(r => r.status !== 'no')
  const others = rules.filter(r => r.status === 'no')
  const total = likelyTotal(claim)
  const next = nextDeadline(claim)
  const verified = claim.live_checks?.length ?? 0
  const submitted = claim.status === 'submitted'

  return (
    <section>
      <ScreenHeader eyebrow="Step 4 of 6" title="Here's the help you can get">These are estimates, not approvals. Always confirm with the agency.</ScreenHeader>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Programs you likely qualify for" value={rules.filter(r => r.status === 'likely').length} tint="text-teal-800" />
        <Stat label="Estimated money back" value={total ? `$${total}` : '—'} tint="text-emerald-700" sub="plus claims still to be valued" />
        <Stat
          label="Most urgent deadline"
          value={next && !submitted ? `${daysLeft(next.deadline)} days` : submitted ? 'Submitted' : 'None'}
          tint={next && !submitted ? URGENCY[next.urgency]?.text : 'text-stone-700'}
          sub={next && !submitted ? PROGRAMS[next.program]?.name : undefined}
        />
      </div>

      <p className="mb-3 flex items-center gap-2 text-sm text-stone-600">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal-600" /></span>
        {verified ? `${verified} program${verified > 1 ? 's' : ''} checked live against official sites with Tavily` : 'No live checks yet. Rules-based plan shown.'}
      </p>

      <div className="space-y-4">
        {eligible.map((r, i) => (
          <ProgramCard key={r.program} r={r} defaultOpen={i === 0} text={claim.cards?.[r.program]} check={claim.live_checks?.find(l => l.program === r.program)} {...{ submitted, checked, setChecked }} />
        ))}
      </div>

      {others.length > 0 && (
        <details className="group mt-6">
          <summary className={cx('flex cursor-pointer list-none items-center gap-2 rounded-xl px-1 py-2 text-sm font-semibold text-stone-600 hover:text-stone-900', focusRing)}>
            <Icon name="chevron" className="h-4 w-4 transition group-open:rotate-90" />
            {others.length} program{others.length > 1 ? 's' : ''} you don't qualify for right now
          </summary>
          <div className="mt-3 space-y-3">
            {others.map(r => <ProgramCard key={r.program} r={r} text={claim.cards?.[r.program]} check={claim.live_checks?.find(l => l.program === r.program)} {...{ submitted, checked, setChecked }} />)}
          </div>
        </details>
      )}

      <Footer onBack={() => setStep(2)}>
        <button className={primary} onClick={() => setStep(4)}>Check what we filled<Icon name="chevron" className="h-4 w-4" /></button>
      </Footer>
    </section>
  )
}

function Stat({ label, value, tint, sub }) {
  return (
    <div className={cx(card, 'p-4')}>
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className={cx('mt-1 text-3xl font-extrabold tracking-tight', tint)}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-stone-500">{sub}</p>}
    </div>
  )
}

function ProgramCard({ r, text, check, submitted, checked, setChecked, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const p = PROGRAMS[r.program] ?? { name: r.program, icon: 'file', tint: 'bg-stone-100 text-stone-600' }
  const u = URGENCY[submitted ? 'none' : r.urgency] ?? URGENCY.none
  const days = r.deadline ? daysLeft(r.deadline) : null
  const proof = r.proof ?? []
  const got = proof.filter(x => checked[`${r.program}:${x}`]).length
  const muted = r.status === 'no'
  const panelId = `panel-${r.program}`

  return (
    <article className={cx(card, 'relative overflow-hidden transition', muted && 'opacity-80', open && 'ring-teal-600/30')}>
      <span className={cx('absolute inset-y-0 left-0 w-1.5', muted ? 'bg-stone-200' : u.bar)} aria-hidden="true" />
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={panelId} className={cx('flex w-full items-start gap-4 p-5 pl-6 text-left', focusRing)}>
        <div className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', p.tint)}><Icon name={p.icon} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold">{p.name}</h3>
            <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', STATUS[r.status]?.cls)}>{STATUS[r.status]?.label}</span>
            {!muted && u.label && <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', u.chip)}>{u.label}</span>}
          </div>
          <p className="mt-1 text-stone-600">{text || r.reason}</p>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span className="font-semibold text-stone-800">{r.amount_text}</span>
            {!muted && (
              <span className={cx('inline-flex items-center gap-1.5 font-semibold', u.text)}>
                <Icon name="clock" className="h-4 w-4" />
                {submitted && r.deadline ? 'Submitted' : days === null ? (r.program === 'housing' && r.status === 'likely' ? 'Call now' : 'No deadline') : days < 0 ? 'Deadline passed' : `${days} day${days === 1 ? '' : 's'} left`}
              </span>
            )}
            {proof.length > 0 && !muted && <span className="text-stone-500">{got}/{proof.length} proof ready</span>}
          </div>
        </div>
        <Icon name="down" className={cx('mt-1 h-5 w-5 shrink-0 text-stone-400 transition', open && 'rotate-180')} />
      </button>

      {open && (
        <div id={panelId} className="animate-rise border-t border-stone-100 bg-stone-50/60 px-6 py-5">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              {proof.length > 0 ? (
                <>
                  <p className="mb-2 text-sm font-semibold">Proof checklist</p>
                  <ul className="space-y-1.5">
                    {proof.map(x => {
                      const k = `${r.program}:${x}`
                      return (
                        <li key={x}>
                          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg p-1.5 text-sm hover:bg-white">
                            <input type="checkbox" checked={!!checked[k]} onChange={e => setChecked(c => ({ ...c, [k]: e.target.checked }))} className="mt-0.5 h-4 w-4 rounded accent-teal-700" />
                            <span className={checked[k] ? 'text-stone-400 line-through' : 'text-stone-700'}>{x}</span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-stone-600">No proof needed.</p>
              )}
            </div>
            <div className="space-y-3 text-sm">
              {r.deadline && (
                <div><p className="text-xs font-medium text-stone-500">Deadline</p><p className="font-semibold">{fmtDate(r.deadline)}</p></div>
              )}
              {p.note && <p className="rounded-lg bg-amber-50 p-2.5 text-amber-900">{p.note}</p>}
              <div className="flex items-center gap-2"><Icon name="phone" className="h-4 w-4 text-stone-500" /><span className="font-medium">{r.contact}</span></div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-stone-200">
                {check ? (
                  <>
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-800"><Icon name="shield" className="h-4 w-4" />Checked live · {fmtTime(check.checked_at)}</p>
                    <p className="mt-1 text-stone-700">{check.summary}</p>
                    <a href={check.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-medium text-teal-700 underline-offset-2 hover:underline">Read the update<Icon name="external" className="h-3.5 w-3.5" /></a>
                  </>
                ) : (
                  <p className="text-stone-600">Not checked live. Confirm with the agency.</p>
                )}
                <p className="mt-2 border-t border-stone-100 pt-2 text-xs text-stone-500">
                  Official source: <a href={r.source_url} target="_blank" rel="noreferrer" className="font-medium text-stone-700 underline underline-offset-2">{r.source_name}</a>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}

/* ---------- 5 + 6. forms and review ---------- */

const foodBody = items => {
  const total = items.reduce((s, f) => s + (f.estimated_usd || 0), 0)
  return { facts: { food_items: items, food_total_usd: total }, field: { form: 'snap', key: 'food_total', value: `$${total}` } }
}
const formProgress = fields => {
  const ok = fields.filter(f => f.state !== 'missing').length
  return { ok, total: fields.length, pct: Math.round((100 * ok) / (fields.length || 1)) }
}

function FormTabs({ claim, form, setForm }) {
  return (
    <div role="tablist" className="mb-5 grid gap-3 sm:grid-cols-2">
      {formKeys(claim).map(k => {
        const pr = formProgress(claim.forms[k])
        const active = form === k
        return (
          <button key={k} role="tab" aria-selected={active} onClick={() => setForm(k)} className={cx('rounded-2xl p-4 text-left transition', focusRing, active ? 'bg-white shadow-sm ring-2 ring-teal-600' : 'bg-white/50 ring-1 ring-stone-200 hover:bg-white')}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold">{FORMS[k].name}</p>
              <span className="text-sm font-semibold text-stone-600">{pr.ok}/{pr.total}</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-stone-200"><div className="h-1.5 rounded-full bg-teal-600 transition-all duration-500" style={{ width: `${pr.pct}%` }} /></div>
          </button>
        )
      })}
    </div>
  )
}

function CheckField({ f, form, edit, sync }) {
  // Filled fields stay collapsed until she chooses to edit them (SPEC § User flow, step 5)
  const [open, setOpen] = useState(f.state !== 'filled')
  const id = `${form}-${f.key}`
  const body = value => ({ field: { form, key: f.key, value } })
  if (!open)
    return (
      <div className={cx(card, 'flex items-center gap-3 p-4')}>
        <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', FIELD.filled.dot)} aria-hidden="true" />
        <div className="min-w-0 flex-1"><p className="text-xs text-stone-500">{f.label}</p><p className="truncate font-medium">{f.value}</p></div>
        <button onClick={() => setOpen(true)} aria-label={`Edit ${f.label}`} className={cx('inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-semibold text-teal-700 hover:bg-teal-50', focusRing)}><Icon name="pen" className="h-3.5 w-3.5" />Edit</button>
      </div>
    )
  return (
    <div className={cx(card, 'p-4 transition focus-within:ring-2 focus-within:ring-teal-600')}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-stone-700">{f.label}</label>
        <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', FIELD[f.state]?.cls)}>{FIELD[f.state]?.label}</span>
      </div>
      <input id={id} value={f.value ?? ''} onChange={e => edit(body(e.target.value))} onBlur={e => sync(body(e.target.value))} placeholder="Type here" className={inputCls} />
    </div>
  )
}

function Check({ claim, edit, sync, setStep }) {
  const keys = formKeys(claim)
  const [form, setForm] = useState(keys[0])
  const [filter, setFilter] = useState('todo')
  // Freeze which fields need attention per tab, so a field doesn't vanish while she types into it
  const todoKeys = useMemo(() => new Set((claim.forms?.[form] ?? []).filter(f => f.state !== 'filled').map(f => f.key)), [form]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!keys.length) return <section><ScreenHeader eyebrow="Step 5 of 6" title="Nothing to check" /></section>
  const all = claim.forms[form]
  const todo = all.filter(f => todoKeys.has(f.key))
  const shown = filter === 'todo' ? todo : all
  return (
    <section>
      <ScreenHeader eyebrow="Step 5 of 6" title="Check what we filled">We filled these in from your story. Fix only what needs you. Nothing is sent until you submit it yourself.</ScreenHeader>
      <FormTabs {...{ claim, form, setForm }} />

      <div className="mb-4 inline-flex rounded-xl bg-stone-200/70 p-1" role="radiogroup" aria-label="Show fields">
        {[['todo', `Needs attention (${todo.length})`], ['all', `All fields (${all.length})`]].map(([k, l]) => (
          <button key={k} role="radio" aria-checked={filter === k} onClick={() => setFilter(k)} className={cx('rounded-lg px-4 py-1.5 text-sm font-semibold transition', focusRing, filter === k ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900')}>{l}</button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={cx(card, 'animate-rise flex flex-col items-center p-10 text-center')}>
          <span className="grid h-14 w-14 animate-pop place-items-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="check" className="h-7 w-7" /></span>
          <p className="mt-3 text-lg font-bold">All fields look good</p>
          <button className="mt-1 text-sm font-medium text-teal-700 hover:underline" onClick={() => setFilter('all')}>Show all fields</button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map(f => <CheckField key={f.key} {...{ f, form, edit, sync }} />)}
        </div>
      )}
      {form === 'snap' && <FoodList claim={claim} editable edit={edit} sync={sync} />}

      <Footer onBack={() => setStep(3)}>
        <button className={primary} onClick={() => setStep(5)}>Looks right, let's finish<Icon name="chevron" className="h-4 w-4" /></button>
      </Footer>
    </section>
  )
}

function FoodList({ claim, editable, edit, sync }) {
  const items = claim.facts?.food_items ?? []
  if (!items.length) return null
  const change = (i, k, v) => foodBody(items.map((f, j) => (j === i ? { ...f, [k]: k === 'estimated_usd' ? Number(v) || 0 : v } : f)))
  const add = () => {
    const body = foodBody([...items, { item: '', quantity: '', estimated_usd: 0 }])
    edit(body)
    sync(body)
  }
  const removeRow = i => {
    const body = foodBody(items.filter((_, j) => j !== i))
    edit(body)
    sync(body)
  }
  return (
    <div className={cx(card, 'mt-5 overflow-hidden')}>
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-5 py-3.5">
        <div>
          <h3 className="font-bold">Food you lost</h3>
          <p className="text-xs text-stone-500">{editable ? 'Edit any amount. The total updates on its own.' : 'From your fridge photo and story'}</p>
        </div>
        <p className="text-right"><span className="block text-xs text-stone-500">Total</span><span className="text-2xl font-extrabold text-emerald-700">${claim.facts.food_total_usd}</span></p>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
          <tr><th className="px-5 py-2 font-semibold">Item</th><th className="px-2 py-2 font-semibold">Amount</th><th className="px-2 py-2 text-right font-semibold">Est. $</th>{editable && <th className="w-10"><span className="sr-only">Remove</span></th>}</tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {items.map((f, i) => (
            <tr key={i}>
              {['item', 'quantity', 'estimated_usd'].map(k => (
                <td key={k} className={cx('py-2', k === 'item' ? 'px-5' : 'px-2', k === 'estimated_usd' && 'text-right')}>
                  {editable ? (
                    <input
                      aria-label={`${k === 'estimated_usd' ? 'Estimated dollars' : k === 'quantity' ? 'Amount' : 'Item'}, row ${i + 1}`}
                      type={k === 'estimated_usd' ? 'number' : 'text'} min="0" value={f[k]}
                      onChange={e => edit(change(i, k, e.target.value))} onBlur={() => sync(foodBody(items))}
                      className={cx('w-full rounded-lg border border-transparent bg-transparent px-2 py-1 transition hover:border-stone-300 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20', k === 'estimated_usd' && 'text-right')}
                    />
                  ) : k === 'estimated_usd' ? <span className="font-medium">${f[k]}</span> : f[k]}
                </td>
              ))}
              {editable && (
                <td className="pr-3 text-right">
                  <button onClick={() => removeRow(i)} aria-label={`Remove row ${i + 1}`} className={cx('rounded-md p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600', focusRing)}><Icon name="x" className="h-4 w-4" /></button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {editable && <button onClick={add} className={cx('w-full border-t border-stone-100 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50', focusRing)}>+ Add an item</button>}
    </div>
  )
}

/* ---------- 7. handoff ---------- */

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
    ...formKeys(claim).flatMap(k => [FORMS[k].name, ...claim.forms[k].map(x => `  ${x.label}: ${x.value || 'MISSING'}`), '']),
    'Live checks:',
    ...(claim.live_checks ?? []).map(l => `  ${PROGRAMS[l.program]?.name}: ${l.summary} ${l.url} (checked ${l.checked_at})`),
  ]
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }))
  download('claim-proof.txt', url)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  photos.forEach((p, i) => download(`${p.kind}-${i + 1}-${p.name}`, p.url))
}

function CopyRow({ id, label, value, copied, setCopied, notify, multiline }) {
  const done = copied[id]
  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(c => ({ ...c, [id]: true }))
    notify(`Copied ${label.toLowerCase()}`)
  }
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full transition', done ? 'bg-emerald-500 text-white' : value ? 'bg-stone-100 text-stone-400' : 'bg-rose-50 text-rose-500')}>
        {done ? <Icon name="check" className="h-3.5 w-3.5" /> : value ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : '!'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-stone-500">{label}</p>
        {multiline ? <pre className="whitespace-pre-wrap font-sans text-sm font-medium">{value}</pre> : <p className={cx('truncate font-medium', !value && 'text-rose-700')}>{value || 'Missing: add it in Review or on the official site'}</p>}
      </div>
      {value && (
        <button onClick={copy} aria-label={`Copy ${label}`} className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition', focusRing, done ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-700 hover:bg-teal-50 hover:text-teal-800')}>
          <Icon name={done ? 'check' : 'copy'} className="h-4 w-4" />{done ? 'Copied' : 'Copy'}
        </button>
      )}
    </li>
  )
}

function Finish({ claim, photos, edit, sync, setStep, copied, setCopied, notify }) {
  const submitted = claim.status === 'submitted'
  const toggle = () => {
    const body = { status: submitted ? 'ready' : 'submitted' }
    edit(body)
    sync(body)
    if (!submitted) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const rowProps = { copied, setCopied, notify }

  return (
    <section>
      {submitted ? (
        <div className={cx(card, 'animate-rise mb-8 flex flex-col items-center p-8 text-center')}>
          <span className="grid h-16 w-16 animate-pop place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-600/30"><Icon name="check" className="h-8 w-8" /></span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight">You did it!</h2>
          <p className="mt-2 max-w-md text-stone-600">Your claim is marked as submitted and the countdown has stopped. Keep your proof in case the agency asks for it.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button className={ghost} onClick={() => downloadProof(claim, photos)}><Icon name="download" className="h-4 w-4" />Download proof</button>
            <button className={cx(ghost, 'text-stone-500')} onClick={toggle}>Undo</button>
          </div>
        </div>
      ) : (
        <ScreenHeader eyebrow="Step 6 of 6" title="One click or one call each">We did the paperwork. You finish each one yourself: we never ask for your password and never press Submit for you.</ScreenHeader>
      )}

      <ol className="space-y-5">
        {formKeys(claim).map((form, i) => {
          const fields = claim.forms[form]
          const ids = fields.filter(f => f.value).map(f => `${form}:${f.key}`)
          const done = ids.filter(id => copied[id]).length
          const snap = form === 'snap'
          return (
            <HandoffStep
              key={form} n={i + 1} title={FORMS[form].name}
              sub={snap ? 'Easiest: call and read the script below. No login needed.' : 'Easiest: let the autofill fill the form, check it, then press Submit yourself.'}
              action={snap ? <a href="tel:+18444643447" className={primary}><Icon name="phone" className="h-4 w-4" />Call 844-464-3447</a> : null}
            >
              {snap ? <SnapCallScript claim={claim} {...rowProps} /> : <DwsdAutofill fields={fields} notify={notify} />}
              <details className="group">
                <summary className={cx('flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold text-stone-600 hover:bg-stone-50', focusRing)}>
                  <Icon name="chevron" className="h-4 w-4 transition group-open:rotate-90" />
                  {snap ? 'Or apply on MI Bridges and copy each answer' : 'Or fill the form by hand with copy buttons'}
                  {ids.length > 0 && <span className="ml-auto text-xs font-medium text-stone-500">{done}/{ids.length} copied</span>}
                </summary>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-sm text-stone-600">
                  <span>{FORMS[form].note}</span>
                  <a href={FORMS[form].url} target="_blank" rel="noreferrer" className={cx(ghost, 'text-sm')}>Open {FORMS[form].portal}<Icon name="external" className="h-4 w-4" /></a>
                </div>
                <ul className="divide-y divide-stone-100 border-t border-stone-100">
                  {fields.map(f => <CopyRow key={f.key} id={`${form}:${f.key}`} label={f.label} value={f.value} {...rowProps} />)}
                  {snap && claim.facts?.food_items?.length > 0 && (
                    <CopyRow id="snap:food_list" label="Itemized food list" value={foodText(claim.facts.food_items)} multiline {...rowProps} />
                  )}
                </ul>
              </details>
            </HandoffStep>
          )
        })}
        <HandoffStep n={formKeys(claim).length + 1} title="DTE outage credit: nothing to do" sub="With a smart meter the credit comes on its own in 1 to 2 bills. With an older meter, call 800-477-4747 to ask for it.">
          {claim.dte_letter && (
            <details className="group">
              <summary className={cx('flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold text-stone-600 hover:bg-stone-50', focusRing)}>
                <Icon name="chevron" className="h-4 w-4 transition group-open:rotate-90" />Optional: ask DTE for an outage letter (extra proof for SNAP)
              </summary>
              <ul className="border-t border-stone-100"><CopyRow id="dte_letter" label="DTE letter" value={claim.dte_letter} multiline {...rowProps} /></ul>
            </details>
          )}
        </HandoffStep>
      </ol>

      {!submitted && (
        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl bg-teal-800 p-6 text-white sm:flex-row sm:items-center">
          <div>
            <p className="text-lg font-bold">Sent it on the official site?</p>
            <p className="text-teal-100">Mark it here so we stop the countdown.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => downloadProof(claim, photos)} className={cx(btnBase, 'bg-white/10 text-white ring-1 ring-white/30 hover:bg-white/20')}><Icon name="download" className="h-4 w-4" />Download proof</button>
            <button onClick={toggle} className={cx(btnBase, 'bg-white text-teal-900 hover:bg-teal-50')}><Icon name="check" className="h-4 w-4" />I submitted my claim</button>
          </div>
        </div>
      )}

      <Footer onBack={() => setStep(4)} />
    </section>
  )
}

function HandoffStep({ n, title, sub, action, progress, children }) {
  return (
    <li className={cx(card, 'overflow-hidden')}>
      <div className="flex flex-wrap items-center gap-4 border-b border-stone-100 p-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-700 font-bold text-white">{n}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">{title}</h3>
          <p className="text-sm text-stone-600">{sub}</p>
          {progress && (
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 w-32 rounded-full bg-stone-200"><div className="h-1.5 rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${(100 * progress.done) / progress.total}%` }} /></div>
              <span className="text-xs font-medium text-stone-500">{progress.done}/{progress.total} copied</span>
            </div>
          )}
        </div>
        {action}
      </div>
      {children}
    </li>
  )
}

function DwsdAutofill({ fields, notify }) {
  const ref = useRef(null)
  const { href, count } = useMemo(() => buildBookmarklet(fields), [fields])
  // React blocks javascript: URLs in JSX, so the bookmarklet href is set on the DOM node directly
  useEffect(() => ref.current?.setAttribute('href', href), [href])
  const copyCode = async () => {
    await navigator.clipboard.writeText(href)
    notify('Copied autofill code')
  }
  return (
    <div className="border-b border-stone-100 bg-teal-50/60 p-5">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-bold text-teal-900"><Icon name="sparkle" className="h-4 w-4" />Fill the DWSD form for me</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-700">
            <li>Drag the button to your bookmarks bar.</li>
            <li>Open the DWSD claim form and click the bookmark.</li>
            <li>Check every field, add your photos, then press Submit yourself.</li>
          </ol>
          <p className="mt-2 text-xs text-stone-500">It fills {count} field{count === 1 ? '' : 's'} on the form and never presses Submit. If something doesn't fill, use the copy buttons below.</p>
          <p className="mt-1 text-xs font-semibold text-amber-800">Demo: this is Denise's sample data. Don't press Submit on the real form.</p>
        </div>
        <div className="flex flex-col gap-2">
          <a
            ref={ref}
            draggable="true"
            onClick={e => (e.preventDefault(), notify('Drag this button to your bookmarks bar'))}
            className={cx(primary, 'cursor-grab active:cursor-grabbing')}
            title="Drag me to your bookmarks bar"
          >
            <Icon name="sparkle" className="h-4 w-4" />Fill DWSD form
          </a>
          <button onClick={copyCode} className={cx(ghost, 'text-sm')}><Icon name="copy" className="h-4 w-4" />Copy code</button>
        </div>
      </div>
    </div>
  )
}

function SnapCallScript({ claim, copied, setCopied, notify }) {
  const script = snapCallScript(claim)
  return (
    <div className="border-b border-stone-100 bg-teal-50/60 p-5">
      <p className="flex items-center gap-2 font-bold text-teal-900"><Icon name="phone" className="h-4 w-4" />What to say when they answer</p>
      <p className="mt-2 rounded-xl bg-white p-4 text-lg leading-relaxed text-stone-800 ring-1 ring-teal-600/15">{script}</p>
      <p className="mt-2 text-xs text-stone-500">Read it out loud. Have your food list and outage proof nearby. They may ask you to sign a form.</p>
      <ul className="mt-2 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200"><CopyRow id="snap:call_script" label="Call script" value={script} {...{ copied, setCopied, notify }} /></ul>
    </div>
  )
}
