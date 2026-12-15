# E2E part 3 — platform admin (English UI): login → stores → record payment → suspend/unsuspend → announcement.
# Needs e2e_state.json (the store made by e2e_merchant.py). With --cleanup it also deletes every qa-final-* store
# through the admin "delete store" form.
# Usage: python3 -I qa/e2e_admin.py [base_url] [--cleanup]
import json, re, sys, traceback
from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
B = args[0] if args else "http://localhost:3100"
CLEANUP = "--cleanup" in sys.argv
S = "qa/.shots/e2e"
st = json.load(open("qa/e2e_state.json"))
slug = st["slug"]
results, errs = [], []
cur = {"page": None}


def step(name):
    def wrap(fn):
        try:
            fn(); results.append(["OK", name]); print("OK  ", name)
        except Exception as e:
            results.append(["FAIL", name, str(e)[:300]]); print("FAIL", name, str(e)[:300]); traceback.print_exc(limit=2)
            try:
                cur["page"].screenshot(path=f"{S}/FAIL_admin_{re.sub(r'[^a-z0-9]+', '_', name.lower())}.png", full_page=True)
            except Exception:
                pass
    return wrap


with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1360, "height": 900})
    c.add_cookies([{"name": "bayo_lang", "value": "en", "url": B}, {"name": "bayo_mode", "value": "dark", "url": B}])
    pg = c.new_page(); cur["page"] = pg
    pg.on("console", lambda m: m.type == "error" and errs.append([pg.url, m.text[:200]]))
    pg.on("pageerror", lambda e: errs.append([pg.url, "pageerror " + str(e)[:200]]))
    shopper = b.new_context().new_page()

    @step("admin login")
    def _():
        pg.goto(B + "/admin/login")
        pg.fill("input[name=email]", "admin@bayo.test"); pg.fill("input[name=password]", "admin12345")
        pg.click("button[type=submit]"); pg.wait_for_url(B + "/admin", timeout=15000)

    @step("stores list → open the test store")
    def _():
        pg.goto(B + "/admin/stores?q=" + slug)
        pg.locator(f"a[href*='/admin/stores/']:has-text('{st['name']}'):visible").first.click()
        pg.wait_for_url(re.compile(r"/admin/stores/[0-9a-f-]{36}"))
        st["store_id"] = pg.url.rstrip("/").split("/")[-1]
        pg.screenshot(path=f"{S}/30-admin-store.png", full_page=True)

    @step("record payment (pro, 1 month)")
    def _():
        form = pg.locator("form:has(select[name=plan])")
        form.locator("select[name=plan]").select_option("pro")
        form.locator("input[name=amount]").fill("30000")
        form.locator("input[name=note]").fill("QA payment")
        form.get_by_role("button", name="Record payment and extend").click()
        pg.wait_for_timeout(1500)
        t = pg.locator("main").inner_text()
        assert "30,000" in t and "QA payment" in t, t[:500]
        pg.goto(B + "/admin/payments")
        assert "QA payment" in pg.locator("main").inner_text()
        pg.screenshot(path=f"{S}/31-admin-payments.png", full_page=True)

    @step("suspend → store shows paused, orders refused")
    def _():
        pg.goto(f"{B}/admin/stores/{st['store_id']}")
        form = pg.locator("form:has(input[name=reason])").first
        form.locator("input[name=reason]").fill("QA suspend test")
        form.get_by_role("button", name="Suspend store").click()
        pg.get_by_role("button", name="Yes, suspend it").click()
        pg.wait_for_timeout(1500)
        assert pg.get_by_role("button", name="Turn the store back on").count() == 1
        shopper.goto(f"{B}/s/{slug}"); shopper.wait_for_timeout(300)
        shopper.screenshot(path=f"{S}/32-store-suspended.png")
        assert shopper.locator("a[href*='/p/']").count() == 0, "products still listed while suspended"
        r = shopper.request.post(f"{B}/api/s/{slug}/order", data={"items": []})
        print("   order API while suspended:", r.status)
        assert r.status >= 400

    @step("unsuspend → store open again")
    def _():
        pg.get_by_role("button", name="Turn the store back on").click()
        pg.wait_for_timeout(1500)
        assert pg.get_by_role("button", name="Suspend store").count() >= 1
        shopper.goto(f"{B}/s/{slug}"); shopper.wait_for_timeout(300)
        assert shopper.locator("a[href*='/p/']").count() > 0

    @step("announcement shows on merchant dashboard, then restored")
    def _():
        pg.goto(B + "/admin/settings")
        ta = pg.locator("textarea[name=announcement]")
        old = ta.input_value()
        ta.fill("QA announcement — ignore")
        pg.locator("form:has(textarea[name=announcement]) button[type=submit]").click()
        pg.wait_for_timeout(1200)
        m = b.new_context(); mp = m.new_page()
        mp.goto(B + "/login"); mp.fill("input[name=phone]", st["phone"]); mp.fill("input[name=password]", st["password"])
        mp.click("button[type=submit]"); mp.wait_for_url(re.compile("/dashboard"))
        mp.goto(B + "/dashboard")
        found = mp.locator("text=QA announcement").count() > 0
        m.close()
        pg.goto(B + "/admin/settings")
        pg.locator("textarea[name=announcement]").fill(old)
        pg.locator("form:has(textarea[name=announcement]) button[type=submit]").click()
        pg.wait_for_timeout(1200)
        pg.reload()
        assert pg.locator("textarea[name=announcement]").input_value() == old, "announcement not restored"
        assert found, "announcement not on dashboard"

    if CLEANUP:
        @step("cleanup: delete qa-final-* stores via admin")
        def _():
            pg.goto(B + "/admin/stores?q=qa-final")
            hrefs = list({a.get_attribute("href") for a in pg.locator("a[href*='/admin/stores/']").all()
                          if re.search(r"/admin/stores/[0-9a-f-]{36}", a.get_attribute("href") or "")})
            for h in hrefs:
                pg.goto(B + h)
                s = pg.locator("input[name=confirm]").get_attribute("placeholder")
                if not s.startswith("qa-final-"):
                    continue
                pg.fill("input[name=confirm]", s)
                pg.locator("form:has(input[name=confirm]) button[type=submit]").click()
                pg.wait_for_url(re.compile(r"/admin/stores(\?|$)"), timeout=10000)
                print("   deleted", s)

    b.close()

print(json.dumps({"results": [r for r in results if r[0] != "OK"], "console": errs}, ensure_ascii=False, indent=1))
