# Team split

Three tracks that run in parallel. `SPEC.md` is the source of truth. If a task here disagrees with it, fix the spec first.

| Person | Track | Owns | File |
|---|---|---|---|
| 1 | Backend core | `backend/models.py`, `backend/rules.py`, `backend/main.py` | [person-1-backend.md](person-1-backend.md) |
| 2 | AI + Tavily | `backend/pipeline.py`, `backend/agent.py`, `backend/mock/` | [person-2-ai-tavily.md](person-2-ai-tavily.md) |
| 3 | Frontend | `frontend/` | [person-3-frontend.md](person-3-frontend.md) |

Only edit the files you own. That keeps merge conflicts close to zero.

## The contract (freeze in the first 5 minutes, then nobody changes it alone)

Everyone builds against the JSON shape in [`demo_claim.json`](demo_claim.json). It is Denise's expected result, with today = 2026-12-12.

- **Person 1** turns it into Pydantic models and returns it from `/api/*` when no keys are set.
- **Person 2** writes functions that take and return those same models.
- **Person 3** loads it as mock data until the API is up.

Field names, enum values and endpoint shapes are fixed. To change one, tell the other two and update `demo_claim.json` in the same commit.

### Enums
- `program`: `snap`, `dte`, `dwsd`, `cdbg_dr`, `housing`
- `status` (program): `likely`, `maybe`, `no`
- `urgency`: `missed`, `urgent` (≤3 days), `soon` (≤10 days), `ok`, `none` (no deadline)
- `field.state`: `filled`, `missing`, `needs_review`
- `claim.status`: `draft`, `ready`, `submitted`

### Pipeline functions (Person 2 → Person 1 calls them)
```python
intake(story: str, image_b64: str | None) -> tuple[Facts, str | None]   # facts, next question
answer(facts: Facts, question: str, answer: str) -> tuple[Facts, str | None]
verify(results: list[ProgramResult]) -> list[LiveCheck]                  # Tavily
fill_forms(facts: Facts, results: list[ProgramResult]) -> tuple[dict[str, list[FormField]], dict[str, str], str]
                                                                         # forms, card text per program, DTE letter
run_dwsd_agent(claim: Claim) -> None                                     # stretch
```
Each function must return the Denise fallback (from `demo_claim.json`) and never raise when a key is missing or a call fails.

### Request bodies (frontend sends these)
- `POST /api/intake`: `{story, image, lang}`, with `image` as base64 without the `data:` prefix, or null
- `POST /api/answer`: `{claim_id, answer}`, where `answer: null` means skip
- `POST /api/plan`: `{claim_id}`
- `PATCH /api/claim/{id}`: any of `{field: {form, key, value}, facts: {...partial}, status}`. The frontend ignores the response.
- intake, answer and plan all return the full `Claim`.

## Merge order
1. Person 1 pushes models + stub routes that return `demo_claim.json` → Person 3 switches from mock to the API
2. Person 2 pushes pipeline → Person 1 wires it into routes
3. All three: Denise demo run end to end (spec build order step 7)

Work on short-lived branches (`p1-backend`, `p2-ai`, `p3-frontend`) and merge to `main` as soon as each piece runs.
