"""Loads tasks/demo_claim.json as the Denise fallback, typed via backend.models.

Every pipeline.py function falls back to this data when a key is missing
or a call fails, per tasks/person-2-ai-tavily.md's "Done when" criteria.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from backend.models import Claim, Facts, FormField, LiveCheck, ProgramResult

DEMO_CLAIM_PATH = Path(__file__).resolve().parent.parent / "tasks" / "demo_claim.json"


@lru_cache
def _raw() -> dict:
    return json.loads(DEMO_CLAIM_PATH.read_text())


@lru_cache
def get_demo_claim() -> Claim:
    return Claim.model_validate(_raw())


def get_demo_facts() -> Facts:
    return get_demo_claim().facts.model_copy(deep=True)


def get_demo_rules() -> list[ProgramResult]:
    return [r.model_copy(deep=True) for r in get_demo_claim().rules]


def get_demo_live_checks() -> list[LiveCheck]:
    return [c.model_copy(deep=True) for c in get_demo_claim().live_checks]


def get_demo_forms() -> dict[str, list[FormField]]:
    claim = get_demo_claim()
    return {k: [f.model_copy(deep=True) for f in v] for k, v in claim.forms.items()}


def get_demo_cards() -> dict[str, str]:
    return dict(get_demo_claim().cards)


def get_demo_dte_letter() -> str:
    return get_demo_claim().dte_letter or ""
