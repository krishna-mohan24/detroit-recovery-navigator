# Detroit Recovery Navigator

Build spec · Claude Community × Tavily Build Day · Dec 12, 2026 · Krishna Mohan Rallabandi

## Product

A local web app that protects post-storm aid claims for Detroit residents. It finds the help they qualify for, gathers the proof, pre-fills the forms and tracks the deadline. The resident always logs in and submits the claim.

- **User:** a Detroit resident 2 to 10 days after a storm or outage
- **Track:** Ready for Anything (Claude Community × Tavily Build Day)
- **Target:** working local app in 60 minutes, no deployment
- **Priority form:** SNAP food replacement (10-day deadline). DWSD flood claim is second

**No double entry.** The resident never fills out a form in our app. They tell their story, answer only the facts we can't work out (address, case number, Service Request number), check what we filled, then finish each program with **one click or one call**. The app does the thinking (which help, which deadline, what proof, what to write). The agency gets the resident's own submission.

**Why the resident still submits on the official site:** MI Bridges needs the resident's own login, and the app never holds their password. SNAP replacement needs their signed statement. None of these agencies offers a public way for an outside app to file a claim.

## Demo scenario

Use this story as the sample input and the expected-output check.

> "My name is Denise. I rent in Jefferson Chalmers. The power went out 5 days ago in the big storm and came back after about 4 days. All my food spoiled. I get SNAP. Sewage came up in my basement the same night."

| Fact | Value |
|---|---|
| Outage start | Today minus 5 days |
| Hours without power | 100 |
| Storm scale | Major (DTE 96-hour threshold applies) |
| Gets SNAP | Yes |
| Food lost | About $160–300, from the fridge photo |
| Basement flooding | Yes, discovered the same day |
| Housing | Renter |
| Displaced | No |

**Expected result:** SNAP likely, deadline in 5 days (soon). DTE credit likely, 1 day of credit, automatic. DWSD claim likely, deadline in 40 days. Sewer repair: not eligible (renter, landlord can apply). Housing: not needed.

## User flow

Six screens, in this order:

1. **Story:** text box, "Try Denise's story" button, optional fridge photo upload
2. **Gap questions:** one question at a time for missing facts (address, SNAP case number, outage dates, DWSD Service Request number)
3. **Uploads:** fridge photo, basement photos, outage proof. Skippable, with a readiness score: "Your claim is 80% ready"
4. **Plan:** one card per program with status, estimated dollars, deadline countdown, proof checklist, source link and "last checked" time
5. **Check what we filled:** one screen that replaces the separate Form and Review screens. SNAP first, then DWSD. It opens on the fields that need attention (missing or "check this"). Every field is editable inline, and filled fields stay collapsed
6. **Finish:** one action per program (see Autofill and handoff): DWSD by bookmarklet, SNAP by phone script or MI Bridges, DTE nothing to do. Copy buttons, proof download and the DTE letter stay as fallbacks. The resident marks it "Submitted" and the countdown stops

## Program rules

The rules engine (`rules.py`) decides eligibility, deadlines and dollar amounts. Claude only explains the results and never changes them.

| Program | Eligible when | Deadline | Amount | Proof | Contact | Source |
|---|---|---|---|---|---|---|
| SNAP food replacement | Gets SNAP + food spoiled in an outage of 4+ hours | Outage start + 10 days, unless the state announces an extension | Food value, up to 1 month of SNAP benefits | Outage proof, itemized food list with $, Food Replacement Affidavit (DHS-601) | 844-464-3447, MI Bridges | MDHHS |
| DTE outage credit | Automatic for smart-meter customers. Legacy-meter customers may have to request it (unconfirmed). Outage over 16 h (local), 48 h (1–10% of customers out) or 96 h (major), or 6+ outages in 12 months | None, automatic within 1–2 billing cycles | $42/day for outages Oct 1, 2025–Sep 30, 2026; $44/day after. +1 credit per extra 24 h | None | 800-477-4747 | DTE |
| DWSD sewer backup claim | Basement backup or flooding | Discovery date + 45 days | Cleanup and damaged property, if approved | DWSD Service Request number (call first), photos, receipts | 313-267-8000 | DWSD |
| CDBG-DR Private Sewer Repair | Homeowner + flooding + income at or below 80% AMI + eligible neighborhood. Show as "maybe" | Rolling, while funds last | Free backwater valve, sump pump, sewer line repair | Ownership, income, ID | 313-628-1130 (program flyer; 313-806-9972 also appears in a 2025 packet, confirm before demo) | City of Detroit |
| Emergency housing | Can't safely stay in the home | Call now | Temporary housing | ID, address | 866-313-2520 | City of Detroit |

