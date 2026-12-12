"""Basic success-path tests for backend/pipeline.py.

Mocks Anthropic + Tavily entirely - no network calls, no fallback/error
cases. Just: given a good response, does the pipeline parse it correctly.
"""

from __future__ import annotations

import sys
from dataclasses import dataclass, field
from pathlib import Path
from unittest.mock import patch

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import pipeline
from backend.models import Facts, FieldState, Program, ProgramResult, ProgramStatus, Urgency


@dataclass
class FakeToolUseBlock:
    input: dict
    name: str
    type: str = "tool_use"


@dataclass
class FakeResponse:
    content: list = field(default_factory=list)


class FakeMessages:
    def __init__(self, tool_input: dict, tool_name: str):
        self._tool_input = tool_input
        self._tool_name = tool_name

    def create(self, **kwargs):
        return FakeResponse(content=[FakeToolUseBlock(input=self._tool_input, name=self._tool_name)])


class FakeAnthropic:
    def __init__(self, tool_input: dict, tool_name: str):
        self.messages = FakeMessages(tool_input, tool_name)


@pytest.fixture(autouse=True)
def anthropic_key(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")


def test_intake_happy_path():
    tool_input = {
        "name": "Denise",
        "neighborhood": "Jefferson Chalmers",
        "gets_snap": True,
        "basement_flooding": True,
        "housing": "renter",
        "food_items": [{"item": "Milk", "quantity": "2 gallons", "estimated_usd": 10}],
    }
    with patch.object(pipeline, "_anthropic_client", return_value=FakeAnthropic(tool_input, "extract_facts")):
        facts, question = pipeline.intake("My name is Denise...")

    assert facts.name == "Denise"
    assert facts.gets_snap is True
    assert facts.food_items[0].item == "Milk"
    # address is still missing, so the gap loop should ask for it next
    assert question == pipeline.GAP_QUESTIONS[0][1]


def test_answer_happy_path_fills_address():
    from backend.models import Facts

    starting_facts = Facts(name="Denise", gets_snap=True)
    question = pipeline.next_question_for(starting_facts)
    assert question == pipeline.GAP_QUESTIONS[0][1]

    updated, next_q = pipeline.answer(starting_facts, question, "123 Jefferson Ave, Detroit, MI")

    assert updated.address == "123 Jefferson Ave, Detroit, MI"
    assert next_q == pipeline.GAP_QUESTIONS[1][1]  # now asks for SNAP case number


def test_verify_happy_path():
    result = ProgramResult(
        program=Program.snap,
        status=ProgramStatus.likely,
        urgency=Urgency.soon,
        amount_text="About $180",
        contact="844-464-3447",
        source_name="MDHHS",
        source_url="https://www.michigan.gov/mdhhs",
        reason="Gets SNAP and food spoiled.",
    )

    fake_search_result = {
        "results": [
            {"url": "https://www.michigan.gov/mdhhs/snap-update", "title": "SNAP update", "content": "No change."}
        ]
    }
    fake_summary_input = {"summaries": [{"program": "snap", "result": 0, "summary": "No extension announced yet."}]}

    with patch.object(pipeline.os, "getenv", side_effect=lambda k, d=None: "test-key"), patch(
        "backend.pipeline.TavilyClient"
    ) as fake_tavily_cls, patch.object(
        pipeline, "_anthropic_client", return_value=FakeAnthropic(fake_summary_input, "summarize_checks")
    ):
        fake_tavily_cls.return_value.search.return_value = fake_search_result
        checks = pipeline.verify([result])

    assert len(checks) == 1
    assert checks[0].program == Program.snap
    assert checks[0].url == "https://www.michigan.gov/mdhhs/snap-update"
    assert checks[0].summary == "No extension announced yet."


def test_fill_forms_happy_path():
    result = ProgramResult(
        program=Program.snap,
        status=ProgramStatus.likely,
        urgency=Urgency.soon,
        amount_text="About $180",
        contact="844-464-3447",
        source_name="MDHHS",
        source_url="https://www.michigan.gov/mdhhs",
        reason="Gets SNAP and food spoiled.",
    )
    from backend.models import Facts

    facts = Facts(name="Denise", gets_snap=True)

    tool_input = {
        "forms": {
            "snap": [{"key": "full_name", "label": "Full name", "value": "Denise", "state": "filled"}],
            "dwsd": [],
        },
        "cards": {"snap": "You likely qualify for food replacement."},
        "dte_letter": "Dear DTE Energy...",
    }

    with patch.object(pipeline, "_anthropic_client", return_value=FakeAnthropic(tool_input, "fill_forms")):
        forms, cards, dte_letter = pipeline.fill_forms(facts, [result])

    assert forms["snap"][0].key == "full_name"
    assert forms["snap"][0].state == FieldState.filled
    assert cards["snap"] == "You likely qualify for food replacement."
    assert dte_letter == "Dear DTE Energy..."


def test_skipping_every_question_ends_the_loop():
    facts = Facts()  # nothing known: every gap question is missing
    question = pipeline.next_question_for(facts)
    asked = []
    while question and len(asked) < 10:
        asked.append(question)
        facts, question = pipeline.answer(facts, question, None)
    assert question is None
    assert len(asked) == len(set(asked))  # no question repeats


def test_verify_skips_translated_pages_and_irrelevant_results():
    def result(program):
        return ProgramResult(program=program, status=ProgramStatus.likely, urgency=Urgency.ok, amount_text="",
                             contact="", source_name="City", source_url="https://detroitmi.gov", reason="")

    searches = {
        "Detroit DWSD sewer backup basement flooding damage claim": {"results": [
            {"url": "https://detroitmi.gov/bn/departments/dwsd", "title": "translated copy", "content": ""},
            {"url": "https://detroitmi.gov/departments/dwsd/claims", "title": "DWSD claims", "content": "45 days"},
        ]},
        "DTE Energy outage credit storm": {"results": [
            {"url": "https://www.dteenergy.com/help", "title": "General Assistance", "content": "income programs"},
        ]},
    }
    picks = {"summaries": [
        {"program": "dwsd", "result": 0, "summary": "You have 45 days to file."},  # index into the filtered list
        {"program": "dte", "result": None, "summary": "Nothing about outage credits."},
    ]}
    with patch.object(pipeline.os, "getenv", side_effect=lambda k, d=None: "test-key"), patch(
        "backend.pipeline.TavilyClient"
    ) as fake_tavily_cls, patch.object(
        pipeline, "_anthropic_client", return_value=FakeAnthropic(picks, "summarize_checks")
    ):
        fake_tavily_cls.return_value.search.side_effect = lambda query, **_: searches[query]
        checks = pipeline.verify([result(Program.dwsd), result(Program.dte)])

    assert [(c.program, c.url) for c in checks] == [(Program.dwsd, "https://detroitmi.gov/departments/dwsd/claims")]
