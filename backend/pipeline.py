"""AI + Tavily pipeline: intake, gap loop, live verification, form filling.

Every public function here falls back to the Denise demo data in
tasks/demo_claim.json when ANTHROPIC_API_KEY / TAVILY_API_KEY are missing,
or when the underlying call raises. See tasks/person-2-ai-tavily.md.

Reference: ../reference/tavily-hackathon-starter/quickstart/claude.py
"""

from __future__ import annotations

import base64
import binascii
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

from anthropic import Anthropic
from tavily import TavilyClient

from backend import demo_data
from backend.models import Facts, FieldState, FormField, LiveCheck, Program, ProgramResult, ProgramStatus

CLAUDE_MODEL = os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5")

OFFICIAL_DOMAINS: dict[str, list[str]] = {
    "snap": ["michigan.gov"],
    "dte": ["dteenergy.com"],
    "dwsd": ["detroitmi.gov"],
    "cdbg_dr": ["detroitmi.gov"],
    "housing": ["detroitmi.gov"],
}

# Plain-language queries per program; program codes like "dwsd" alone match unrelated pages
PROGRAM_QUERIES: dict[str, str] = {
    "snap": "Michigan SNAP food replacement lost food power outage",
    "dte": "DTE Energy outage credit storm",
    "dwsd": "Detroit DWSD sewer backup basement flooding damage claim",
    "cdbg_dr": "Detroit private sewer repair program backwater valve",
    "housing": "Detroit emergency shelter housing after storm",
}
# Translated copies (e.g. detroitmi.gov/bn/...) repeat an English page in a language she may not read
_TRANSLATED_URL = re.compile(r"^https?://[^/]+/(?!en/)[a-z]{2}(?:-[a-z]{2})?/", re.IGNORECASE)

GAP_QUESTIONS: list[tuple[str, str]] = [
    ("address", "What is your home address?"),
    ("snap_case_number", "What is your SNAP case number, if you have one? You can skip this."),
    ("outage_window", "When did your power go out, and when did it come back?"),
    ("dwsd_sr_number", "Have you called DWSD at 313-267-8000 for a Service Request number yet?"),
]


def _has_key(name: str) -> bool:
    return bool(os.getenv(name))


def _anthropic_client() -> Anthropic:
    return Anthropic()


def _tool_call(
    *,
    system: str,
    content: list[dict] | str,
    tool_name: str,
    tool_schema: dict,
    model: str = CLAUDE_MODEL,
) -> dict:
    """One forced-tool-call turn. Returns the tool's input dict."""
    client = _anthropic_client()
    response = client.messages.create(
        model=model,
        max_tokens=4096,
        system=f"{system}\n\nAlways answer by calling the {tool_name} tool exactly once.",
        messages=[{"role": "user", "content": content}],
        tools=[{"name": tool_name, "description": tool_name, "input_schema": tool_schema}],
        # Sonnet 5.5 rejects forced tool_choice ("tool"/"any") with a 400; auto + the instruction above, checked below
        tool_choice={"type": "auto", "disable_parallel_tool_use": True},
    )
    for block in response.content:
        if block.type == "tool_use" and block.name == tool_name:
            return block.input
    raise RuntimeError(f"Claude did not call {tool_name}")


def _decode_image(image_b64: str) -> tuple[str, str]:
    """Returns (media_type, raw_base64). Accepts a data URL or raw base64 (assumed jpeg)."""
    match = re.match(r"^data:(image/\w+);base64,(.+)$", image_b64, re.DOTALL)
    if match:
        return match.group(1), match.group(2)
    return "image/jpeg", image_b64


def next_question_for(facts: Facts, after: str | None = None) -> str | None:
    """Returns the next missing gap question, in the fixed priority order, or None.

    `after` is the question just answered or skipped: only later questions are asked,
    so a skip (or an answer we couldn't parse) never repeats the same question.
    """
    missing = {
        "address": not facts.address,
        "snap_case_number": bool(facts.gets_snap and not facts.snap_case_number),
        "outage_window": not facts.outage_start or not facts.power_restored,
        "dwsd_sr_number": bool(facts.basement_flooding and not facts.dwsd_sr_number),
    }
    texts = [q for _, q in GAP_QUESTIONS]
    start = texts.index(after) + 1 if after in texts else 0
    return next((q for key, q in GAP_QUESTIONS[start:] if missing[key]), None)


