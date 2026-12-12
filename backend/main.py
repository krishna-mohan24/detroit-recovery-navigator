from datetime import date
import os
from typing import Any
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ValidationError

from backend import pipeline
from backend.models import Claim, ClaimStatus, Facts, FieldState, FormField
from backend.rules import evaluate, readiness

load_dotenv()

DEMO = Claim.model_validate_json((Path(__file__).parent.parent / "tasks" / "demo_claim.json").read_text())
CLAIMS: dict[str, Claim] = {}

app = FastAPI(title="Detroit Recovery Navigator")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def today() -> date:
    return date.today()


@app.get("/api/status")
def status(today: date = Depends(today)):
    return {
        "anthropic_key": bool(os.getenv("ANTHROPIC_API_KEY")),
        "tavily_key": bool(os.getenv("TAVILY_API_KEY")),
        "model": os.getenv("CLAUDE_MODEL") or "claude-sonnet-5-5",
        "today": today.isoformat(),
    }


class IntakeBody(BaseModel):
    story: str
    image: str | None = None  # base64, no data: prefix
    lang: str = "en"


@app.post("/api/intake", response_model=Claim)
def intake(body: IntakeBody):
    facts, question = pipeline.intake(body.story, body.image)  # falls back to Denise's facts without a key
    # Forms start empty (contract keys only) so edits before the plan, like outage proof, have a field to land on
    blank = {name: [FormField(key=f.key, label=f.label, state=FieldState.missing) for f in fields] for name, fields in DEMO.forms.items()}
    claim = Claim(id=uuid4().hex[:8], status=ClaimStatus.draft, facts=facts, next_question=question, forms=blank)
    claim.readiness = readiness(claim.forms["snap"])
    CLAIMS[claim.id] = claim
    return claim


def get_claim(claim_id: str) -> Claim:
    if claim_id not in CLAIMS:
        raise HTTPException(404, "Unknown claim id")
    return CLAIMS[claim_id]


class ClaimRef(BaseModel):
    claim_id: str


class AnswerBody(ClaimRef):
    answer: str | None = None  # null = skip


@app.post("/api/answer", response_model=Claim)
def answer(body: AnswerBody):
    claim = get_claim(body.claim_id)
    if claim.next_question:
        claim.facts, claim.next_question = pipeline.answer(claim.facts, claim.next_question, body.answer)
    return claim


@app.post("/api/plan", response_model=Claim)
def plan(body: ClaimRef, today: date = Depends(today)):
    claim = get_claim(body.claim_id)
    claim.rules = evaluate(claim.facts, today)  # rules decide eligibility, dates and dollars; Claude only writes text
    claim.live_checks = pipeline.verify(claim.rules)
    forms, claim.cards, claim.dte_letter = pipeline.fill_forms(claim.facts, claim.rules)
    # Keep what she already entered (Proof screen, earlier edits) over freshly generated values
    mine = {(name, f.key): f for name, fields in claim.forms.items() for f in fields if f.state == FieldState.filled}
    claim.forms = {name: [mine.get((name, f.key), f) for f in fields] for name, fields in forms.items()}
    claim.readiness = readiness(claim.forms.get("snap", []))
    return claim


class FieldEdit(BaseModel):
    form: str
    key: str
    value: str | None = None


class PatchBody(BaseModel):
    field: FieldEdit | None = None
    facts: dict[str, Any] | None = None
    status: ClaimStatus | None = None


@app.patch("/api/claim/{claim_id}", response_model=Claim)
def patch_claim(claim_id: str, body: PatchBody):
    claim = get_claim(claim_id)
    if body.facts:
        if unknown := body.facts.keys() - Facts.model_fields.keys():
            raise HTTPException(422, f"Unknown facts: {sorted(unknown)}")
        try:
            claim.facts = Facts.model_validate({**claim.facts.model_dump(), **body.facts})
        except ValidationError as e:
            raise HTTPException(422, str(e))
    if body.field:
        field = next((f for f in claim.forms.get(body.field.form, []) if f.key == body.field.key), None)
        if field is None:
            raise HTTPException(404, "Unknown form field")
        field.value = body.field.value or None
        field.state = FieldState.filled if field.value else FieldState.missing
    if body.status:
        claim.status = body.status
    claim.readiness = readiness(claim.forms.get("snap", []))
    return claim
