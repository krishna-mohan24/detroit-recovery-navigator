# Detroit Recovery Navigator

**After a storm, Detroit residents lose food, power and sometimes a basement, then lose the aid they qualify for because they miss a deadline.** Recovery Navigator finds the help a resident qualifies for, gathers the proof, pre-fills the forms and counts down the deadline. She always logs in and submits herself.


<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/pipeline-dark.svg">
  <img src="assets/pipeline-light.svg" alt="Pipeline: story and photo, gap questions, rules engine, live Tavily verify, pre-filled forms, handoff">
</picture>

## The problem

Aid after a storm is spread across agencies, each with its own form, proof and clock:

- **SNAP food replacement** must be reported within 10 days of the outage.
- **DWSD sewer backup claims** must be filed within 45 days of discovery, and need a Service Request number you only get by phone.
- **DTE outage credits** are automatic for most customers, but only if the outage is long enough.

Most people find out about these after the window has closed.

## Where existing tools stop, Recovery Navigator starts

A few tools cover pieces of this, but not the same piece:

- **AidFinder** and **AidAgents** match survivors with aid after a state or federally declared disaster. Most of Denise's storms never get a declaration, so a local outage or a flooded basement falls outside what they're built for.
- **Propel** tracks a SNAP user's EBT balance, not a food replacement deadline.
- **MI Bridges** already takes the SNAP affidavit online. Recovery Navigator doesn't replace it, it gets the resident form-ready before she gets there.

Recovery Navigator is the only one that ties one Detroit resident's story to SNAP, DTE and DWSD together, with a deadline counting down on each, whether or not anyone ever declares a disaster.

## Addressing early feedback

- **Safety first.** *(planned, frontend)* Before anything else: stay out of flood water, keep away from anything wet and electrical, throw out spoiled food, call 911 if in danger.
- **Nothing gets lost on refresh.** *(planned, frontend)* Progress saves to `localStorage`, with a calendar reminder per deadline.
- **Food today, not just food replacement later.** *(planned, frontend)* Replacement benefits take days to arrive, so the app also points to 211 and nearby pantries.
- **Deadlines that respect the calendar.** *(planned, rules engine)* A SNAP deadline landing on a weekend or holiday rolls to the next weekday.
- **Waivers, caught live.** *(built)* The verifier searches official sources for every eligible program before a deadline shows as final, so a USDA post-storm waiver of the 10-day SNAP limit surfaces as "confirm with the agency," not a false "missed."
- **Honest about renters.** *(planned, rules engine)* State sewer law defines a claimant as the property owner. Until DWSD confirms renters can claim for belongings, a renter's DWSD claim shows as "maybe," not "likely."

## How it works

A resident tells her story in plain words. The app does the rest.

1. **Story:** she types what happened, or taps "Try Denise's story". A fridge photo is optional.
2. **Gap questions:** one question at a time for anything missing (address, SNAP case number, outage dates, DWSD Service Request number).
3. **Uploads:** fridge, basement and outage-proof photos, all skippable. A readiness score shows "Your claim is 80% ready".
4. **Plan:** one card per program with status, estimated dollars, a deadline countdown, a proof checklist, a source link and when it was last checked.
5. **Pre-filled form:** SNAP first, then DWSD. Each field is marked `filled`, `missing` or `needs review`.
6. **Review:** every field is editable.
7. **Handoff:** a copy button on every field, an "Open portal" link, proof download and a DTE letter request. She marks the claim "Submitted" and the countdown stops.

### Demo: Denise

> "My name is Denise. I rent in Jefferson Chalmers. The power went out 5 days ago in the big storm and came back after about 4 days. All my food spoiled. I get SNAP. Sewage came up in my basement the same night."

| Program | Result |
|---|---|
| SNAP food replacement | Likely. Deadline in 5 days (urgent) |
| DTE outage credit | Likely. 1 day of credit, automatic |
| DWSD sewer claim | Likely. Deadline in 40 days |
| Private sewer repair | Not eligible (renter, the landlord can apply) |
| Emergency housing | Not needed |

## Design principles

- **The rules engine decides, Claude explains.** `rules.py` is plain Python that sets eligibility, deadlines and dollar amounts. Claude never changes them.
- **Tavily keeps it current.** For every eligible program, the verifier searches official sources only (3 results, 15-second timeout) for newer waivers or changes. A live update appears only with a real returned URL, and every card shows when it was last checked.
- **A fixed pipeline, not a free-roaming agent.** Each step writes to one claim object, and every AI step has a rules-based fallback. If Claude or Tavily fails, she sees the rules-based plan, not an error.
- **She submits, always.** The app never stores portal passwords and never presses Submit on a real portal.
- **Honest language.** "Likely", "maybe" and "confirm with the agency". It never promises approval. Plain language at about a 6th-grade reading level.

