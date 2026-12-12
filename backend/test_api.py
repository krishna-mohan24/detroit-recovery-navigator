import pytest


def test_intake_returns_denise_claim_under_a_fresh_id(client, demo):
    r = client.post("/api/intake", json={"story": "Denise story", "image": None, "lang": "en"})
    assert r.status_code == 200
    body = r.json()
    assert body["id"] != demo["id"]
    assert {**body, "id": demo["id"]} == demo


def test_status_reports_keys_model_and_today(client, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("TAVILY_API_KEY", "tvly-test")
    monkeypatch.delenv("CLAUDE_MODEL", raising=False)
    assert client.get("/api/status").json() == {
        "anthropic_key": False,
        "tavily_key": True,
        "model": "claude-sonnet-5-5",
        "today": "2026-12-12",
    }


@pytest.mark.parametrize("path,extra", [("/api/answer", {"answer": None}), ("/api/agent/dwsd", {}), ("/api/plan", {})])
def test_stub_routes_return_the_claim_and_404_for_unknown_ids(client, path, extra):
    cid = client.post("/api/intake", json={"story": "x"}).json()["id"]
    ok = client.post(path, json={"claim_id": cid, **extra})
    assert ok.status_code == 200 and ok.json()["id"] == cid
    assert client.post(path, json={"claim_id": "nope", **extra}).status_code == 404


def test_patch_returns_the_claim_and_404_for_unknown_ids(client):
    cid = client.post("/api/intake", json={"story": "x"}).json()["id"]
    assert client.patch(f"/api/claim/{cid}", json={"status": "ready"}).json()["id"] == cid
    assert client.patch("/api/claim/nope", json={}).status_code == 404
