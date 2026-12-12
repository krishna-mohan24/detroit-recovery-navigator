# Person 1: Backend core

**Owns:** `backend/models.py`, `backend/rules.py`, `backend/main.py`, `requirements.txt` (repo root), `.env.example`
**Goal:** the API runs, the rules are correct, and the Denise story gives the expected result with no keys set.

## Tasks (in order)
1. **Models (first 5 min, then push).** Pydantic `Facts`, `FoodItem`, `ProgramResult`, `LiveCheck`, `FormField`, `Claim`, built from `tasks/demo_claim.json`. Push right away: Person 2 imports these.
2. **Stub routes.** Every endpoint in SPEC.md § API returns `demo_claim.json`. CORS open to `http://localhost:5173`. Claims kept in memory in a `dict[str, Claim]`. Push, then tell Person 3.
3. **`rules.py`** (no AI): `evaluate(facts, today) -> list[ProgramResult]` for all 5 programs, using the SPEC.md § Program rules table.
   - SNAP: deadline = outage start + 10 days. Amount = food total.
   - DTE: thresholds 16 / 48 / 96 h by `storm_scale`, or 6+ outages in 12 months. $42/day for outages from Oct 1, 2025 to Sep 30, 2026, $44/day after that. +1 credit for each extra 24 h past the threshold.
   - DWSD: deadline = discovery + 45 days.
   - CDBG-DR: `maybe` only when homeowner + flooding. `no` for renters.
   - Housing: `likely` only when `displaced`.
   - Urgency is computed from `days_left`.
4. **Readiness score:** % of required SNAP form fields that are not `missing`, plus uploaded proof.
5. **Wire up the pipeline** once Person 2 pushes it: intake → answer loop → `evaluate` → `verify` + `fill_forms` → claim. `PATCH /api/claim/{id}` edits field values and `status`.
6. `GET /api/status` returns whether each key is set, the model, and today's date.

## Done when
- `uvicorn backend.main:app --reload` runs from the repo root, and `/docs` shows all 5 endpoints
- The Denise story with no keys returns the `rules` from `demo_claim.json` (SNAP 5 days `soon`, DTE $44, DWSD 40 days, CDBG-DR `no`, housing `no`)
- One test: `evaluate(denise_facts, date(2026,12,12))` matches the expected rules. That's the only test.

## Notes
- The spec says to port a Node draft (`rules.js`). It isn't in the repo. If nobody has it, write the rules from the table.
- The spec labels SNAP as `urgent` at 5 days, but the urgency rule says `urgent` means 3 days or less, which makes 5 days `soon`. This fixture uses `soon`. Agree on one before freezing the contract.
