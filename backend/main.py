from datetime import date
import os
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from models import Claim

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
        "model": os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5"),
        "today": today.isoformat(),
    }


class IntakeBody(BaseModel):
    story: str
    image: str | None = None  # base64, no data: prefix
    lang: str = "en"


@app.post("/api/intake", response_model=Claim)
def intake(body: IntakeBody):
    # shortcut: returns Denise's demo claim until pipeline.py lands, then wire intake() in
    claim = DEMO.model_copy(deep=True, update={"id": uuid4().hex[:8]})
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
    # shortcut: no gap loop until pipeline.py lands, then wire answer() in
    claim = get_claim(body.claim_id)
    claim.next_question = None
    return claim


@app.post("/api/agent/dwsd", response_model=Claim)
def agent_dwsd(body: ClaimRef):
    # shortcut: stretch goal, returns the claim unchanged until agent.py lands
    return get_claim(body.claim_id)


@app.post("/api/plan", response_model=Claim)
def plan(body: ClaimRef):
    # shortcut: stub, returns the stored claim until the rules engine is wired in
    return get_claim(body.claim_id)


class PatchBody(BaseModel):
    status: str | None = None


@app.patch("/api/claim/{claim_id}", response_model=Claim)
def patch_claim(claim_id: str, body: PatchBody):
    # shortcut: stub, edits are applied in the next slice
    return get_claim(claim_id)