## Pipeline

| # | Step | Type |
|---|---|---|
| 1 | Intake: story and photos to facts and itemized food | Claude + vision |
| 2 | Gap loop: one question at a time | Claude |
| 3 | Rules engine: eligibility, deadlines, dollars | Python, no AI |
| 4 | Verifier: newer waivers or changes, with URLs | Tavily + Claude |
| 5 | Form filler and writer: form fields, card text, DTE letter | Claude |

The claim object moves through `facts` → `rules` → `live_checks` → `forms` → `status` (`draft`, `ready`, `submitted`).

## Tech stack

| Layer | Choice |
|---|---|
| Backend | Python 3.12, FastAPI, Uvicorn, Pydantic |
| Frontend | React, Vite, Tailwind |
| AI | `anthropic` SDK, `claude-sonnet-5-5`, forced tool calls for structured output, vision for photos |
| Live data | `tavily-python` search |
| State | In-memory claim per session, no database |

## Getting started

> The build is in progress. These are the target commands. See [Status](#status).

```bash
# backend (port 8000, API docs at /docs), run from the repo root
uvicorn backend.main:app --reload

# frontend (port 5173)
cd frontend
npm install
npm run dev
```

Create a `.env` with:

```
ANTHROPIC_API_KEY=...
TAVILY_API_KEY=...
CLAUDE_MODEL=claude-sonnet-5-5   # default
```

With no keys set, the API returns Denise's demo claim, so the whole flow still clicks through.

## API

| Endpoint | Purpose |
|---|---|
| `GET /api/status` | Which keys are on, model, today's date |
| `POST /api/intake` | `{story, image?, lang}` to a claim with facts and the next question |
| `POST /api/answer` | `{claim_id, answer}` to updated facts and the next question or done |
| `POST /api/plan` | `{claim_id}` to rules, live checks, cards, forms and the DTE letter |
| `PATCH /api/claim/{id}` | Review edits to form fields, status updates |

## Repository layout

```
SPEC.md                  Build spec: product, rules, flow, guardrails
tasks/                   Three-person task split and the shared claim contract
  README.md              Claim shape and function signatures
  demo_claim.json        Denise's expected output, used as mock data and fallback
  person-1-backend.md    FastAPI, models, rules engine
  person-2-ai-tavily.md  Intake, verifier, form filler
  person-3-frontend.md   The seven screens
backend/                 FastAPI app (in progress)
frontend/                React app (in progress)
```

## Status

All three tracks are merged to `main`: backend rules and API, the Claude + Tavily pipeline, and the React frontend. Denise's story runs end to end locally.

- **Merged:** spec, task split, rules engine, API, pipeline, frontend, welcome screen, DWSD autofill bookmarklet, the "no double entry" spec change, and the 6-screen flow with SNAP call script and the pipeline wired into the API ([#7](https://github.com/krishna-mohan24/detroit-recovery-navigator/pull/7))
- **In review ([#10](https://github.com/krishna-mohan24/detroit-recovery-navigator/pull/10)):** live-check fixes in the verifier (no translated, unrelated or outdated pages)
- **Still open:** confirm the live DWSD form labels (`tasks/dwsd-fields.md`) and the CDBG-DR phone number before the demo

`SPEC.md` is the source of truth. Spec changes go into the spec first, then the code.

**Out of scope:** user accounts, saved history, live outage maps, SMS alerts, deployment.

## Future enhancements

The rules engine still decides eligibility, deadlines and dollars, and the resident still submits herself.

- **Structured outputs:** guaranteed-valid JSON from Claude for intake, forms and live checks
- **Full-page live checks:** Tavily extract on the chosen official page, so a live check can quote the actual rule or deadline
- **More proof from photos:** read basement damage and outage screenshots to fill DWSD and SNAP fields
- **Her language:** Spanish, Arabic and Bengali for cards, call script and letters
- **Smarter questions:** ask only what changes her eligibility or a form
- **Voice intake:** tell the story out loud instead of typing
- **Deadline watch:** re-check official sources daily and alert her to an extension (needs storage)
- **Ask about my plan:** a chat grounded in her claim and the live sources
- **Quality:** an eval set of sample stories, refusal handling, and "check this" flags on facts Claude guessed

## Disclaimer

Recovery Navigator is a preparation aid, not legal or financial advice, and it is not affiliated with any agency named here. Eligibility results are estimates. Always confirm with the agency, and check the deadline on the official source.

## Author

Krishna Mohan Rallabandi
