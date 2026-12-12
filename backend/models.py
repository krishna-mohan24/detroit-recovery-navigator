"""Pydantic models for the Detroit Recovery Navigator claim pipeline.

STATUS: placeholder written by Person 2 (AI + Tavily track) to unblock
pipeline.py ahead of Person 1's backend/models.py. Field names, enum
values, and shapes follow the frozen contract in tasks/README.md and
tasks/demo_claim.json. Replace/merge with Person 1's version rather than
keeping both.
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class Program(str, Enum):
    snap = "snap"
    dte = "dte"
    dwsd = "dwsd"
    cdbg_dr = "cdbg_dr"
    housing = "housing"


class ProgramStatus(str, Enum):
    likely = "likely"
    maybe = "maybe"
    no = "no"


class Urgency(str, Enum):
    missed = "missed"
    urgent = "urgent"
    soon = "soon"
    ok = "ok"
    none = "none"


class FieldState(str, Enum):
    filled = "filled"
    missing = "missing"
    needs_review = "needs_review"


class ClaimStatus(str, Enum):
    draft = "draft"
    ready = "ready"
    submitted = "submitted"


class FoodItem(BaseModel):
    item: str
    quantity: str
    estimated_usd: float


class Facts(BaseModel):
    name: str | None = None
    address: str | None = None
    phone: str | None = None
    neighborhood: str | None = None
    snap_case_number: str | None = None
    outage_start: datetime | None = None
    power_restored: datetime | None = None
    outage_hours: float | None = None
    storm_scale: str | None = None
    outages_last_12_months: int | None = None
    gets_snap: bool | None = None
    food_items: list[FoodItem] = Field(default_factory=list)
    food_total_usd: float | None = None
    basement_flooding: bool | None = None
    flood_discovered: datetime | None = None
    dwsd_sr_number: str | None = None
    housing: str | None = None  # "renter" | "owner"
    displaced: bool | None = None
    household_names: list[str] = Field(default_factory=list)
    income_below_80_ami: bool | None = None


class ProgramResult(BaseModel):
    program: Program
    status: ProgramStatus
    deadline: str | None = None
    days_left: int | None = None
    urgency: Urgency
    amount_text: str
    amount_usd: float | None = None
    proof: list[str] = Field(default_factory=list)
    contact: str
    source_name: str
    source_url: str
    reason: str


class LiveCheck(BaseModel):
    program: Program
    summary: str
    url: str
    checked_at: datetime


class FormField(BaseModel):
    key: str
    label: str
    value: str | None = None
    state: FieldState


class Claim(BaseModel):
    id: str
    status: ClaimStatus = ClaimStatus.draft
    readiness: int = 0
    next_question: str | None = None
    facts: Facts
    rules: list[ProgramResult] = Field(default_factory=list)
    live_checks: list[LiveCheck] = Field(default_factory=list)
    cards: dict[str, str] = Field(default_factory=dict)
    forms: dict[str, list[FormField]] = Field(default_factory=dict)
    dte_letter: str | None = None
