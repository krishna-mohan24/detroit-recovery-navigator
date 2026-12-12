"""Shared contract. Shapes mirror tasks/demo_claim.json; change one only together with that file."""
from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel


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
    urgent = "urgent"  # 3 days or less
    soon = "soon"  # 10 days or less
    ok = "ok"
    none = "none"  # no deadline


class FieldState(str, Enum):
    filled = "filled"
    missing = "missing"
    needs_review = "needs_review"


class ClaimStatus(str, Enum):
    draft = "draft"
    ready = "ready"
    submitted = "submitted"


StormScale = Literal["local", "widespread", "major"]  # DTE thresholds: 16 / 48 / 96 hours
Housing = Literal["renter", "homeowner"]


class FoodItem(BaseModel):
    item: str
    quantity: str | None = None
    estimated_usd: float | None = None


class Facts(BaseModel):
    """Everything is optional so a partial extraction from the story still validates."""

    name: str | None = None
    address: str | None = None
    phone: str | None = None
    neighborhood: str | None = None
    snap_case_number: str | None = None
    outage_start: datetime | None = None
    power_restored: datetime | None = None
    outage_hours: float | None = None
    storm_scale: StormScale | None = None
    outages_last_12_months: int | None = None
    gets_snap: bool | None = None
    food_items: list[FoodItem] = []
    food_total_usd: float | None = None
    basement_flooding: bool | None = None
    flood_discovered: datetime | None = None
    dwsd_sr_number: str | None = None
    housing: Housing | None = None
    displaced: bool | None = None
    household_names: list[str] = []
    income_below_80_ami: bool | None = None


class ProgramResult(BaseModel):
    program: Program
    status: ProgramStatus
    deadline: date | None = None
    days_left: int | None = None
    urgency: Urgency = Urgency.none
    amount_text: str
    amount_usd: float | None = None
    proof: list[str] = []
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
    facts: Facts = Facts()
    rules: list[ProgramResult] = []
    live_checks: list[LiveCheck] = []
    cards: dict[str, str] = {}
    forms: dict[str, list[FormField]] = {}
    dte_letter: str | None = None
