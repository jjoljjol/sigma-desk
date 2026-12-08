#!/usr/bin/env python3
"""Sigma Desk E2E 테스트 (Playwright, Chromium).

사전 준비:
    python3 -m http.server 8765 --directory .        # 저장소 루트에서
    python3 tests/e2e.py                             # BASE_URL 로 접속

검사 항목
  · 데스크톱(1280×800)·모바일(390×844) 로드, 가로 스크롤 없음
  · KaTeX 실제 DOM 렌더링 및 오류(.katex-error) 0건
  · 검색 · 과정 탭 · 단원 칩 필터
  · 공식 가리기 / 해설 가리기 / 즐겨찾기(localStorage 유지)
  · 상세 모달 · 학습 가이드 · 기호 사전
  · console error / pageerror 0건(외부 AdSense 요청 제외)
  · 스크린샷 downloads/sigma-desk-{desktop,mobile}.png
"""
import os
import sys
import time
import urllib.parse

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8765/")
OUT_DIR = os.environ.get("SHOT_DIR", "/workspace/downloads")
AD_HOSTS = ("googlesyndication.com", "doubleclick.net", "googleads")

checks = []
errors = []


def check(name, ok, detail=""):
    checks.append((name, bool(ok), detail))
    print(("  PASS  " if ok else "  FAIL  ") + name + (("  — " + detail) if detail and not ok else ""))
    return ok


def watch(page, bucket):
    def on_console(msg):
        if msg.type != "error":
            return
        text = msg.text or ""
        loc = (msg.location or {}).get("url", "") or ""
        if any(host in text or host in loc for host in AD_HOSTS):
            return
        bucket.append("console: " + text + (" @ " + loc if loc else ""))

    def on_pageerror(exc):
        bucket.append("pageerror: " + str(exc))

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)


def new_context(browser, width, height, tag):
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=1,
        locale="ko-KR",
        timezone_id="Asia/Seoul",
    )
    context.route("**/*googlesyndication.com/**", lambda route: route.abort())
    context.route("**/*doubleclick.net/**", lambda route: route.abort())
    page = context.new_page()
    bucket = []
    watch(page, bucket)
    page.goto(BASE, wait_until="networkidle", timeout=30000)
    page.wait_for_selector(".card", timeout=15000)
    page.wait_for_timeout(350)
    return context, page, bucket


