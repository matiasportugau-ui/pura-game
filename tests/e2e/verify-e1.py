#!/usr/bin/env python3
"""
Workstream D — Independent E2E & PWA Verification for PURA GAME E1.
Runs strictly WITHOUT --no-sandbox using system Google Chrome + Python 3.14 Playwright,
serving ./dist over an ephemeral 127.0.0.1 HTTP server.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import pathlib
import socketserver
import sys
import threading
import time
from dataclasses import dataclass, field
from typing import Any

from playwright.sync_api import Browser, BrowserContext, Page, sync_playwright

ROOT_DIR = pathlib.Path(__file__).resolve().parents[2]
DIST_DIR = ROOT_DIR / "dist"
SCREENSHOT_DIR = ROOT_DIR / "production-reports" / "QA" / "screenshots"
CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

LOCALES = ["es-UY", "en", "pt-BR", "fr", "it", "de", "ru", "zh-Hans", "uk"]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """Static HTTP handler serving dist/ without noisy stderr logs."""

    def log_message(self, format: str, *args: Any) -> None:
        return


class EphemeralServer:
    """Context manager for an ephemeral 127.0.0.1 HTTP server serving dist/."""

    def __init__(self, directory: pathlib.Path) -> None:
        self.directory = directory
        self.httpd: socketserver.TCPServer | None = None
        self.thread: threading.Thread | None = None
        self.port: int = 0

    def __enter__(self) -> "EphemeralServer":
        handler = functools.partial(QuietHandler, directory=str(self.directory))
        socketserver.ThreadingTCPServer.allow_reuse_address = True
        self.httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
        self.httpd.daemon_threads = True
        self.port = int(self.httpd.server_address[1])
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        if self.httpd is not None:
            self.httpd.shutdown()
            self.httpd.server_close()


@dataclass
class AuditTelemetry:
    console_errors: list[str] = field(default_factory=list)
    page_errors: list[str] = field(default_factory=list)
    local_request_failures: list[str] = field(default_factory=list)
    broken_images: list[str] = field(default_factory=list)
    allow_offline_font_errors: bool = False
    checks: dict[str, dict[str, Any]] = field(default_factory=dict)


def attach_listeners(page: Page, base_url: str, telemetry: AuditTelemetry) -> None:
    def on_console(msg: Any) -> None:
        if msg.type == "error":
            text = msg.text
            # Ignore external Google Fonts failures when offline
            if telemetry.allow_offline_font_errors and (
                "fonts.googleapis.com" in text or "ERR_INTERNET_DISCONNECTED" in text
            ):
                return
            telemetry.console_errors.append(text)

    def on_pageerror(err: Any) -> None:
        telemetry.page_errors.append(str(err))

    def on_request_failed(req: Any) -> None:
        if req.url.startswith(base_url):
            failure = req.failure
            telemetry.local_request_failures.append(f"{req.url} ({failure})")

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("requestfailed", on_request_failed)


def check_images(page: Page, label: str, telemetry: AuditTelemetry) -> None:
    broken = page.evaluate(
        """() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            return imgs
                .filter(img => !img.complete || img.naturalWidth === 0)
                .map(img => img.getAttribute('src') || 'unknown');
        }"""
    )
    for src in broken:
        telemetry.broken_images.append(f"{label}: {src}")


def check_overflow(page: Page, width: int, height: int) -> dict[str, Any]:
    page.set_viewport_size({"width": width, "height": height})
    page.wait_for_timeout(180)
    return page.evaluate(
        """() => {
            const docEl = document.documentElement;
            const docOverflow = docEl.scrollWidth > window.innerWidth + 1;
            const screenEl = document.querySelector('.pura-screen');
            const screenOverflow = screenEl ? screenEl.scrollWidth > screenEl.clientWidth + 1 : false;
            return {
                innerWidth: window.innerWidth,
                docScrollWidth: docEl.scrollWidth,
                docOverflow,
                screenOverflow
            };
        }"""
    )


def save_shot(page: Page, name: str) -> str:
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = SCREENSHOT_DIR / name
    page.screenshot(path=str(out_path))
    return str(out_path.relative_to(ROOT_DIR))


def run_e2e() -> int:
    if not DIST_DIR.exists():
        print("[verify-e1] ERROR: dist/ directory does not exist. Run `npm run build` first.", file=sys.stderr)
        return 2

    if not pathlib.Path(CHROME_PATH).exists():
        print(f"[verify-e1] ERROR: Chrome binary not found at {CHROME_PATH}", file=sys.stderr)
        return 2

    telemetry = AuditTelemetry()

    with EphemeralServer(DIST_DIR) as srv:
        base_url = f"http://127.0.0.1:{srv.port}"
        print(f"[verify-e1] Serving dist/ at {base_url}")

        with sync_playwright() as p:
            # STRICTLY WITHOUT --no-sandbox
            browser: Browser = p.chromium.launch(
                executable_path=CHROME_PATH,
                headless=True,
            )
            context: BrowserContext = browser.new_context(
                viewport={"width": 430, "height": 900},
                locale="en-US",  # Deliberately non-Spanish browser locale to verify P-01!
            )
            page: Page = context.new_page()
            attach_listeners(page, base_url, telemetry)

            # ------------------------------------------------------------------
            # A01: Clean install load, es-UY default (even with en-US browser),
            # zero gender fields, tutorial -> start round -> canvas active
            # ------------------------------------------------------------------
            page.goto(base_url + "/", wait_until="networkidle")
            page.wait_for_selector('[data-screen="screen.home"]', timeout=10000)
            html_lang = page.get_attribute("html", "lang")
            home_text = page.inner_text('[data-screen="screen.home"]')
            has_missing_key = "[missing:" in home_text
            canvas_box = page.locator("#phaser-host canvas").bounding_box()

            # Check profile screen for zero gender inputs
            page.click('[data-action="nav-profile"]')
            page.wait_for_selector('[data-screen="screen.profile"]')
            profile_inputs = page.evaluate(
                """() => Array.from(document.querySelectorAll('input, select')).map(el => ({
                    id: el.id, name: el.getAttribute('name') || '', type: el.getAttribute('type') || ''
                }))"""
            )
            gender_leak = any(
                any(tok in (str(inp).lower()) for tok in ("gender", "sexo", "genero", "género"))
                for inp in profile_inputs
            )
            page.click('[data-action="go-home"]')
            page.wait_for_selector('[data-screen="screen.home"]')

            shot_home = save_shot(page, "01-home-es-uy.png")
            check_images(page, "A01-home", telemetry)

            # Tutorial -> Start round
            page.click('[data-action="play-now"]')
            page.wait_for_selector('[data-screen="screen.tutorial"]')
            shot_tutorial = save_shot(page, "02-tutorial.png")
            page.click('[data-action="complete-tutorial"]')
            page.wait_for_selector('[data-screen="screen.play"]')

            telemetry.checks["A01"] = {
                "status": "PASS"
                if (
                    html_lang == "es-UY"
                    and not has_missing_key
                    and not gender_leak
                    and canvas_box is not None
                    and canvas_box["width"] > 100
                    and canvas_box["height"] > 100
                )
                else "FAIL",
                "htmlLang": html_lang,
                "hasMissingKey": has_missing_key,
                "genderInputFound": gender_leak,
                "canvasBox": canvas_box,
                "screenshots": [shot_home, shot_tutorial],
            }

            # Exit back to home via pause
            page.wait_for_timeout(3400)  # Wait for 3s countdown so RUNNING accepts pause
            page.click('[data-action="pause-game"]')
            page.wait_for_selector('[data-screen="screen.pause"]')
            page.click('[data-action="exit-to-home"]')
            page.wait_for_selector('[data-screen="screen.home"]')

            # ------------------------------------------------------------------
            # A05: Switch across all 9 locales, check <html lang>, zero missing keys,
            # and persistence across reload
            # ------------------------------------------------------------------
            locale_results: dict[str, Any] = {}
            for loc in LOCALES:
                page.select_option("#locale-select-header", loc)
                page.wait_for_timeout(100)
                cur_lang = page.get_attribute("html", "lang")
                txt = page.inner_text('[data-screen="screen.home"]')
                locale_results[loc] = {
                    "htmlLang": cur_lang,
                    "hasMissing": "[missing:" in txt,
                    "titleSample": page.inner_text(".pura-h2"),
                }

            # Verify persistence of 'uk' across reload, then switch to 'zh-Hans' & reload, then restore 'es-UY'
            page.select_option("#locale-select-header", "uk")
            page.wait_for_timeout(150)
            page.reload(wait_until="networkidle")
            page.wait_for_selector('[data-screen="screen.home"]')
            uk_persisted = page.get_attribute("html", "lang")
            shot_uk = save_shot(page, "03-home-uk-persisted.png")

            page.select_option("#locale-select-header", "zh-Hans")
            page.wait_for_timeout(150)
            page.reload(wait_until="networkidle")
            page.wait_for_selector('[data-screen="screen.home"]')
            zh_persisted = page.get_attribute("html", "lang")
            shot_zh = save_shot(page, "04-home-zh-hans.png")

            # Restore es-UY
            page.select_option("#locale-select-header", "es-UY")
            page.wait_for_timeout(150)

            all_9_ok = all(
                locale_results[l]["htmlLang"] == l and not locale_results[l]["hasMissing"]
                for l in LOCALES
            )
            telemetry.checks["A05"] = {
                "status": "PASS"
                if (all_9_ok and uk_persisted == "uk" and zh_persisted == "zh-Hans")
                else "FAIL",
                "locales": locale_results,
                "ukPersisted": uk_persisted,
                "zhPersisted": zh_persisted,
                "screenshots": [shot_uk, shot_zh],
            }

            # ------------------------------------------------------------------
            # A11: Responsive viewports (1440x900, 390x844, 360x640) zero overflow
            # ------------------------------------------------------------------
            vp_results: dict[str, Any] = {}
            for w, h in [(1440, 900), (390, 844), (360, 640)]:
                res_home = check_overflow(page, w, h)
                shot_vp = save_shot(page, f"05-viewport-{w}x{h}.png")
                vp_results[f"{w}x{h}"] = {**res_home, "screenshot": shot_vp}

            # Also check collection & settings at 360x640
            page.click('[data-action="nav-collection"]')
            page.wait_for_selector('[data-screen="screen.collection"]')
            col_360 = check_overflow(page, 360, 640)
            page.click('[data-action="go-home"]')
            page.wait_for_selector('[data-screen="screen.home"]')

            page.click('[data-action="nav-settings"]')
            page.wait_for_selector('[data-screen="screen.settings"]')
            set_360 = check_overflow(page, 360, 640)

            overflow_ok = (
                all(not v["docOverflow"] and not v["screenOverflow"] for v in vp_results.values())
                and not col_360["docOverflow"]
                and not col_360["screenOverflow"]
                and not set_360["docOverflow"]
                and not set_360["screenOverflow"]
            )
            telemetry.checks["A11"] = {
                "status": "PASS" if overflow_ok else "FAIL",
                "viewports": vp_results,
                "collection360": col_360,
                "settings360": set_360,
            }

            # Restore normal mobile viewport
            page.set_viewport_size({"width": 430, "height": 900})

            # ------------------------------------------------------------------
            # A10 (Part 1 - Online SW Readiness Check before going offline)
            # ------------------------------------------------------------------
            # Wait for SW to activate
            sw_state = page.evaluate(
                """async () => {
                    if (!('serviceWorker' in navigator)) return { supported: false };
                    const reg = await Promise.race([
                        navigator.serviceWorker.ready,
                        new Promise(resolve => setTimeout(() => resolve(null), 15000))
                    ]);
                    if (!reg) return { supported: true, active: false, timedOut: true };
                    return { supported: true, active: Boolean(reg.active), scriptURL: reg.active?.scriptURL || null };
                }"""
            )
            page.click('[data-action="check-offline"]')
            page.wait_for_timeout(400)
            offline_status_text = page.inner_text("#offline-check-status")
            shot_settings = save_shot(page, "06-settings-offline-ready.png")
            page.click('[data-action="go-home"]')
            page.wait_for_selector('[data-screen="screen.home"]')

            # ------------------------------------------------------------------
            # A09: ?qa=1 trigger all 6 special events
            # ------------------------------------------------------------------
            page.goto(base_url + "/?qa=1", wait_until="networkidle")
            page.wait_for_selector('[data-screen="screen.home"]')
            page.click('[data-action="play-now"]')
            if page.locator('[data-screen="screen.tutorial"]').is_visible():
                page.click('[data-action="complete-tutorial"]')
            page.wait_for_selector('[data-screen="screen.play"]')
            page.wait_for_timeout(3400)  # Finish 3s countdown

            qa_events = [
                "martin_trip",
                "caroina_warning",
                "diego_rescue",
                "power_pura",
                "delivery_d",
                "emma_miracle",
            ]
            qa_banner_texts: dict[str, str] = {}
            for ev in qa_events:
                page.click(f'[data-qa="{ev}"]')
                page.wait_for_timeout(150)
                banner_txt = page.inner_text("#dialogue-text") if page.is_visible("#dialogue-banner") else ""
                qa_banner_texts[ev] = banner_txt

            power_btn_text = page.inner_text("#hud-power-btn")
            shot_qa = save_shot(page, "07-play-qa-events.png")
            telemetry.checks["A09"] = {
                "status": "PASS"
                if all(len(v.strip()) > 0 for v in qa_banner_texts.values())
                else "FAIL",
                "bannerTexts": qa_banner_texts,
                "powerButtonTextAfterTrigger": power_btn_text,
                "screenshot": shot_qa,
            }

            # ------------------------------------------------------------------
            # A12: Wait/play until round finishes (time_up or aura_depleted),
            # verify screen.results and clean retry
            # ------------------------------------------------------------------
            # Handle any verification modal that appears at 30s / 60s so round completes cleanly
            deadline = time.time() + 130.0
            round_finished = False
            while time.time() < deadline:
                if page.locator('[data-screen="screen.results"]').is_visible():
                    round_finished = True
                    break
                if page.locator('[data-screen="screen.verification"]').is_visible():
                    if page.locator('[data-verify-answer="verify"]').is_visible():
                        page.click('[data-verify-answer="verify"]')
                        page.wait_for_timeout(120)
                    if page.locator('[data-action="continue-after-verify"]').is_visible():
                        page.click('[data-action="continue-after-verify"]')
                        page.wait_for_timeout(120)
                # Alternate lane keys slightly
                page.keyboard.press("ArrowLeft")
                page.wait_for_timeout(350)
                page.keyboard.press("ArrowRight")
                page.wait_for_timeout(350)

            results_ok = False
            retry_ok = False
            shot_results = ""
            if round_finished:
                shot_results = save_shot(page, "08-results.png")
                res_txt = page.inner_text('[data-screen="screen.results"]')
                results_ok = "[missing:" not in res_txt and len(res_txt.strip()) > 20
                page.click('[data-action="play-now"]')
                page.wait_for_selector('[data-screen="screen.play"]')
                retry_score = page.inner_text("#hud-score")
                retry_aura = page.inner_text("#hud-aura-value")
                retry_ok = retry_score.strip() == "0" and retry_aura.strip() == "60/100"

            telemetry.checks["A12"] = {
                "status": "PASS" if (round_finished and results_ok and retry_ok) else "FAIL",
                "roundFinished": round_finished,
                "resultsRendered": results_ok,
                "cleanRetry": retry_ok,
                "screenshot": shot_results,
            }

            # ------------------------------------------------------------------
            # A10 (Part 2 - Offline mode + reload + play)
            # ------------------------------------------------------------------
            telemetry.allow_offline_font_errors = True
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector('[data-screen="screen.home"]', timeout=10000)
            offline_home_text = page.inner_text('[data-screen="screen.home"]')
            page.click('[data-action="play-now"]')
            page.wait_for_selector('[data-screen="screen.play"]', timeout=10000)
            page.wait_for_timeout(1500)
            shot_offline = save_shot(page, "09-offline-reload-play.png")

            offline_ok = "[missing:" not in offline_home_text and len(offline_home_text.strip()) > 20
            telemetry.checks["A10"] = {
                "status": "PASS" if (sw_state.get("active") and offline_ok) else "FAIL",
                "swState": sw_state,
                "offlineSettingsStatus": offline_status_text,
                "offlineReloadAndPlayOk": offline_ok,
                "screenshot": shot_offline,
            }

            telemetry.checks["A14"] = {
                "status": "PASS"
                if (
                    len(telemetry.console_errors) == 0
                    and len(telemetry.page_errors) == 0
                    and len(telemetry.local_request_failures) == 0
                    and len(telemetry.broken_images) == 0
                )
                else "FAIL",
                "consoleErrors": telemetry.console_errors,
                "pageErrors": telemetry.page_errors,
                "localRequestFailures": telemetry.local_request_failures,
                "brokenImages": telemetry.broken_images,
            }

            browser.close()

    print(json.dumps(telemetry.checks, indent=2, ensure_ascii=False))
    any_fail = any(v.get("status") != "PASS" for v in telemetry.checks.values())
    return 1 if any_fail else 0


if __name__ == "__main__":
    sys.exit(run_e2e())
