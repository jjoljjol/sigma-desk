#!/usr/bin/env python3
"""Sigma Desk 수식 전수 렌더 검사.

카드에 보이는 수식뿐 아니라 상세 화면에서만 보이는 요약·기호·예시·활용의 인라인 수식까지
모두 KaTeX로 렌더해 오류(.katex-error)가 하나도 없는지 확인한다.

    python3 -m http.server 8765 &
    python3 tests/render_check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8765/")

SNIPPET = r"""
() => {
  const data = window.SIGMA_DATA;
  const katex = window.katex;
  const problems = [];
  let rendered = 0;

  const tryRender = (tex, where, display) => {
    if (!tex) return;
    rendered += 1;
    let html = '';
    try {
      html = katex.renderToString(tex, {
        displayMode: !!display, throwOnError: false, strict: false, trust: false
      });
    } catch (err) {
      problems.push([where, String(err).slice(0, 120), tex.slice(0, 80)]);
      return;
    }
    if (html.indexOf('katex-error') !== -1) {
      problems.push([where, 'katex-error node', tex.slice(0, 80)]);
    }
  };

  const inline = (text, where) => {
    if (!text) return;
    const parts = String(text).split('$');
    for (let i = 1; i < parts.length; i += 2) {
      tryRender(parts[i], where + ' inline', false);
    }
  };

  data.items.forEach((item) => {
    tryRender(item.formula, item.id + ' formula', true);
    inline(item.summary, item.id + ' summary');
    inline(item.example, item.id + ' example');
    inline(item.whenToUse, item.id + ' whenToUse');
    (item.variables || []).forEach((v, i) => {
      inline(v.sym, item.id + ' var' + i + ' sym');
      inline(v.mean, item.id + ' var' + i + ' mean');
    });
  });

  return { items: data.items.length, rendered, problems };
}
"""


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 800})
        context.route("**/*googlesyndication.com/**", lambda route: route.abort())
        page = context.new_page()
        page.goto(BASE, wait_until="networkidle", timeout=30000)
        page.wait_for_selector(".card", timeout=15000)

        result = page.evaluate(SNIPPET)
        # 화면에 실제로 그려진 수식도 함께 센다.
        dom_katex = page.locator(".card .katex").count()
        dom_errors = page.locator(".katex-error").count()
        browser.close()

    print("items: %d" % result["items"])
    print("rendered expressions: %d" % result["rendered"])
    print("KaTeX nodes in cards: %d" % dom_katex)
    print("errors in cards: %d" % dom_errors)
    for problem in result["problems"][:20]:
        print("ERROR %s :: %s :: %s" % tuple(problem))

    ok = not result["problems"] and dom_errors == 0 and dom_katex >= result["items"]
    print("\n%s" % ("OK — 수식 렌더 오류 0건" if ok else "FAILED"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
