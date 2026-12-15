# E2E part 2 — needs e2e_state.json from e2e_merchant.py.
# Customer (Kurdish storefront) → cart → COD checkout with coupon + landmark → order timeline;
# merchant: status change → timeline updates → print labels → CSV export → mark fake + block → blocked can't order.
# Transfer: order by transfer → receipt upload → merchant sees thumbnail → confirm paid → customer sees paid.
# Analytics: fresh visitor contexts → dashboard shows visits.
# Usage: python3 -I qa/e2e_orders.py [base_url]
import json, re, sys, traceback
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
S = "qa/.shots/e2e"
FIX = "qa/fixtures"
st = json.load(open("qa/e2e_state.json"))
slug = st["slug"]
results, errs = [], []
cur = {"page": None}


def step(name):
    def wrap(fn):
        try:
            fn()
            results.append(["OK", name]); print("OK  ", name)
        except Exception as e:
            results.append(["FAIL", name, str(e)[:300]]); print("FAIL", name, str(e)[:300])
            traceback.print_exc(limit=2)
            try:
                cur["page"].screenshot(path=f"{S}/FAIL_{re.sub(r'[^a-z0-9]+', '_', name.lower())}.png", full_page=True)
            except Exception:
                pass
    return wrap


def watch(pg, who):
    pg.on("console", lambda m: m.type == "error" and "caret" not in m.text and errs.append([who, pg.url, m.text[:200]]))
    pg.on("pageerror", lambda e: errs.append([who + "-pageerror", pg.url, str(e)[:200]]))


