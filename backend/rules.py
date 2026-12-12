"""Rules engine. Pure code, no AI: it decides eligibility, deadlines and dollars (SPEC.md § Program rules)."""
from datetime import date, timedelta

from backend.models import Facts, FormField, ProgramResult

INFO = {
    "snap": dict(
        amount_text="Food value, up to 1 month of SNAP benefits",
        proof=["Outage proof", "Itemized food list with $", "Food Replacement Affidavit (DHS-601)"],
        contact="844-464-3447, MI Bridges", source_name="MDHHS", source_url="https://www.michigan.gov/mdhhs",
    ),
    "dte": dict(
        amount_text="$42 to $44 per day of credit, automatic",
        proof=[],
        contact="800-477-4747", source_name="DTE", source_url="https://www.dteenergy.com",
    ),
    "dwsd": dict(
        amount_text="Cleanup and damaged property, if approved",
        proof=["DWSD Service Request number (call 313-267-8000 first)", "Photos", "Receipts"],
        contact="313-267-8000", source_name="DWSD", source_url="https://detroitmi.gov/DamageClaimForm",
    ),
    "cdbg_dr": dict(
        amount_text="Free backwater valve, sump pump, sewer line repair",
        proof=["Ownership", "Income", "ID"],
        contact="313-628-1130", source_name="City of Detroit", source_url="https://detroitmi.gov",
    ),
    "housing": dict(
        amount_text="Temporary housing",
        proof=["ID", "Address"],
        contact="866-313-2520", source_name="City of Detroit", source_url="https://detroitmi.gov",
    ),
}
DTE_THRESHOLD_HOURS = {"local": 16, "widespread": 48, "major": 96}
DTE_LABEL = {"local": "Local outage", "widespread": "Widespread outage", "major": "Major storm outage"}


def _result(program, status, reason, today, deadline=None, amount_text=None, amount_usd=None):
    days_left = (deadline - today).days if deadline else None
    urgency = ("none" if days_left is None else "missed" if days_left < 0 else "urgent" if days_left <= 3
               else "soon" if days_left <= 10 else "ok")
    info = {**INFO[program], **({"amount_text": amount_text} if amount_text else {})}
    return ProgramResult(program=program, status=status, reason=reason, deadline=deadline,
                         days_left=days_left, urgency=urgency, amount_usd=amount_usd, **info)


def _snap(f: Facts, today: date):
    total = f.food_total_usd or sum(i.estimated_usd or 0 for i in f.food_items) or None
    if f.gets_snap is False:
        status, reason = "no", "SNAP food replacement is only for people who get SNAP."
    elif f.outage_hours is not None and f.outage_hours < 4:
        status, reason = "no", f"The outage was {f.outage_hours:g} hours. At least 4 hours is needed."
    elif None in (f.gets_snap, f.outage_hours, f.outage_start, total):
        status, reason = "maybe", "We need a few more facts: whether you get SNAP, how long the power was out and what food was lost."
    else:
        status, reason = "likely", f"Gets SNAP and food spoiled in a {f.outage_hours:g}-hour outage (4+ hours needed)."
    deadline = f.outage_start.date() + timedelta(days=10) if f.outage_start and status != "no" else None
    likely = status == "likely"
    return _result(
        "snap", status, reason, today, deadline=deadline,
        amount_text=f"About ${total:,.0f} (up to 1 month of SNAP)" if likely else None,
        amount_usd=total if likely else None,
    )


def _dte(f: Facts, today: date):
    hours, threshold = f.outage_hours, DTE_THRESHOLD_HOURS.get(f.storm_scale)
    credits = 0
    if hours is not None and threshold is not None and hours > threshold:
        credits = 1 + int((hours - threshold) // 24)
        status = "likely"
        reason = (f"{DTE_LABEL[f.storm_scale]} of {hours:g} hours passes the {threshold}-hour threshold. "
                  "Credit arrives in 1-2 billing cycles.")
    elif (f.outages_last_12_months or 0) >= 6:
        credits, status = 1, "likely"
        reason = "6 or more outages in the last 12 months qualifies you. Credit arrives in 1-2 billing cycles."
    elif hours is None or threshold is None:
        status, reason = "maybe", "We need to know how long the power was out and how big the outage was."
    else:
        status, reason = "no", f"{hours:g} hours is under the {threshold}-hour limit for this kind of outage."
    # shortcut: the spec gives no rate before Oct 1, 2025, so $42 is assumed there
    rate = 44 if (f.outage_start.date() if f.outage_start else today) > date(2026, 9, 30) else 42
    usd = rate * credits
    return _result(
        "dte", status, reason, today,
        amount_text=f"${usd} ({credits} day{'s' * (credits > 1)} of credit), automatic" if credits else None,
        amount_usd=usd or None,
    )


def _dwsd(f: Facts, today: date):
    found = f.flood_discovered.date() if f.flood_discovered else None
    if f.basement_flooding is False:
        return _result("dwsd", "no", "No basement flooding reported.", today)
    if f.basement_flooding is None or found is None:
        return _result("dwsd", "maybe", "We need to know if your basement flooded and when.", today,
                       deadline=found and found + timedelta(days=45))
    return _result(
        "dwsd", "likely", f"Basement sewage backup found on {found.isoformat()}. Claim due 45 days after discovery.",
        today, deadline=found + timedelta(days=45),
    )


def _cdbg_dr(f: Facts, today: date):
    if f.housing == "homeowner" and f.basement_flooding:
        return _result("cdbg_dr", "maybe", "Homeowners with flooding may qualify. Income at or below 80% of area "
                       "median income and an eligible neighborhood are also needed.", today)
    reason = ("Only homeowners qualify. Her landlord can apply." if f.housing == "renter"
              else "This program is for homeowners with basement flooding or a sewer backup.")
    return _result("cdbg_dr", "no", reason, today)


def _housing(f: Facts, today: date):
    if f.displaced:
        return _result("housing", "likely", "She cannot safely stay in her home. Call now.", today)
    return _result("housing", "no", "She can stay in her home.", today)


def evaluate(facts: Facts, today: date) -> list[ProgramResult]:
    return [rule(facts, today) for rule in (_snap, _dte, _dwsd, _cdbg_dr, _housing)]


READINESS_SKIPPED = {"snap_case_number", "date_signed"}  # optional, or signed in the portal


def readiness(snap_fields: list[FormField]) -> int:
    """Percent of the required SNAP form fields that have a value (outage proof counts when marked)."""
    counted = [f for f in snap_fields if f.key not in READINESS_SKIPPED]
    return round(100 * sum(f.state != "missing" for f in counted) / len(counted)) if counted else 0
