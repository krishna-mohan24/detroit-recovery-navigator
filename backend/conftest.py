import json
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import main

DENISE_TODAY = date(2026, 12, 12)


@pytest.fixture
def demo():
    return json.loads((Path(__file__).parent.parent / "tasks" / "demo_claim.json").read_text())


@pytest.fixture
def client():
    main.app.dependency_overrides[main.today] = lambda: DENISE_TODAY
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def no_api_keys(monkeypatch):
    # main.py loads .env; tests must use the demo fallbacks, never paid live calls
    for key in ("ANTHROPIC_API_KEY", "TAVILY_API_KEY"):
        monkeypatch.delenv(key, raising=False)