def intake(story: str, image_b64: str | None = None) -> tuple[Facts, str | None]:
    """One Claude call (+vision) extracts Facts from the story and an optional fridge photo."""
    if not _has_key("ANTHROPIC_API_KEY"):
        facts = demo_data.get_demo_facts()
        return facts, next_question_for(facts)

    content: list[dict] = [{"type": "text", "text": story}]
    if image_b64:
        try:
            media_type, raw = _decode_image(image_b64)
            base64.b64decode(raw, validate=True)
        except (binascii.Error, ValueError):
            pass
        else:
            content.append(
                {
                    "type": "image",
                    "source": {"type": "base64", "media_type": media_type, "data": raw},
                }
            )
            content.append(
                {
                    "type": "text",
                    "text": "This photo is the resident's fridge/freezer. Itemize the spoiled food into food_items with an estimated_usd each.",
                }
            )

    system = (
        f"Today is {datetime.now(timezone.utc).date().isoformat()}. "
        "Extract structured facts about a Detroit storm-recovery resident from their story. "
        "Only fill fields you have real evidence for; leave the rest null. "
        "Compute outage_hours from outage_start/power_restored if both are given. "
        "Turn relative times ('5 days ago', 'after about 4 days', 'the same night') into ISO datetimes "
        "using today's date; if no time of day is given, use 20:00. "
        "storm_scale: 'major' when they describe a big or major storm that hit many people, "
        "'local' when only their street or home lost power, otherwise null."
    )
    try:
        tool_input = _tool_call(
            system=system,
            content=content,
            tool_name="extract_facts",
            tool_schema=Facts.model_json_schema(),
        )
        facts = Facts.model_validate(tool_input)
    except Exception:
        facts = demo_data.get_demo_facts()
    return facts, next_question_for(facts)


def answer(facts: Facts, question: str, answer_text: str | None) -> tuple[Facts, str | None]:
    """Merges one gap-question answer into facts. A blank or None answer counts as skipped."""
    updated = facts.model_copy(deep=True)
    stripped = (answer_text or "").strip()

    if stripped:
        if question == GAP_QUESTIONS[0][1]:
            updated.address = stripped
        elif question == GAP_QUESTIONS[1][1]:
            updated.snap_case_number = stripped
        elif question == GAP_QUESTIONS[2][1] and _has_key("ANTHROPIC_API_KEY"):
            try:
                tool_input = _tool_call(
                    system=(
                        f"Today is {datetime.now(timezone.utc).date().isoformat()}. "
                        "Parse the outage start and power-restored timestamps from the resident's answer."
                    ),
                    content=stripped,
                    tool_name="extract_outage_window",
                    tool_schema={
                        "type": "object",
                        "properties": {
                            "outage_start": {"type": ["string", "null"], "format": "date-time"},
                            "power_restored": {"type": ["string", "null"], "format": "date-time"},
                        },
                    },
                )
                if tool_input.get("outage_start"):
                    updated.outage_start = tool_input["outage_start"]
                if tool_input.get("power_restored"):
                    updated.power_restored = tool_input["power_restored"]
                if updated.outage_start and updated.power_restored:
                    delta = updated.power_restored - updated.outage_start
                    updated.outage_hours = round(delta.total_seconds() / 3600, 1)
            except Exception:
                pass
        elif question == GAP_QUESTIONS[3][1]:
            updated.dwsd_sr_number = stripped

    return updated, next_question_for(updated, after=question)


def _search_one(program: str, result: ProgramResult) -> tuple[str, list[dict]]:
    client = TavilyClient()
    response = client.search(
        query=PROGRAM_QUERIES.get(program, f"Detroit {result.source_name} storm help"),
        search_depth="basic",
        max_results=3,
        include_domains=OFFICIAL_DOMAINS.get(program, []),
        timeout=15,
    )
    return program, [i for i in response.get("results", []) if i.get("url") and not _TRANSLATED_URL.match(i["url"])]