- **Status values:** `likely`, `maybe`, `no`
- **Urgency:** `missed` (past deadline), `urgent` (3 days or less), `soon` (10 days or less), `ok`

## Forms to pre-fill

The app keeps its own copy of each form with these fields, filled from the story, the gap answers and the photos. Mark each field `filled`, `missing` or `needs review`.

### 1. SNAP food replacement (build first)

- Full name, address, phone
- SNAP case number (ask; optional)
- Outage start date and time, power restored date and time, total hours
- Cause (storm, outage)
- Food lost: item, quantity, estimated $ (from the fridge photo, editable)
- Total value of food lost
- Proof of outage attached: DTE letter or account screenshot (yes/no)
- Date signed (the resident signs in the portal or on paper)
- Handoff: phone 844-464-3447 with the call script first, or MI Bridges (newmibridges.michigan.gov), or the resident's caseworker

### 2. DWSD sewer backup claim (second)

- DWSD Service Request number (required; app tells the resident to call 313-267-8000 first)
- Date and time the backup happened or was discovered
- Address of the affected property, including cross streets
- Full names of everyone living in the home
- Description of what happened
- Damaged items with estimated value
- Photos of water and damage, cleanup and repair receipts
- Handoff: DWSD online Notice of Claim (detroitmi.gov/DamageClaimForm)

**Autofill (stretch):** see Autofill and handoff. The DWSD bookmarklet replaces the earlier Playwright agent and local mock form.

## Autofill and handoff

Verified Dec 12, 2026 from public pages. Field-level detail for each portal is unconfirmed unless stated.

