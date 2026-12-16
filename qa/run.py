# QA sweep: every key page × 4 locales × light/dark (+ mobile for a subset).
# Usage: python3 -I qa/run.py [base_url] [out_dir]
import json, re, sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "qa/.shots/qa"
import os; os.makedirs(OUT, exist_ok=True)

LOCALES = ["ar", "ckb", "bad", "en"]
MODES = ["light", "dark"]
PUBLIC = ["/", "/login", "/signup", "/s/demo", "/s/demo/cart", "/s/demo/track", "/admin/login",
          # seeded by sweep_seed.sql: a courier link and the product with a published review
          "/c/qaSweepCourierToken00000000001", "/s/demo/p/5a0ac322-925b-4ff6-b7a7-778497656d35"]
MERCHANT = ["/dashboard", "/dashboard/products", "/dashboard/products/new", "/dashboard/orders", "/dashboard/orders/blocked", "/dashboard/coupons", "/dashboard/settings", "/dashboard/welcome", "/dashboard/orders/print",
            "/dashboard/billing", "/dashboard/team", "/dashboard/products/bulk", "/dashboard/reviews", "/dashboard/couriers", "/dashboard/app", "/dashboard/design", "/dashboard/carts", "/dashboard/customers", "/dashboard/offers", "/dashboard/analytics", "/dashboard/more"]
ADMIN = ["/admin", "/admin/stores", "/admin/orders", "/admin/payments", "/admin/requests", "/admin/activity", "/admin/settings"]
ARABIC_ONLY = re.compile(r"[ةيكىأإؤ]")  # letters Kurdish/English UI text should not contain

report = {"console_errors": [], "http": [], "rtl_mismatch": [], "suspect_untranslated": [], "overflow": []}

def ctx(p, locale, mode, mobile=False):
    c = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1360, "height": 900},
        device_scale_factor=1, locale="en-US",
    )
    c.add_cookies([
        {"name": "bayo_lang", "value": locale, "url": B},
        {"name": "bayo_mode", "value": mode, "url": B},
    ])
    return c

def login_merchant(page):
    page.goto(B + "/login")
    page.fill("input[name=phone]", "07700000000")
    page.fill("input[name=password]", "demo1234")
    page.click("button[type=submit]")
    page.wait_for_url(re.compile(r"/dashboard"), timeout=15000)

def login_admin(page):
    page.goto(B + "/admin/login")
    page.fill("input[name=email]", "admin@bayo.test")
    page.fill("input[name=password]", "admin12345")
    page.click("button[type=submit]")
    page.wait_for_url(B + "/admin", timeout=15000)

def visit(page, path, locale, mode, tag):
    errs = []
    page.on("console", lambda m: m.type == "error" and "caret" not in m.text and errs.append(m.text))
    r = page.goto(B + path, wait_until="networkidle")
    if r and r.status >= 400:
        report["http"].append([path, locale, mode, r.status])
    page.wait_for_timeout(300)
    page.evaluate("document.querySelectorAll('[data-reveal]').forEach(e=>e.dataset.in='1')")
    d = page.evaluate("document.documentElement.dir")
    want = "ltr" if locale == "en" else "rtl"
    store_dir = page.evaluate("(document.querySelector('.sf')||{}).dir || ''")
    if (store_dir or d) != want and not path.startswith(("/s/", "/c/")):
        report["rtl_mismatch"].append([path, locale, d])
    if locale != "ar":
        text = page.evaluate("""() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const out = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim();
          if (t && !n.parentElement.closest('[data-user-content], script, style')) out.push(t); } return out; }""")
        bad = [t for t in text if ARABIC_ONLY.search(t)]
        if bad:
            report["suspect_untranslated"].append([path, locale, bad[:12]])
    ov = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    if ov > 2:
        report["overflow"].append([path, locale, mode, tag, ov])
    name = f"{tag}{path.strip('/').replace('/', '_') or 'home'}_{locale}_{mode}.png"
    page.screenshot(path=f"{OUT}/{name}", full_page=False)
    if errs:
        report["console_errors"].append([path, locale, mode, errs[:3]])

with sync_playwright() as p:
    for locale in LOCALES:
        for mode in MODES:
            c = ctx(p, locale, mode)
            pg = c.new_page()
            for path in PUBLIC:
                visit(pg, path, locale, mode, "d_")
            # product page
            pg.goto(B + "/s/demo")
            href = pg.eval_on_selector("a[href*='/p/']", "a => a.getAttribute('href')")
            visit(pg, href, locale, mode, "d_")
            login_merchant(pg)
            for path in MERCHANT:
                visit(pg, path, locale, mode, "d_")
            login_admin(pg)
            for path in ADMIN:
                visit(pg, path, locale, mode, "d_")
            # one store's detail page (the demo store)
            pg.goto(B + "/admin/stores?q=demo")
            href = pg.eval_on_selector("a[href*='/admin/stores/']:not([href$='/stores'])", "a => a.getAttribute('href')")
            visit(pg, href, locale, mode, "d_")
            c.close()
        # mobile pass in dark only
        c = ctx(p, locale, "dark", mobile=True)
        pg = c.new_page()
        for path in ["/", "/s/demo", "/signup"]:
            visit(pg, path, locale, "dark", "m_")
        login_merchant(pg)
        visit(pg, "/dashboard", locale, "dark", "m_")
        visit(pg, "/dashboard/orders", locale, "dark", "m_")
        visit(pg, "/dashboard/app", locale, "dark", "m_")
        visit(pg, "/dashboard/billing", locale, "dark", "m_")
        visit(pg, "/dashboard/couriers", locale, "dark", "m_")
        c.close()

json.dump(report, open(f"{OUT}/report.json", "w"), ensure_ascii=False, indent=1)
for k, v in report.items():
    print(k, len(v))