with sync_playwright() as p:
    b = p.chromium.launch()

    def ctx(lang, mobile=False):
        c = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 900},
                          accept_downloads=True, is_mobile=mobile, has_touch=mobile)
        c.add_cookies([{"name": "bayo_lang", "value": lang, "url": B}, {"name": "bayo_mode", "value": "light", "url": B}])
        return c

    # merchant
    mc = ctx("ar"); mp = mc.new_page(); watch(mp, "merchant")
    mp.goto(B + "/login"); mp.fill("input[name=phone]", st["phone"]); mp.fill("input[name=password]", st["password"])
    mp.click("button[type=submit]"); mp.wait_for_url(re.compile("/dashboard"))

    # customer in Kurdish on a phone
    cc = ctx("ckb", mobile=True); cp = cc.new_page(); watch(cp, "customer")
    cur["page"] = cp

    @step("storefront renders in Kurdish (rtl, Sorani UI)")
    def _():
        cp.goto(f"{B}/s/{slug}")
        assert cp.evaluate("(document.querySelector('.sf')||document.documentElement).dir") == "rtl"
        assert cp.locator("text=حذاء رياضي").count() > 0
        cp.screenshot(path=f"{S}/10-store-ckb.png")

    @step("product page: pick size, add 2 to cart (stock 3)")
    def _():
        cp.goto(f"{B}/s/{slug}/p/{st['shoe']}")
        cp.wait_for_timeout(500)
        cp.screenshot(path=f"{S}/11-product-ckb.png", full_page=True)
        cp.locator("label.sf-opt:has-text('42')").first.click()
        cp.get_by_role("button", name="ژمارە زیاد بکە").first.click()
        cp.get_by_role("button", name="بیخە سەبەتەوە").first.click()
        cp.wait_for_timeout(600)

    @step("checkout COD with coupon + landmark")
    def _():
        cp.goto(f"{B}/s/{slug}/cart"); cp.wait_for_timeout(800)
        cp.fill("input[name=name]", "هێمن کەریم")
        cp.fill("input[name=phone]", "٠٧٥٠ ١١١ ٢٢٣٣")
        cp.select_option("select[name=governorate]", "أربيل")
        cp.fill("[name=address]", "شەقامی ٦٠ مەتری")
        cp.fill("[name=landmark]", "نزیک مزگەوتی جەلیل خەیات")
        cp.get_by_role("button", name="کۆدی داشکاندنت هەیە؟").click()
        cp.fill("input[name=coupon]", "qa١٠")
        cp.screenshot(path=f"{S}/12-checkout-ckb.png", full_page=True)
        cp.locator("form button.sf-btn:not([type=button])").last.click()
        cp.wait_for_url(re.compile("/order/"), timeout=15000); cp.wait_for_timeout(800)
        st["ref1"] = cp.url.rstrip("/").split("/")[-1]
        cp.screenshot(path=f"{S}/13-order-ckb.png", full_page=True)
        body = cp.locator("body").inner_text()
        assert "QA10" in body, "coupon not on order page"
        # 2 × 40,000 = 80,000 − 10% = 72,000 + Erbil 7,000 = 79,000
        assert "79,000" in body, "total not 79,000"
        cur_step = cp.locator("ol li[aria-current=step]").inner_text()
        assert "نوێ" in cur_step, cur_step

    @step("stock went 3 → 1")
    def _():
        mp.goto(B + "/dashboard/products")
        row = mp.locator("main li:has-text('حذاء رياضي'), main article:has-text('حذاء رياضي'), main div.panel:has-text('حذاء رياضي')").first
        t = row.inner_text()
        assert re.search(r"(^|\D)1(\D|$)", t), t[:200]

    cur["page"] = mp

    @step("merchant sees order with landmark + coupon, sets status 'shipped'")
    def _():
        mp.goto(B + "/dashboard/orders"); mp.wait_for_timeout(500)
        card = mp.locator(f"li[id='{st['ref1']}']")
        t = card.inner_text()
        assert "نزیک مزگەوتی" in t and "QA10" in t, t[:400]
        card.locator("select[name=status]").select_option("shipped")
        card.get_by_role("button", name="حدّث الحالة").click()
        mp.wait_for_timeout(1500)
        assert mp.locator(f"li[id='{st['ref1']}'] select[name=status]").input_value() == "shipped"
        mp.screenshot(path=f"{S}/14-orders.png", full_page=True)

    cur["page"] = cp

    @step("customer timeline shows 'shipped' as current")
    def _():
        cp.reload(); cp.wait_for_timeout(500)
        cur_step = cp.locator("ol li[aria-current=step]").inner_text()
        assert "لە ڕێگایە" in cur_step, cur_step
        assert cp.locator("ol li time").count() >= 2
        cp.screenshot(path=f"{S}/15-order-shipped-ckb.png", full_page=True)

    cur["page"] = mp

    @step("print labels page renders")
    def _():
        oid = mp.locator(f"li[id='{st['ref1']}'] input[name=id]").first.get_attribute("value")
        st["oid1"] = oid
        r = mp.goto(f"{B}/dashboard/orders/print?ids={oid}")
        assert r.status == 200
        t = mp.locator("body").inner_text()
        assert st["ref1"] in t and "هێمن کەریم" in t, t[:300]
        mp.screenshot(path=f"{S}/16-print.png", full_page=True)

    @step("CSV export (BOM + order row)")
    def _():
        mp.goto(B + "/dashboard/orders")
        with mp.expect_download() as d:
            mp.click("a[href*='/dashboard/orders/export']")
        data = open(d.value.path(), "rb").read()
        assert data[:3] == b"\xef\xbb\xbf", "no BOM"
        assert st["ref1"].encode() in data and "هێمن".encode() in data

    @step("mark fake + block")
    def _():
        mp.goto(B + "/dashboard/orders"); mp.wait_for_timeout(400)
        card = mp.locator(f"li[id='{st['ref1']}']")
        card.locator("summary").click()
        card.locator("form:has(input[name=block]) button").click()
        mp.wait_for_timeout(1500)
        t = mp.locator(f"li[id='{st['ref1']}']").inner_text()
        assert "طلب وهمي" in t and "رقم محظور" in t, t[:400]
        mp.goto(B + "/dashboard/orders/blocked")
        assert "0750 111 2233" in mp.locator("main").inner_text() or "07501112233" in mp.locator("main").inner_text()
        mp.screenshot(path=f"{S}/17-blocked.png", full_page=True)

    cur["page"] = cp

    @step("blocked number can't order")
    def _():
        cp.goto(f"{B}/s/{slug}/p/{st['shoe']}")
        cp.locator("button:not([aria-busy=true])", has_text="بیخە سەبەتەوە").first.wait_for()  # buttons wait for hydration now
        cp.locator("label.sf-opt:has-text('41')").first.click()
        cp.get_by_role("button", name="بیخە سەبەتەوە").first.click(); cp.wait_for_timeout(400)
        cp.goto(f"{B}/s/{slug}/cart"); cp.wait_for_timeout(800)
        # details remembered from the last order
        assert cp.input_value("input[name=name]") == "هێمن کەریم"
        cp.locator("form button.sf-btn:not([type=button])").last.click()
        cp.locator("[role=alert]").first.wait_for(timeout=8000)
        assert "/order/" not in cp.url
        cp.screenshot(path=f"{S}/18-blocked-checkout.png", full_page=True)
        print("   blocked message:", cp.locator("[role=alert]").first.inner_text())

    # ---- transfer flow: a different customer (desktop; the store offers ar + ckb, so an "en" cookie falls back to ar)
    tc = ctx("en"); tp = tc.new_page(); watch(tp, "transfer-customer")
    cur["page"] = tp

    @step("transfer order")
    def _():
        tp.goto(f"{B}/s/{slug}")
        tp.locator("a[href*='/p/']:has-text('تيشيرت قطن')").first.click()
        tp.wait_for_url(re.compile("/p/"))
        tp.get_by_role("button", name="ضيف للسلة").first.click(); tp.wait_for_timeout(400)
        tp.goto(f"{B}/s/{slug}/cart"); tp.wait_for_timeout(800)
        tp.fill("input[name=name]", "Sara Ahmed")
        tp.fill("input[name=phone]", "07809998877")
        tp.select_option("select[name=governorate]", "بغداد")
        tp.fill("[name=address]", "Mansour, 14th Ramadan St")
        tp.check("input[name=method] >> nth=-1")
        tp.screenshot(path=f"{S}/20-checkout-transfer.png", full_page=True)
        tp.locator("form button.sf-btn:not([type=button])").last.click()
        tp.wait_for_url(re.compile("/order/"), timeout=15000); tp.wait_for_timeout(800)
        st["ref2"] = tp.url.rstrip("/").split("/")[-1]
        t = tp.locator("body").inner_text()
        assert "0780 123 4567" in t or "07801234567" in t, "account number not shown"
        assert "30,000" in t, "total 25,000 + 5,000 not shown"
        tp.screenshot(path=f"{S}/21-order-transfer.png", full_page=True)

    @step("upload receipt on order page")
    def _():
        tp.set_input_files("section[aria-labelledby=transfer-title] input[type=file]", f"{FIX}/receipt.jpg")
        tp.wait_for_timeout(3500)
        t = tp.locator("section[aria-labelledby=transfer-title]").inner_text()
        tp.screenshot(path=f"{S}/22-receipt-uploaded.png", full_page=True)
        assert "غيّر صورة الوصل" in t and "وصلنا الوصل" in t, t[:300]

    cur["page"] = mp

    @step("merchant sees receipt thumbnail, confirms paid")
    def _():
        mp.goto(B + "/dashboard/orders"); mp.wait_for_timeout(600)
        card = mp.locator(f"li[id='{st['ref2']}']")
        img = card.locator("img[src*='/dashboard/orders/receipt/']")
        assert img.count() == 1, "no receipt thumbnail"
        ok = mp.evaluate("(el) => el.complete && el.naturalWidth > 0", img.element_handle())
        assert ok, "thumbnail did not load"
        mp.screenshot(path=f"{S}/23-orders-transfer.png", full_page=True)
        card.locator("form:has(input[name=to][value=paid]) button").click()
        mp.wait_for_timeout(1500)
        print("   payment line:", mp.locator(f"li[id='{st['ref2']}'] dl").inner_text().replace("\n", " | ")[:200])

    cur["page"] = tp

    @step("customer sees paid")
    def _():
        tp.reload(); tp.wait_for_timeout(500)
        t = tp.locator("section[aria-labelledby=transfer-title]").inner_text()
        print("   customer transfer box:", t.replace("\n", " | ")[:200])
        assert "المتجر أكّد استلام المبلغ" in t, t[:300]
        tp.screenshot(path=f"{S}/24-order-paid.png", full_page=True)

    # ---- analytics: fresh visitors
    cur["page"] = mp

    @step("analytics: fresh visitors show in dashboard visits")
    def _():
        for i in range(3):
            # A normal phone browser: the beacon ignores headless/webdriver clients on purpose.
            v = b.new_context(user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1")
            v.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => false})")
            vp = v.new_page()
            vp.goto(f"{B}/s/{slug}"); vp.wait_for_timeout(1200)
            vp.goto(f"{B}/s/{slug}/p/{st['shoe']}"); vp.wait_for_timeout(1200)
            v.close()
        mp.goto(B + "/dashboard?period=7"); mp.wait_for_timeout(500)
        tiles = mp.locator("[role=group]").first.inner_text()
        print("   tiles:", tiles.replace("\n", " | "))
        visits = int(re.search(r"\d+", tiles.split("\n")[1]).group())
        assert visits >= 3, visits
        top = mp.locator("table").first.inner_text()
        print("   top products:", top.replace("\n", " | ")[:200])
        mp.screenshot(path=f"{S}/25-dashboard-analytics.png", full_page=True)

    json.dump(st, open("qa/e2e_state.json", "w"), ensure_ascii=False)
    b.close()

print(json.dumps({"results": [r for r in results if r[0] != "OK"], "console": errs}, ensure_ascii=False, indent=1))
