# Person 2: AI + Tavily pipeline

**Owns:** `backend/pipeline.py`, `backend/agent.py`, `backend/mock/dwsd_form.html`
**Goal:** Claude pulls facts out of the story and photos, Tavily checks every eligible program live, and Claude fills the forms. Every step falls back to the Denise data if it fails.

**Reference:** `../reference/tavily-hackathon-starter/quickstart/claude.py` (tool loop) and `.agents/skills/tavily-sdk/SKILL.md` (SDK). Read them before writing calls.

## Tasks (in order)
1. **Intake** `intake(story, image_b64)`: one Claude call (`CLAUDE_MODEL`, default `claude-sonnet-5-5`) with a forced tool call whose schema is `Facts.model_json_schema()`, plus vision for the fridge photo → itemized `food_items`. Returns the facts and the next missing question (address, SNAP case number, outage dates, DWSD SR number), one at a time.
2. **Gap loop** `answer(facts, question, answer)`: merges one answer into the facts and returns the next question, or `None` when done or skipped.
3. **Verifier (Tavily, core feature)** `verify(results)`: one `TavilyClient.search` per program with status `likely` or `maybe`, run in parallel. `include_domains` limited to official sites (michigan.gov, dteenergy.com, detroitmi.gov), `max_results=3`, 15 s timeout. Claude turns the results into a one-line summary. Every `LiveCheck` must carry a real returned URL and a `checked_at` time. No URL → no live check.
4. **Form filler + writer** `fill_forms(facts, results)`: one Claude call that returns the SNAP and DWSD `FormField` lists (`filled` / `missing` / `needs_review`), plain-language card text per program (6th-grade level, never promises approval) and the DTE outage-letter request. Claude never changes eligibility, dates or dollar amounts.
5. **Stretch (agent mode):** `mock/dwsd_form.html` (a local copy of the DWSD form fields) and `agent.py`, where Playwright fills it from the claim, visibly, and stops at "Ready for you to submit." Never touch the real portal.

## Done when
- With keys: the Denise story produces facts that match `tasks/demo_claim.json`, and the live checks show real official URLs
- Without keys, or with a forced error: every function returns the Denise fallback and nothing raises
- Function signatures match `tasks/README.md` exactly (Person 1 calls them)

## Notes
- Import the models from `backend/models.py` (Person 1 pushes it first). Don't redefine them.
- No tests unless parsing breaks. Check by running the Denise story.
