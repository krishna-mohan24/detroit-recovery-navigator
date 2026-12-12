# Person 3: Frontend

**Owns:** `frontend/` (React + Vite + Tailwind, `npm run dev` on port 5173)
**Goal:** the seven screens from SPEC.md § User flow, driven by one claim object.

## Tasks (in order)
1. **Scaffold** Vite + React + Tailwind. Start by importing `tasks/demo_claim.json` as mock data, so you don't wait on the backend. Keep one `claim` state at the top level and one `api.js` with a `USE_MOCK` switch.
2. **Story:** text box, a "Try Denise's story" button (fills in the spec's demo text), and an optional fridge photo (base64) → `POST /api/intake`.
3. **Gap questions:** show `next_question`, one at a time, with Skip → `POST /api/answer` until it's `null`.
4. **Uploads:** fridge, basement and outage-proof photos. Skippable. Shows "Your claim is {readiness}% ready".
5. **Plan** → `POST /api/plan`: one card per program showing status badge, `amount_text`, a deadline countdown colored by `urgency`, the proof checklist, card text, a source link, and "last checked" from `live_checks` (marked "not checked live" when there isn't one).
6. **Check what we filled:** one screen replacing Form + Review. SNAP first, then DWSD. Opens on `missing` / `needs_review` fields, edits inline with a state badge → `PATCH /api/claim/{id}`. Filled fields stay collapsed.
7. **Finish:** one action per program: the SNAP call script (built in the frontend from a fixed template, see SPEC § SNAP call script rules) with 844-464-3447, MI Bridges link with copy buttons as the second option, the DWSD bookmarklet below, and "nothing to do" for DTE. Proof download, the DTE letter and "Mark submitted" (`PATCH` status → `submitted`, which stops the countdown) stay.
   - **Stretch:** a "Fill the DWSD form for me" bookmarklet, built in `src/dwsdBookmarklet.js` from the reviewed DWSD fields and the labels in `tasks/dwsd-fields.md`. It fills inputs by label and never clicks Submit. If a label doesn't match or the page blocks it, the copy buttons stay as the fallback.

## Done when
- The whole Denise flow clicks through end to end against the real API (`USE_MOCK=false`)
- If the API is down, the screens still render from mock data instead of showing an error
- Plain language, readable on a phone width, and buttons reachable by keyboard

## Notes
- No tests. Check by clicking through Denise's story.
- Never ask for or store portal passwords. The app has no button that submits to a real portal. The bookmarklet only fills fields.
