"""Smoke test: runs Denise's story through the pipeline end to end.

Works with or without ANTHROPIC_API_KEY / TAVILY_API_KEY - without them,
every step falls back to tasks/demo_claim.json.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv())

from backend.pipeline import answer, fill_forms, intake, next_question_for, verify  # noqa: E402

DENISE_STORY = (
    "My name is Denise. I rent in Jefferson Chalmers. The power went out 5 days ago in the "
    "big storm and came back after about 4 days. All my food spoiled. I get SNAP. Sewage came "
    "up in my basement the same night."
)


def main() -> None:
    facts, question = intake(DENISE_STORY)
    print("=== Facts after intake ===")
    print(facts.model_dump_json(indent=2))
    print(f"Next question: {question}")

    while question:
        facts, question = answer(facts, question, "")  # skip every gap question for this smoke test
        print(f"Next question: {question}")

    # Build the eligible-program results Person 1's rules engine would normally produce,
    # using the same shape, so we can exercise verify()/fill_forms() independently.
    from backend import demo_data

    results = demo_data.get_demo_rules()

    checks = verify(results)
    print("\n=== Live checks ===")
    for c in checks:
        print(c.model_dump_json())

    forms, cards, dte_letter = fill_forms(facts, results)
    print("\n=== Cards ===")
    print(json.dumps(cards, indent=2))
    print("\n=== SNAP form ===")
    for f in forms.get("snap", []):
        print(f.model_dump_json())
    print("\n=== DTE letter ===")
    print(dte_letter)


if __name__ == "__main__":
    main()
