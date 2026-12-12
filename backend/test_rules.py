from datetime import date

import pytest

from backend.models import Facts, ProgramResult
from backend.rules import evaluate

TODAY = date(2026, 12, 12)


def test_denise_matches_the_expected_rules(demo):
    expected = [ProgramResult(**r) for r in demo["rules"]]
    assert evaluate(Facts(**demo["facts"]), TODAY) == expected


@pytest.mark.parametrize("today,days_left,urgency", [
    (date(2026, 12, 18), -1, "missed"),
    (date(2026, 12, 17), 0, "urgent"),
    (date(2026, 12, 14), 3, "urgent"),
    (date(2026, 12, 13), 4, "soon"),
    (date(2026, 12, 7), 10, "soon"),
    (date(2026, 12, 6), 11, "ok"),
])
def test_snap_urgency_follows_days_left(demo, today, days_left, urgency):
    snap = evaluate(Facts(**demo["facts"]), today)[0]
    assert (snap.days_left, snap.urgency) == (days_left, urgency)


def snap_for(demo, **changes):
    return evaluate(Facts(**{**demo["facts"], **changes}), TODAY)[0]


@pytest.mark.parametrize("changes,status,deadline", [
    ({"gets_snap": False}, "no", None),
    ({"outage_hours": 3}, "no", None),
    ({"gets_snap": None}, "maybe", date(2026, 12, 17)),
    ({"outage_start": None}, "maybe", None),
])
def test_snap_status_and_deadline_when_not_eligible_or_unknown(demo, changes, status, deadline):
    snap = snap_for(demo, **changes)
    assert (snap.status, snap.deadline) == (status, deadline)


def test_snap_amount_falls_back_to_the_sum_of_food_items(demo):
    assert snap_for(demo, food_total_usd=None).amount_usd == 180


def dte_for(demo, **changes):
    return evaluate(Facts(**{**demo["facts"], **changes}), TODAY)[1]


@pytest.mark.parametrize("changes,status,usd", [
    ({"storm_scale": "local", "outage_hours": 16}, "no", None),  # must be over the threshold
    ({"storm_scale": "local", "outage_hours": 17}, "likely", 44),
    ({"storm_scale": "widespread", "outage_hours": 40}, "no", None),
    ({"outage_hours": 143}, "likely", 88),  # 47 h past 96 is still 1 extra day
    ({"outage_hours": 144}, "likely", 132),
    ({"storm_scale": "local", "outage_hours": 5, "outages_last_12_months": 6}, "likely", 44),
    ({"outage_start": "2026-09-30T10:00:00"}, "likely", 42),  # old $42 rate
    ({"storm_scale": None}, "maybe", None),
    ({"outage_hours": None}, "maybe", None),
])
def test_dte_credit(demo, changes, status, usd):
    dte = dte_for(demo, **changes)
    assert (dte.status, dte.amount_usd) == (status, usd)


@pytest.mark.parametrize("changes,status,deadline", [
    ({"basement_flooding": False}, "no", None),
    ({"basement_flooding": None}, "maybe", date(2027, 1, 21)),
    ({"flood_discovered": None}, "maybe", None),
])
def test_dwsd_status_and_deadline_when_not_eligible_or_unknown(demo, changes, status, deadline):
    dwsd = evaluate(Facts(**{**demo["facts"], **changes}), TODAY)[2]
    assert (dwsd.status, dwsd.deadline) == (status, deadline)


@pytest.mark.parametrize("changes,status", [
    ({"housing": "homeowner"}, "maybe"),  # Denise's facts say flooding
    ({"housing": "homeowner", "basement_flooding": False}, "no"),
    ({"housing": None}, "no"),
    ({"housing": "renter"}, "no"),
])
def test_cdbg_dr_only_maybe_for_homeowners_with_flooding(demo, changes, status):
    assert evaluate(Facts(**{**demo["facts"], **changes}), TODAY)[3].status == status


@pytest.mark.parametrize("displaced,status", [(True, "likely"), (False, "no"), (None, "no")])
def test_housing_only_likely_when_displaced(demo, displaced, status):
    assert evaluate(Facts(**{**demo["facts"], "displaced": displaced}), TODAY)[4].status == status
