# E2E part 1 — a new merchant: signup → welcome steps → product with options + stock → languages,
# transfer account, coupon. Writes state to qa/e2e_state.json for part 2.
# Usage: python3 -I qa/e2e_merchant.py [base_url]
import json, random, re, sys, traceback
from playwright.sync_api import sync_playwright, expect

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
S = "qa/.shots/e2e"
FIX = "qa/fixtures"
STATE = "qa/e2e_state.json"
rnd = random.randint(1000, 9999)
st = {"slug": f"qa-final-{rnd}", "phone": f"07719{rnd}{random.randint(10,99)}", "password": "qa-pass-123", "name": "متجر فحص نهائي"}
results = []
errs = []


def step(name):
    def wrap(fn):
        try:
            fn()
            results.append(["OK", name])
            print("OK  ", name)
        except Exception as e:
            results.append(["FAIL", name, str(e)[:300]])
            print("FAIL", name, str(e)[:300])
            traceback.print_exc(limit=1)
            try:
                pg.screenshot(path=f"{S}/FAIL_{name.replace(' ', '_')}.png", full_page=True)
            except Exception:
                pass
    return wrap


with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    c.add_cookies([{"name": "bayo_lang", "value": "ar", "url": B}, {"name": "bayo_mode", "value": "light", "url": B}])
    pg = c.new_page()
    pg.on("console", lambda m: m.type == "error" and errs.append(["merchant", pg.url, m.text[:200]]))
    pg.on("pageerror", lambda e: errs.append(["merchant-pageerror", pg.url, str(e)[:200]]))

    @step("signup")
    def _():
        pg.goto(B + "/signup")
        pg.fill("input[name=name]", st["name"])
        pg.fill("input[name=slug]", st["slug"])
        pg.fill("input[name=phone]", st["phone"])
        pg.fill("input[name=password]", st["password"])
        pg.click("button[type=submit]")
        pg.wait_for_url(re.compile(r"/dashboard/welcome"), timeout=15000)
        pg.screenshot(path=f"{S}/01-welcome-look.png", full_page=True)

    @step("welcome: skip look")
    def _():
        pg.get_by_role("button", name="تخطّى").first.click()
        pg.get_by_role("heading", name="ضيف أول منتج").wait_for(timeout=5000)

    @step("welcome: first product with Arabic-digit price")
    def _():
        pg.fill("input[name=name]", "تيشيرت قطن")
        pg.fill("input[name=price]", "٢٥٬٠٠٠")
        pg.set_input_files("input[type=file]", f"{FIX}/product.jpg")
        pg.wait_for_timeout(2500)
        pg.screenshot(path=f"{S}/02-welcome-product.png", full_page=True)
        pg.get_by_role("button", name="ضيف المنتج وكمّل").click()
        pg.get_by_role("heading", name="حط الرابط بالبايو").wait_for(timeout=8000)
        pg.screenshot(path=f"{S}/03-welcome-share.png", full_page=True)

    @step("welcome: finish → dashboard, no checklist link to welcome")
    def _():
        pg.get_by_role("button", name="خلصت، ودّيني للوحة التحكم").click()
        pg.wait_for_url(re.compile(r"/dashboard/?$"), timeout=10000)
        pg.wait_for_timeout(500)
        assert pg.locator("main a[href='/dashboard/welcome']").count() == 0, "checklist still links to welcome after finish"
        pg.screenshot(path=f"{S}/04-dashboard-after-welcome.png", full_page=True)

    @step("product price saved as 25000")
    def _():
        pg.goto(B + "/dashboard/products")
        txt = pg.locator("main").inner_text()
        assert "تيشيرت قطن" in txt, "product missing"
        assert "25,000" in txt, "price not 25,000: " + txt[:300]

    @step("new product with options + stock")
    def _():
        pg.goto(B + "/dashboard/products/new")
        pg.fill("input[name=name]", "حذاء رياضي")
        pg.fill("input[name=price]", "40000")
        pg.fill("input[name=compare_price]", "٥٠٠٠٠")
        pg.fill("input[name=category]", "أحذية")
        pg.get_by_role("button", name=re.compile(r"المقاس")).first.click()
        # the size preset row: edit its values to 41, 42, 43
        pg.locator("label:has-text('القيم') input").first.fill("41، 42، 43")
        pg.check("input[name=track_stock]")
        pg.fill("input[name=stock]", "٣")
        # Refused save (no photo yet) must keep everything typed.
        pg.get_by_role("button", name=re.compile("ضيف المنتج|احفظ")).last.click()
        pg.locator("[role=alert]").first.wait_for(timeout=8000)
        pg.wait_for_timeout(400)
        assert pg.input_value("input[name=name]") == "حذاء رياضي", "name lost after refused save"
        assert pg.input_value("input[name=price]") == "40000", "price lost after refused save"
        assert pg.is_checked("input[name=track_stock]"), "stock toggle lost after refused save"
        pg.set_input_files("input[type=file]", f"{FIX}/product.jpg")
        pg.wait_for_timeout(2500)
        pg.screenshot(path=f"{S}/05-product-form.png", full_page=True)
        pg.get_by_role("button", name=re.compile("ضيف المنتج|احفظ")).last.click()
        pg.wait_for_url(re.compile(r"/dashboard/products(\?|$)"), timeout=10000)
        pg.wait_for_timeout(500)
        pg.screenshot(path=f"{S}/06-products.png", full_page=True)
        href = pg.locator("main a[href*='/dashboard/products/']:has-text('حذاء رياضي')").first.get_attribute("href")
        st["shoe"] = href.rstrip("/").split("/")[-1]

    @step("settings: add Kurdish (Sorani) to store languages")
    def _():
        pg.goto(B + "/dashboard/settings")
        box = pg.locator("input[name=languages][value=ckb]")
        box.check()
        form = pg.locator("form:has(input[name=languages][value=ckb])")
        form.locator("button[type=submit]").click()
        pg.wait_for_timeout(1500)
        pg.reload()
        assert pg.locator("input[name=languages][value=ckb]").is_checked(), "ckb not saved"

    @step("settings: enable transfer with a ZainCash account")
    def _():
        pg.goto(B + "/dashboard/settings")
        pg.check("input[name=transfer_enabled]")
        pg.select_option("select[name=t_kind] >> nth=0", "zaincash")
        pg.fill("input[name=t_name] >> nth=0", "علي حسين")
        pg.fill("input[name=t_number] >> nth=0", "0780 123 4567")
        form = pg.locator("form:has(input[name=transfer_enabled])")
        form.locator("button[type=submit]").click()
        pg.wait_for_timeout(1500)
        pg.screenshot(path=f"{S}/07-settings-payments.png", full_page=True)
        pg.reload()
        assert pg.locator("input[name=transfer_enabled]").is_checked(), "transfer not saved"
        assert pg.locator("input[name=t_number] >> nth=0").input_value().replace(" ", "") in ("07801234567", "9647801234567", "07801234567"), pg.locator("input[name=t_number] >> nth=0").input_value()

    @step("coupon QA10 (10%)")
    def _():
        pg.goto(B + "/dashboard/coupons")
        pg.fill("input[name=code]", "qa10")
        pg.locator("input[name=value]").fill("١٠")
        pg.locator("form:has(input[name=code]) button[type=submit]").first.click()
        pg.wait_for_timeout(1500)
        assert pg.locator("text=QA10").count() > 0, "coupon not listed"
        pg.screenshot(path=f"{S}/08-coupons.png", full_page=True)

    json.dump(st, open(STATE, "w"), ensure_ascii=False)
    b.close()

print(json.dumps({"results": results, "console": errs}, ensure_ascii=False, indent=1))