def run_desktop(browser):
    print("\n[desktop 1280x800]")
    context, page, bucket = new_context(browser, 1280, 800, "desktop")

    total = page.locator(".card").count()
    check("카드 150개 렌더", total == 150, str(total))

    katex_count = page.locator(".card .katex").count()
    check("KaTeX DOM 렌더(카드 전체)", katex_count >= 150, str(katex_count))
    check("KaTeX 표시용 수식 존재", page.locator(".katex-display").count() >= 150,
          str(page.locator(".katex-display").count()))
    check("KaTeX 렌더 오류 0건", page.locator(".katex-error").count() == 0,
          str(page.locator(".katex-error").count()))

    sw = page.evaluate("() => (navigator.serviceWorker ? true : false)")
    check("서비스 워커 API 사용 가능", sw)
    manifest_ok = page.evaluate(
        "async () => { const r = await fetch('./manifest.webmanifest'); return r.ok; }")
    check("manifest.webmanifest 응답", manifest_ok)

    no_hscroll = page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    check("데스크톱 가로 스크롤 없음", no_hscroll)

    # --- 검색
    page.fill("#searchInput", "피타고라스")
    page.wait_for_timeout(300)
    hits = page.locator(".card").count()
    check("검색 '피타고라스'", 0 < hits < 150, str(hits))
    titles = page.locator(".card .card-title").all_inner_texts()
    check("검색 결과에 피타고라스 포함", any("피타고라스" in t for t in titles), str(titles[:3]))
    check("검색 결과 KaTeX 오류 없음", page.locator(".katex-error").count() == 0)

    page.fill("#searchInput", "∫")
    page.wait_for_timeout(300)
    integral_hits = page.locator(".card").count()
    check("기호 검색 '∫'", integral_hits > 0, str(integral_hits))

    page.fill("#searchInput", "zzzz없는공식")
    page.wait_for_timeout(300)
    check("결과 없음 상태 표시", page.locator("#emptyState").is_visible())
    page.click("#emptyReset")
    page.wait_for_timeout(250)
    check("초기화 후 150개 복귀", page.locator(".card").count() == 150)

    # --- 과정 탭
    page.click('.stage-tab[data-stage="high"]')
    page.wait_for_timeout(300)
    high_count = page.locator(".card").count()
    check("고등 탭 51개", high_count == 51, str(high_count))
    check("고등 탭 aria-selected", page.get_attribute('.stage-tab[data-stage="high"]', "aria-selected") == "true")

    # --- 단원 칩
    page.click('.topic-chip[data-topic="calculus"]')
    page.wait_for_timeout(300)
    calc_count = page.locator(".card").count()
    check("고등·미분 단원 필터", 0 < calc_count < 51, str(calc_count))
    stages = set(page.locator(".card").evaluate_all("nodes => nodes.map(n => n.dataset.stage)"))
    check("필터 결과가 고등만", stages == {"high"}, str(stages))

    page.click(".reset-btn")
    page.wait_for_timeout(300)

    # --- 공식 가리기
    page.click("#maskToggle")
    page.wait_for_timeout(300)
    masked = page.locator(".formula-shell.is-masked").count()
    check("공식 가리기 적용", masked == 150, str(masked))
    check("가리기 토글 aria-pressed", page.get_attribute("#maskToggle", "aria-pressed") == "true")
    page.locator(".mask-cover").first.click()
    page.wait_for_timeout(150)
    check("개별 공식 펼치기", page.locator(".formula-shell.is-masked").count() == masked - 1,
          str(page.locator(".formula-shell.is-masked").count()))
    page.click("#maskToggle")
    page.wait_for_timeout(250)

    # --- 해설 가리기
    page.click("#explanToggle")
    page.wait_for_timeout(300)
    hidden_summary = page.locator(".card-summary.is-hidden").count()
    check("해설 가리기 적용", hidden_summary == 150, str(hidden_summary))
    page.locator(".card").first.click()
    page.wait_for_timeout(300)
    check("상세 모달 열림", page.locator("#detailDialog[open]").count() == 1)
    gate = page.locator(".explan-gate")
    check("상세 해설 게이트 표시", gate.count() == 1)
    page.locator('[data-detail-reveal="explan"]').first.click()
    page.wait_for_timeout(150)
    check("해설 펼치기", page.locator(".detail-explan").first.is_visible())
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    page.click("#explanToggle")
    page.wait_for_timeout(250)

    # --- 즐겨찾기
    first_id = page.locator(".card").first.get_attribute("data-id")
    page.locator('.card .fav-btn[data-fav="%s"]' % first_id).click()
    page.wait_for_timeout(200)
    check("즐겨찾기 등록",
          page.get_attribute('.fav-btn[data-fav="%s"]' % first_id, "aria-pressed") == "true")
    stored = page.evaluate("() => JSON.parse(localStorage.getItem('sigma-desk:favorites:v1') || '[]')")
    check("localStorage 저장", first_id in stored, str(stored))

    page.reload(wait_until="networkidle")
    page.wait_for_selector(".card", timeout=15000)
    page.wait_for_timeout(250)
    check("새로고침 후 즐겨찾기 유지",
          page.get_attribute('.fav-btn[data-fav="%s"]' % first_id, "aria-pressed") == "true")
    page.click("#favOnlyToggle")
    page.wait_for_timeout(300)
    check("즐겨찾기만 보기 1개", page.locator(".card").count() == 1,
          str(page.locator(".card").count()))
    page.click("#favOnlyToggle")
    page.wait_for_timeout(250)

    # --- 상세 모달
    card_title = page.locator(".card .card-title").nth(3).inner_text().split("\n")[0].strip()
    page.locator(".card").nth(3).click()
    page.wait_for_timeout(350)
    detail_title = page.locator("#detailTitle").inner_text().strip()
    check("상세 제목 일치", detail_title == card_title, "%r vs %r" % (detail_title, card_title))
    check("상세 수식 렌더", page.locator("#detailBody .katex").count() > 0)
    check("상세 KaTeX 오류 없음", page.locator("#detailBody .katex-error").count() == 0)
    check("상세 기호표", page.locator("#detailBody .var-table tr").count() > 0)
    check("상세 연관 공식", page.locator("#detailBody .related-chip").count() > 0)
    page.locator("#detailBody .related-chip").first.click()
    page.wait_for_timeout(300)
    check("연관 공식 이동", page.locator("#detailTitle").inner_text().strip() != detail_title)
    check("최근 본 공식 기록", page.locator(".recent-pill").count() >= 2,
          str(page.locator(".recent-pill").count()))
    page.click("#detailClose")
    page.wait_for_timeout(200)
    check("상세 닫기", page.locator("#detailDialog[open]").count() == 0)

    # --- 가이드 / 기호 사전
    page.click("#guideBtn")
    page.wait_for_timeout(250)
    check("학습 가이드 열림", page.locator("#guideDialog[open]").count() == 1)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    page.click("#glossaryBtn")
    page.wait_for_timeout(250)
    check("기호 사전 열림", page.locator("#glossaryDialog[open]").count() == 1)
    rows = page.locator("#glossaryDialog .symbol-table tr").count()
    check("기호 사전 표 40행 이상", rows >= 40, str(rows))
    page.locator('#glossaryDialog [data-close-dialog]').click()
    page.wait_for_timeout(200)
    check("기호 사전 닫기", page.locator("#glossaryDialog[open]").count() == 0)

    # --- 키보드
    page.keyboard.press("/")
    page.wait_for_timeout(150)
    focused = page.evaluate("() => document.activeElement && document.activeElement.id")
    check("'/' 로 검색 포커스", focused == "searchInput", str(focused))
    page.keyboard.press("Escape")

    # --- 콘솔 오류
    errors.extend(bucket)
    check("데스크톱 console/pageerror 0건", len(bucket) == 0, "; ".join(bucket[:3]))

    os.makedirs(OUT_DIR, exist_ok=True)
    page.evaluate("() => window.scrollTo(0, 0)")
    page.wait_for_timeout(250)
    page.screenshot(path=os.path.join(OUT_DIR, "sigma-desk-desktop.png"))
    check("데스크톱 스크린샷", os.path.exists(os.path.join(OUT_DIR, "sigma-desk-desktop.png")))

    context.close()