| Portal | Account needed | Handoff |
|---|---|---|
| DWSD Notice of Claim (public Smartsheet form, linked from detroitmi.gov/DamageClaimForm) | No. The resident needs a Service Request number first (call 313-267-8000) | **Autofill bookmarklet.** The resident opens the real form, clicks the bookmarklet, reviews the filled fields and presses Submit |
| SNAP food replacement (MI Bridges or phone) | Phone: no. MI Bridges: yes (the resident's login) | **Phone first: a call script.** The resident calls 844-464-3447 and reads it. MI Bridges with copy buttons is the second option. Add a filled PDF only if the current form is confirmed fillable. DHS-601 is unconfirmed as the current form |
| DTE credit | n/a | Nothing to submit for smart-meter customers. Optional proof letter |
| CDBG-DR sewer repair | City application page | "Maybe" card with contact and link. No autofill |
| Emergency housing | n/a | Phone call |

**SNAP call script rules**
- The frontend builds it from the reviewed SNAP fields with a fixed template. No Claude call and no new API field
- Plain language, about 6th-grade level, short enough to read aloud in under a minute: who the resident is, their SNAP case number (if they have one), that a storm outage spoiled their food, outage start and end and total hours, total food lost, and that they have an itemized list and outage proof ready
- It shows only fields the resident has filled. A missing one becomes a prompt such as "I don't have my case number with me"
- Every value comes from the claim; the script never adds facts. It says the resident is asking for food replacement, never that it is approved

**DWSD bookmarklet rules**
- The frontend builds it from the reviewed claim fields. It runs in the resident's own browser on the Smartsheet page. No backend call and no server-side browser
- It matches inputs by visible label and sets values. It never clicks Submit and never uploads files
- Field labels on the live form are not yet confirmed. Someone opens the form in a browser and records them in `tasks/dwsd-fields.md` before the bookmarklet is built
- If the page blocks bookmarklets (for example with a content security policy) or a label doesn't match, the copy buttons remain the fallback
- The app never submits on the resident's behalf. A server-side or scripted submit to a real portal is out of scope and needs its own spec change with an explicit consent step

## Tech stack

Backend is Python + FastAPI. Pydantic models define the claim, the facts and Claude's tool schemas in one place, and FastAPI's `/docs` page lets agents test endpoints. A Node draft (`rules.js`, `server.js`) exists and gets ported, with the same logic.

| Layer | Choice | Notes |
|---|---|---|
| Backend | Python 3.12, FastAPI, Uvicorn, Pydantic | `uvicorn backend.main:app --reload` from the repo root, port 8000 |
| Frontend | React + Vite + Tailwind | `npm run dev` on port 5173, calls the API |
| AI | `anthropic` SDK, model `claude-sonnet-5-5` | Forced tool calls for structured output, vision for photos |
| Live data | `tavily-python` search | Official domains only, 3 results, 15-second timeout |
| DWSD autofill | JavaScript bookmarklet, built in the frontend | Fills the real public form in the resident's browser, never submits |
| State | In-memory claim object per session | No database |

**Environment (`.env`):** `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`, `CLAUDE_MODEL` (default `claude-sonnet-5-5`). With no keys, the API returns Denise's demo facts.

## Agent workflow

A fixed pipeline in code, not a free-roaming agent. Each step writes to one claim object, and every AI step has a rules-based fallback.

| # | Step | Type | Input → output |
|---|---|---|---|
| 1 | Intake | Claude + vision | Story and photos → facts, itemized food, next missing question |
| 2 | Gap loop | Claude | One question at a time until facts are complete or the resident skips |
| 3 | Rules engine | Python code, no AI | Facts → eligibility, deadlines, $ per program |
| 4 | Verifier | Tavily + Claude, parallel | One search per eligible program → newer waivers or changes, with URLs |
| 5 | Form filler + writer | Claude, one call | Facts + rules → SNAP and DWSD fields (filled or missing), card text, DTE letter |
| 6 | DWSD bookmarklet | Frontend JS | Reviewed DWSD fields → bookmarklet that fills the real form, stops before Submit |

**Claim object:** `facts` → `rules` → `live_checks` → `forms` → `status` (`draft`, `ready`, `submitted`).

## API

| Endpoint | Purpose |
|---|---|
| `GET /api/status` | Which keys are on, model, today's date |
| `POST /api/intake` | `{story, image?, lang}` → claim with facts + next question |
| `POST /api/answer` | `{claim_id, answer}` → updated facts + next question or done |
| `POST /api/plan` | `{claim_id}` → rules, live checks, cards, forms, DTE letter |
| `PATCH /api/claim/{id}` | Review edits to form fields, status updates |

## Files

| File | Status |
|---|---|
| `backend/rules.py` | Port from `rules.js` |
| `backend/models.py` | Pydantic: `Facts`, `ProgramResult`, `FormField`, `Claim` |
| `backend/pipeline.py` | Intake, verifier, form filler + writer |
| `backend/main.py` | FastAPI routes, in-memory claims |
| `frontend/src/dwsdBookmarklet.js` | Stretch: builds the DWSD autofill bookmarklet from the claim |
| `tasks/dwsd-fields.md` | Live DWSD form labels, recorded by hand before the bookmarklet is built |
| `frontend/` | React screens: Story, Questions, Uploads, Plan, Check, Finish |

## Build order

1. FastAPI backend: port rules, intake, verifier, form filler (10 min, Node draft exists)
2. Story screen, gap questions and photo uploads (10 min)
3. Plan cards with countdown, source link and "last checked" time (10 min)
4. "Check what we filled" screen, SNAP first (10 min)
5. Finish: SNAP call script, copy buttons, portal link, proof download, DTE letter (10 min)
6. DWSD form, then the DWSD bookmarklet once field labels are recorded (5 min each, stretch)
7. Demo run with Denise's story (5 min)

If time runs short, cut in this order: DWSD bookmarklet, DWSD form, Spanish.

## Guardrails

- The resident always logs in and submits the claim. The app never stores portal passwords and never presses Submit on a real portal
- The DWSD bookmarklet fills fields in the resident's own browser and never presses Submit. Demo runs use Denise's sample data, so don't press Submit on the real form during the demo
- The rules engine decides eligibility, dates and dollars. Claude never changes them
- Every card shows its official source and the time Tavily last checked it. A live update needs a real returned URL
- Never promise approval. Use "likely," "maybe" and "confirm with the agency"
- Plain language at about a 6th-grade reading level
- If Claude or Tavily fails, show the rules-based plan instead of an error

**Out of scope:** user accounts, saved history, live outage maps, SMS alerts, deployment.