def verify(results: list[ProgramResult]) -> list[LiveCheck]:
    """One Tavily search per eligible program, run in parallel. No URL -> no LiveCheck."""
    if not _has_key("TAVILY_API_KEY"):
        return demo_data.get_demo_live_checks()

    eligible = [r for r in results if r.status in (ProgramStatus.likely, ProgramStatus.maybe)]
    if not eligible:
        return []

    found: dict[str, list[dict]] = {}
    try:
        with ThreadPoolExecutor(max_workers=len(eligible)) as pool:
            futures = {pool.submit(_search_one, r.program.value, r): r.program.value for r in eligible}
            for future in as_completed(futures):
                try:
                    program, item = future.result()
                except Exception:
                    continue
                if item:
                    found[program] = item  # up to 3 candidates; Claude picks the relevant one
    except Exception:
        return []

    if not found:
        return []

    checked_at = datetime.now(timezone.utc)

    picks: dict[str, tuple[int | None, str]] | None = None  # None = Claude unavailable
    if _has_key("ANTHROPIC_API_KEY"):
        try:
            items_text = "\n\n".join(
                f"Program: {program}\n"
                + "\n".join(
                    f"[{i}] {item.get('title', '')} ({item['url']})\n{item.get('content', '')[:400]}"
                    for i, item in enumerate(items)
                )
                for program, items in found.items()
            )
            tool_input = _tool_call(
                system=(
                    f"Today is {checked_at.date().isoformat()}. A Detroit resident is applying for help after a storm "
                    "in the last two weeks. For each program, pick the ONE search result that is about that "
                    "program's current rules, deadlines, waivers or extensions, and write one plain-language "
                    "sentence (6th-grade level) about what it says. A waiver or deadline extension dated before "
                    "this month was for an earlier event: say so, and never present it as applying now. "
                    "If no result is about the program, set result to null. Never promise approval. "
                    "Keep each sentence under 25 words. Don't tell her what amount she will get: the app "
                    "calculates that from the official rules."
                ),
                content=items_text,
                tool_name="summarize_checks",
                tool_schema={
                    "type": "object",
                    "properties": {
                        "summaries": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "program": {"type": "string"},
                                    "result": {"type": ["integer", "null"], "description": "Index of the relevant result, or null"},
                                    "summary": {"type": "string"},
                                },
                                "required": ["program", "result", "summary"],
                            },
                        }
                    },
                    "required": ["summaries"],
                },
            )
            summaries = tool_input.get("summaries", [])
            if isinstance(summaries, str):  # without a strict schema nested JSON can arrive as a string
                summaries = json.loads(summaries)
            picks = {s["program"]: (s.get("result"), s.get("summary") or "") for s in summaries}
        except Exception:
            picks = None

    checks: list[LiveCheck] = []
    for program, items in found.items():
        if picks is None:  # no Claude: first official English result, its title as the summary
            idx, summary = 0, items[0].get("title") or "No summary available."
        else:
            idx, summary = picks.get(program, (None, ""))
        if not isinstance(idx, int) or not 0 <= idx < len(items) or not summary:
            continue  # nothing relevant found: no live check rather than a misleading one
        checks.append(LiveCheck(program=Program(program), summary=summary, url=items[idx]["url"], checked_at=checked_at))
    return checks


def fill_forms(
    facts: Facts, results: list[ProgramResult]
) -> tuple[dict[str, list[FormField]], dict[str, str], str]:
    """One Claude call: SNAP + DWSD form fields, per-program card text, DTE letter.

    Claude never changes eligibility, dates, or dollar amounts from `results` -
    it only writes field states/labels and plain-language text around them.
    """
    if not _has_key("ANTHROPIC_API_KEY"):
        return demo_data.get_demo_forms(), demo_data.get_demo_cards(), demo_data.get_demo_dte_letter()

    schema = {
        "type": "object",
        "properties": {
            "forms": {
                "type": "object",
                "properties": {
                    "snap": {"type": "array", "items": FormField.model_json_schema()},
                    "dwsd": {"type": "array", "items": FormField.model_json_schema()},
                },
                "required": ["snap", "dwsd"],
            },
            "cards": {
                "type": "object",
                "description": "One plain-language sentence per program key (snap, dte, dwsd, cdbg_dr, housing).",
            },
            "dte_letter": {"type": "string"},
        },
        "required": ["forms", "cards", "dte_letter"],
    }
    system = (
        "You write plain-language (6th-grade reading level) summaries and pre-fill forms for a "
        "Detroit disaster-aid app. Never promise approval - use 'likely', 'maybe', or 'confirm with the agency'. "
        "Never change the eligibility, deadline, or dollar amounts given to you; only describe them."
    )
    skeleton = demo_data.get_demo_forms()
    fields_spec = {k: [{"key": f.key, "label": f.label} for f in v] for k, v in skeleton.items()}
    content = (
        f"Facts: {facts.model_dump_json()}\n\n"
        f"Program results: {[r.model_dump_json() for r in results]}\n\n"
        f"Use exactly these form fields, same keys and order: {json.dumps(fields_spec)}"
    )
    try:
        tool_input = _tool_call(
            system=system, content=content, tool_name="fill_forms", tool_schema=schema
        )
        # Without a strict schema the model may return nested objects as JSON strings
        as_obj = lambda v: json.loads(v) if isinstance(v, str) else (v or {})
        raw = as_obj(tool_input["forms"])
        forms = {}
        for name, base in skeleton.items():
            got = {f.get("key"): f for f in as_obj(raw.get(name, [])) or []}
            forms[name] = []
            for b in base:  # keep the contract's keys: the frontend edits, scores and autofills by key
                g = got.get(b.key) or {}
                value = None if g.get("value") in (None, "") else str(g["value"])
                state = g.get("state") if value else FieldState.missing
                forms[name].append(FormField(key=b.key, label=b.label, value=value, state=state or FieldState.needs_review))
        cards = dict(as_obj(tool_input["cards"]))
        dte_letter = tool_input["dte_letter"]
    except Exception:
        return demo_data.get_demo_forms(), demo_data.get_demo_cards(), demo_data.get_demo_dte_letter()

    return forms, cards, dte_letter