def run_mobile(browser):
    print("\n[mobile 390x844]")
    context, page, bucket = new_context(browser, 390, 844, "mobile")

    check("모바일 카드 150개", page.locator(".card").count() == 150, str(page.locator(".card").count()))
    no_hscroll = page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    check("모바일 가로 스크롤 없음", no_hscroll,
          page.evaluate("() => document.documentElement.scrollWidth + '>' + window.innerWidth"))

    cols = page.evaluate(
        "() => getComputedStyle(document.getElementById('grid')).gridTemplateColumns.split(' ').length")
    check("모바일 1열 그리드", cols == 1, str(cols))

    box = page.locator(".card").first.bounding_box()
    check("모바일 카드 폭이 뷰포트 안", box and box["width"] <= 390, str(box))

    page.fill("#searchInput", "미분")
    page.wait_for_timeout(300)
    hits = page.locator(".card").count()
    check("모바일 검색 동작", hits > 0, str(hits))
    page.click("#searchClear")
    page.wait_for_timeout(250)

    page.click('.stage-tab[data-stage="elementary"]')
    page.wait_for_timeout(300)
    check("모바일 초등 탭 32개", page.locator(".card").count() == 32, str(page.locator(".card").count()))

    page.click("#maskToggle")
    page.wait_for_timeout(300)
    check("모바일 공식 가리기", page.locator(".formula-shell.is-masked").count() == 32)
    page.click("#maskToggle")
    page.wait_for_timeout(200)

    page.locator(".card").first.click()
    page.wait_for_timeout(350)
    check("모바일 상세 모달", page.locator("#detailDialog[open]").count() == 1)
    dbox = page.locator("#detailDialog").bounding_box()
    check("모바일 모달이 화면 안", dbox and dbox["width"] <= 390, str(dbox))
    page.click("#detailClose")
    page.wait_for_timeout(200)

    page.click(".reset-btn")
    page.wait_for_timeout(300)

    errors.extend(bucket)
    check("모바일 console/pageerror 0건", len(bucket) == 0, "; ".join(bucket[:3]))

    page.evaluate("() => window.scrollTo(0, 0)")
    page.wait_for_timeout(250)
    page.screenshot(path=os.path.join(OUT_DIR, "sigma-desk-mobile.png"))
    check("모바일 스크린샷", os.path.exists(os.path.join(OUT_DIR, "sigma-desk-mobile.png")))

    context.close()


def main():
    started = time.time()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run_desktop(browser)
        run_mobile(browser)
        browser.close()

    failed = [c for c in checks if not c[1]]
    print("\n%d checks, %d passed, %d failed (%.1fs)" %
          (len(checks), len(checks) - len(failed), len(failed), time.time() - started))
    if failed:
        for name, _ok, detail in failed:
            print("FAILED: " + name + (" — " + detail if detail else ""))
        return 1
    print("ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
