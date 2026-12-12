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


@pytest.mark.parametrize("path,extra", [("/api/answer", {"answer": None}), ("/api/plan", {})])
def test_stub_routes_return_the_claim_and_404_for_unknown_ids(client, path, extra):
    cid = client.post("/api/intake", json={"story": "x"}).json()["id"]
    ok = client.post(path, json={"claim_id": cid, **extra})
    assert ok.status_code == 200 and ok.json()["id"] == cid
    assert client.post(path, json={"claim_id": "nope", **extra}).status_code == 404


def test_patch_returns_the_claim_and_404_for_unknown_ids(client):
    cid = client.post("/api/intake", json={"story": "x"}).json()["id"]
    assert client.patch(f"/api/claim/{cid}", json={"status": "ready"}).json()["id"] == cid
    assert client.patch("/api/claim/nope", json={}).status_code == 404


def new_claim(client):
    return client.post("/api/intake", json={"story": "x"}).json()["id"]


def test_patch_facts_merges_partial_facts(client):
    cid = new_claim(client)
    r = client.patch(f"/api/claim/{cid}", json={"facts": {"address": "123 Main St", "gets_snap": False}})
    facts = r.json()["facts"]
    assert (facts["address"], facts["gets_snap"], facts["name"]) == ("123 Main St", False, "Denise")


@pytest.mark.parametrize("bad", [{"nope": 1}, {"outage_hours": "lots"}])
def test_patch_rejects_unknown_or_invalid_facts(client, bad):
    assert client.patch(f"/api/claim/{new_claim(client)}", json={"facts": bad}).status_code == 422


def snap_fields(response):
    return {f["key"]: f for f in response.json()["forms"]["snap"]}


def test_patch_field_edits_the_value_state_and_readiness(client):
    url = f"/api/claim/{new_claim(client)}"
    edit = lambda value: client.patch(url, json={"field": {"form": "snap", "key": "outage_proof", "value": value}})
    r = edit("Yes")
    assert (snap_fields(r)["outage_proof"]["value"], snap_fields(r)["outage_proof"]["state"]) == ("Yes", "filled")
    assert r.json()["readiness"] == 80  # 8 of 10 counted fields now have a value
    r = edit("")
    assert snap_fields(r)["outage_proof"]["state"] == "missing"
    assert r.json()["readiness"] == 70  # Denise lacks address, phone and outage proof


def test_patch_unknown_field_is_404(client):
    r = client.patch(f"/api/claim/{new_claim(client)}", json={"field": {"form": "snap", "key": "nope", "value": "x"}})
    assert r.status_code == 404


def test_patch_status_marks_the_claim_submitted(client):
    r = client.patch(f"/api/claim/{new_claim(client)}", json={"status": "submitted"})
    assert r.json()["status"] == "submitted"


def test_plan_recomputes_rules_from_the_current_facts(client):
    cid = new_claim(client)
    client.patch(f"/api/claim/{cid}", json={"facts": {"gets_snap": False}})
    rules = client.post("/api/plan", json={"claim_id": cid}).json()["rules"]
    assert rules[0]["program"] == "snap" and rules[0]["status"] == "no"


def test_plan_for_denise_matches_the_fixture(client, demo):
    plan = client.post("/api/plan", json={"claim_id": new_claim(client)}).json()
    assert {**plan, "id": demo["id"]} == demo


def test_status_falls_back_to_the_default_model_when_the_env_var_is_blank(client, monkeypatch):
    monkeypatch.setenv("CLAUDE_MODEL", "")  # what copying .env.example as-is gives
    assert client.get("/api/status").json()["model"] == "claude-sonnet-5-5"
