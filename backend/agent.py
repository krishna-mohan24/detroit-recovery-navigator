"""Stretch: a visible browser agent that fills the local DWSD mock form.

Never touches the real DWSD portal - only backend/mock/dwsd_form.html.
Stops at "Ready for you to submit" and never clicks Submit.
"""

from __future__ import annotations

from pathlib import Path

from playwright.sync_api import sync_playwright

from backend.models import Claim

MOCK_FORM_PATH = Path(__file__).resolve().parent / "mock" / "dwsd_form.html"


def run_dwsd_agent(claim: Claim) -> None:
    fields = {f.key: f.value for f in claim.forms.get("dwsd", []) if f.value}
    if not fields:
        return

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        page = browser.new_page()
        page.goto(MOCK_FORM_PATH.as_uri())

        for key, value in fields.items():
            locator = page.locator(f"#{key}")
            if locator.count():
                locator.fill(str(value))
                page.wait_for_timeout(300)

        page.locator("#ready-banner").evaluate("el => el.style.display = 'block'")
        page.wait_for_timeout(1500)
        browser.close()
