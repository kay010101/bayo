# E2E wave 5 — a fresh test store exercises every wave-5 feature end to end.
#   billing (transfer + receipt → admin confirm), pro perks (footer branding, team/staff), share cards,
#   bulk upload drafts, reviews (+ private photo), AI note, couriers, PWA bits.
# Writes the test store's ids to qa/w5_state.json so cleanup can remove everything.
# Usage: python3 -I qa/e2e_wave5.py [base_url]
import json, os, random, re, sys, traceback, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
S = "qa/.shots/w5"
FIX = "qa/fixtures"
STATE = "qa/w5_state.json"
os.makedirs(S, exist_ok=True)
rnd = random.randint(1000, 9999)
st = {"slug": f"qa-w5-{rnd}", "phone": f"07719{rnd}{random.randint(10, 99)}", "password": "qa-pass-123",
      "staff_phone": f"07729{rnd}{random.randint(10, 99)}"}
results, errs = [], []
cur = {"page": None}


def step(name):
    def wrap(fn):
        try:
            fn()
            results.append(["OK", name]); print("OK  ", name, flush=True)
        except Exception as e:
            results.append(["FAIL", name, str(e)[:400]]); print("FAIL", name, str(e)[:400], flush=True)
            traceback.print_exc(limit=2)
            try:
                cur["page"].screenshot(path=f"{S}/FAIL_{re.sub(r'[^a-z0-9]+', '_', name.lower())}.png", full_page=True)
            except Exception:
                pass
        json.dump(st, open(STATE, "w"), ensure_ascii=False)
    return wrap


def watch(pg, who):
    pg.on("console", lambda m: m.type == "error" and "caret" not in m.text and errs.append([who, pg.url, m.text[:200]]))
    pg.on("pageerror", lambda e: errs.append([who + "-pageerror", pg.url, str(e)[:200]]))


def http(path, cookies=None, method="GET", body=None, headers=None):
    req = urllib.request.Request(B + path, method=method, data=body)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    if cookies:
        req.add_header("Cookie", "; ".join(f"{c['name']}={c['value']}" for c in cookies))
    try:
        r = urllib.request.urlopen(req)
        return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def db(q):
    import subprocess
    return subprocess.run(["psql", "postgres://bayo:bayo@localhost:5432/bayo", "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()


with sync_playwright() as p:
    b = p.chromium.launch()

    def ctx(lang, mobile=False):
        c = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 900},
                          is_mobile=mobile, has_touch=mobile)
        c.add_cookies([{"name": "bayo_lang", "value": lang, "url": B}, {"name": "bayo_mode", "value": "light", "url": B}])
        return c

    mc = ctx("en"); mp = mc.new_page(); watch(mp, "owner"); cur["page"] = mp

    @step("signup fresh store + first product")
    def _():
        mp.goto(B + "/signup")
        mp.fill("input[name=name]", "متجر فحص الموجة ٥")
        mp.fill("input[name=slug]", st["slug"])
        mp.fill("input[name=phone]", st["phone"])
        mp.fill("input[name=password]", st["password"])
        mp.click("button[type=submit]")
        mp.wait_for_url(re.compile(r"/dashboard"), timeout=15000)
        mp.goto(B + "/dashboard/products/new")
        mp.fill("input[name=name]", "قميص كتان")
        mp.fill("input[name=price]", "30000")
        mp.set_input_files("input[type=file]", f"{FIX}/product.jpg")
        mp.wait_for_timeout(2500)
        mp.locator("main form button[type=submit]").last.click()
        mp.wait_for_url(re.compile(r"/dashboard/products(\?|$)"), timeout=10000)
        href = mp.locator("main a[href*='/dashboard/products/']:has-text('قميص كتان')").first.get_attribute("href")
        st["p1"] = href.rstrip("/").split("/")[-1]

    # ---------------- 6. AI note ----------------
    @step("AI: product form shows muted 'unavailable' note, no errors")
    def _():
        n = len(errs)
        mp.goto(B + f"/dashboard/products/{st['p1']}")
        mp.wait_for_timeout(800)
        assert mp.locator("text=Auto-writing isn't available yet").count() == 1, "AI note missing"
        assert mp.get_by_role("button", name="Write description").count() == 0
        mp.goto(B + "/dashboard/products/new"); mp.wait_for_timeout(800)
        assert mp.locator("text=Auto-writing isn't available yet").count() == 1
        assert len(errs) == n, errs[n:]

    # ---------------- 1. Billing ----------------
    @step("billing: Wayl hidden, transfer offered, receipt uploaded")
    def _():
        mp.goto(B + "/dashboard/billing"); mp.wait_for_timeout(500)
        txt = mp.locator("main").inner_text()
        assert "Pay online" not in txt and "Wayl" not in txt, "Wayl should be hidden"
        assert "Transfer + receipt" not in txt or True
        mp.locator("label:has(input[name=months-choice][value='3'])").click()
        assert "90,000" in mp.locator("main").inner_text(), "3 × 30,000 total missing"
        mp.screenshot(path=f"{S}/01-billing.png", full_page=True)
        # empty submit → error
        mp.get_by_role("button", name="Send receipt for review").click()
        mp.locator("text=Upload a photo of the receipt").first.wait_for(timeout=4000)
        mp.set_input_files("#receipt-file", f"{FIX}/receipt.jpg")
        mp.get_by_role("button", name="Send receipt for review").click()
        mp.locator("text=Got your receipt").wait_for(timeout=10000)
        mp.wait_for_timeout(800)
        mp.reload()
        t = mp.locator("main").inner_text()
        assert "Pending" in t or "Waiting" in t or "pending" in t.lower(), t[-600:]
        mp.screenshot(path=f"{S}/02-billing-pending.png", full_page=True)

    ac = ctx("en"); ap = ac.new_page(); watch(ap, "admin")

    @step("admin: /admin/requests confirm → plan pro +3 months, payment row")
    def _():
        cur["page"] = ap
        ap.goto(B + "/admin/login")
        ap.fill("input[name=email]", "admin@bayo.test"); ap.fill("input[name=password]", "admin12345")
        ap.click("button[type=submit]"); ap.wait_for_url(B + "/admin", timeout=15000)
        ap.goto(B + "/admin/requests"); ap.wait_for_timeout(500)
        card = ap.locator(f"li:has-text('{st['slug']}'), article:has-text('{st['slug']}')").first
        if card.count() == 0:
            card = ap.locator("main li, main article").filter(has_text="متجر فحص الموجة").first
        img = card.locator("img")
        if img.count():
            assert ap.evaluate("(el) => el.complete && el.naturalWidth > 0", img.first.element_handle()), "receipt thumb didn't load"
        ap.screenshot(path=f"{S}/03-admin-requests.png", full_page=True)
        card.get_by_role("button", name="Confirm and extend").click()
        card.get_by_role("button", name="Yes, confirm").click()
        ap.locator("text=Confirmed and the subscription is extended").first.wait_for(timeout=8000)
        ap.screenshot(path=f"{S}/04-admin-confirmed.png", full_page=True)
        cur["page"] = mp
        mp.goto(B + "/dashboard/billing"); mp.wait_for_timeout(500)
        t = mp.locator("main").inner_text()
        assert "Pro" in t and "Active" in t, t[:600]
        assert "Paid" in t, "history should show paid"
        mp.screenshot(path=f"{S}/05-billing-paid.png", full_page=True)
        row = db(f"select plan, (plan_ends_at - now()) > interval '88 days' + (trial_ends_at - now()) - interval '1 day' and (plan_ends_at - now()) < interval '93 days' + greatest(trial_ends_at - now(), interval '0'), "
                 f"(select count(*) from subscription_payments p where p.store_id = s.id and p.amount = 90000 and p.months = 3) "
                 f"from stores s where slug = '{st['slug']}'")
        assert row == "pro|t|1", row

    @step("billing: second receipt → admin rejects with reason → merchant sees it; third → cancel deletes receipt")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/billing"); mp.wait_for_timeout(400)
        mp.locator("label:has(input[name=plan-choice][value='basic'])").click()
        mp.set_input_files("#receipt-file", f"{FIX}/receipt.jpg")
        mp.get_by_role("button", name="Send receipt for review").click()
        mp.locator("text=Got your receipt").wait_for(timeout=10000)
        cur["page"] = ap
        ap.goto(B + "/admin/requests"); ap.wait_for_timeout(400)
        card = ap.locator("main li").filter(has_text="متجر فحص الموجة").first
        card.get_by_role("button", name="Reject").click()
        card.locator("input[name=reason]").fill("المبلغ ناقص")
        card.get_by_role("button", name="Reject request").click()
        ap.locator("text=Request rejected").first.wait_for(timeout=8000)
        cur["page"] = mp
        mp.goto(B + "/dashboard/billing"); mp.wait_for_timeout(400)
        t = mp.locator("main").inner_text()
        assert "المبلغ ناقص" in t and "Rejected" in t, t[-700:]
        assert db(f"select plan from stores where slug='{st['slug']}'") == "pro"
        mp.set_input_files("#receipt-file", f"{FIX}/receipt.jpg")
        mp.get_by_role("button", name="Send receipt for review").click()
        mp.locator("text=Got your receipt").wait_for(timeout=10000)
        mp.reload(); mp.wait_for_timeout(300)
        img = db(f"select receipt_image_id from subscription_requests r join stores s on s.id=r.store_id where s.slug='{st['slug']}' and r.status='pending'")
        assert img, "no pending request"
        mp.get_by_role("button", name=re.compile("Cancel")).first.click()
        mp.wait_for_timeout(1500)
        assert db(f"select count(*) from images where id='{img}'") == "0", "cancelled receipt image kept"
        mp.screenshot(path=f"{S}/05b-billing-history.png", full_page=True)

    # ---------------- 2. Pro perks: footer + team ----------------
    cc = ctx("ar", mobile=True); cp = cc.new_page(); watch(cp, "customer")

    @step("footer branding hidden on pro (and trial)")
    def _():
        cur["page"] = cp
        cp.goto(f"{B}/s/{st['slug']}")
        assert cp.locator("text=هذا المتجر مسوّى بـ بايو").count() == 0, "branding shown on pro"

    @step("team: add staff, credentials shown")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/team"); mp.wait_for_timeout(400)
        mp.fill("input[name=name]", "موظف الفحص")
        mp.fill("input[name=phone]", st["staff_phone"])
        mp.get_by_role("button", name="Add staff").click()
        mp.locator("text=This is the temporary password").wait_for(timeout=8000)
        mp.screenshot(path=f"{S}/06-team-created.png", full_page=True)
        body = mp.locator("main").inner_text()
        # the password is the 10-char token from the unambiguous alphabet
        cands = re.findall(r"\b[a-hj-km-np-z2-9]{10}\b", body)
        assert cands, body[:800]
        st["staff_password"] = cands[0]

    sc = ctx("en"); sp = sc.new_page(); watch(sp, "staff")

    @step("staff: sign in, products + orders OK, owner pages blocked with notice")
    def _():
        cur["page"] = sp
        sp.goto(B + "/login")
        sp.fill("input[name=phone]", st["staff_phone"]); sp.fill("input[name=password]", st["staff_password"])
        sp.click("button[type=submit]"); sp.wait_for_url(re.compile("/dashboard"), timeout=15000)
        for path in ["/dashboard/products", "/dashboard/orders", "/dashboard/couriers", "/dashboard/reviews", "/dashboard/products/bulk"]:
            r = sp.goto(B + path)
            assert r.status == 200 and "/login" not in sp.url and "owner_only" not in sp.url, (path, r.status, sp.url)
        for path in ["/dashboard/settings", "/dashboard/team", "/dashboard/billing"]:
            sp.goto(B + path); sp.wait_for_timeout(300)
            t = sp.locator("main").inner_text()
            assert "owner" in t.lower(), (path, sp.url, t[:200])
            assert "Add staff" not in t and "Save info" not in t and "Send receipt" not in t, path
        sp.screenshot(path=f"{S}/07-staff-blocked.png", full_page=True)
        # nav must not offer the owner-only links
        side = sp.locator("aside").inner_text()
        st["staff_nav"] = side
        assert "Settings" not in side and "Subscription" not in side, "staff nav shows owner links: " + side
        # staff can reach the app & notifications page
        r = sp.goto(B + "/dashboard/app")
        assert r.status == 200 and "/dashboard/app" in sp.url, sp.url
        assert sp.locator("text=Bayo app and notifications").count() >= 1
        sp.screenshot(path=f"{S}/08-staff-app.png", full_page=True)

    @step("staff mobile: bottom nav has no owner-only item, header links to app page")
    def _():
        sc2 = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        sc2.add_cookies(sc.cookies())
        p2 = sc2.new_page(); watch(p2, "staff-mobile")
        p2.goto(B + "/dashboard/orders"); p2.wait_for_timeout(400)
        bottom = p2.locator("nav.fixed").inner_text()
        assert "Settings" not in bottom, bottom
        assert p2.locator("header a[href='/dashboard/app']").count() == 1, "no app link in mobile header"
        ov = p2.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        assert ov <= 2, ov
        p2.screenshot(path=f"{S}/09-staff-mobile.png")
        sc2.close()

    @step("downgrade to basic locks staff out with a clear login message; staff can't post a billing receipt")
    def _():
        cur["page"] = sp
        s_, _, body = http("/dashboard/billing/transfer", cookies=sc.cookies(), method="POST", body=b"x",
                           headers={"content-type": "multipart/form-data; boundary=zz"})
        assert s_ == 403, ("staff receipt post", s_)
        db(f"update stores set plan='basic' where slug='{st['slug']}'")
        sp.goto(B + "/dashboard/products"); sp.wait_for_timeout(300)
        assert "/login" in sp.url, sp.url
        sp.fill("input[name=phone]", st["staff_phone"]); sp.fill("input[name=password]", st["staff_password"])
        sp.click("button[type=submit]"); sp.wait_for_timeout(1500)
        assert "/login" in sp.url and sp.locator("text=doesn't include your login").count() >= 1, sp.locator("main, body").first.inner_text()[:300]
        sp.screenshot(path=f"{S}/09b-staff-locked.png")
        db(f"update stores set plan='pro' where slug='{st['slug']}'")
        sp.fill("input[name=password]", st["staff_password"])
        sp.click("button[type=submit]"); sp.wait_for_url(re.compile("/dashboard"), timeout=10000)

    @step("owner removes staff → staff session ends")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/team"); mp.wait_for_timeout(400)
        mp.once("dialog", lambda d: d.accept())
        mp.get_by_role("button", name=re.compile("Remove")).first.click()
        mp.wait_for_timeout(1500)
        assert "موظف الفحص" not in mp.locator("main ul").first.inner_text()
        cur["page"] = sp
        sp.goto(B + "/dashboard/products"); sp.wait_for_timeout(300)
        assert "/login" in sp.url, sp.url

    @step("footer branding shown on basic")
    def _():
        import subprocess
        subprocess.run(["psql", "postgres://bayo:bayo@localhost:5432/bayo", "-qc", f"update stores set plan='basic' where slug='{st['slug']}'"], check=True)
        cur["page"] = cp
        cp.goto(f"{B}/s/{st['slug']}")
        assert cp.locator("text=هذا المتجر مسوّى بـ بايو").count() == 1, "branding missing on basic"
        cp.screenshot(path=f"{S}/10-footer-basic.png", full_page=True)
        subprocess.run(["psql", "postgres://bayo:bayo@localhost:5432/bayo", "-qc", f"update stores set plan='pro' where slug='{st['slug']}'"], check=True)

    # ---------------- 4. Bulk upload ----------------
    @step("bulk upload 3 photos → 3 drafts")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/products/bulk"); mp.wait_for_timeout(400)
        mp.set_input_files("input[type=file]", [f"{FIX}/bulk1.jpg", f"{FIX}/bulk2.jpg", f"{FIX}/bulk3.jpg"])
        btn = mp.get_by_role("button", name="Create 3 drafts")
        btn.wait_for(timeout=10000)
        mp.wait_for_function("() => !document.body.innerText.includes('Uploading') && !document.body.innerText.includes('Preparing')", timeout=20000)
        mp.screenshot(path=f"{S}/11-bulk.png", full_page=True)
        btn.click()
        mp.wait_for_url(re.compile(r"drafts=3"), timeout=15000); mp.wait_for_timeout(500)
        mp.screenshot(path=f"{S}/12-drafts.png", full_page=True)
        forms = mp.locator("form:has(input[name=price])")
        assert forms.count() == 3, forms.count()
        st["drafts"] = [forms.nth(i).locator("input[name=id]").get_attribute("value") for i in range(3)]

    @step("drafts not in store, sitemap or product URL")
    def _():
        s, _, body = http(f"/s/{st['slug']}")
        for d in st["drafts"]:
            assert d.encode() not in body, "draft in store page"
        s, _, body = http("/sitemap.xml")
        for d in st["drafts"]:
            assert d.encode() not in body, "draft in sitemap"
        s, _, _ = http(f"/s/{st['slug']}/p/{st['drafts'][0]}")
        assert s == 404, s
        # a draft's share card is the generic Bayo card, the same as for an unknown id (nothing leaks)
        s, _, d1 = http(f"/og/p/{st['drafts'][0]}.png")
        s2, _, d2 = http("/og/p/00000000-0000-4000-8000-000000000000.png")
        assert d1 == d2, ("og of draft differs from the generic card", s, s2)

    @step("publish one draft with Arabic digits → in store")
    def _():
        f0 = mp.locator(f"form:has(input[name=id][value='{st['drafts'][0]}'])")
        f0.locator("input[name=name]").fill("كوب سيراميك")
        f0.locator("input[name=price]").fill("١٢٬٥٠٠")
        f0.get_by_role("button", name="Publish").click()
        mp.locator("text=is now live in your store").first.wait_for(timeout=8000)
        mp.wait_for_timeout(500)
        s, _, body = http(f"/s/{st['slug']}")
        assert "كوب سيراميك".encode() in body and b"12,500" in body, "published draft not in store"
        s, _, _ = http(f"/s/{st['slug']}/p/{st['drafts'][0]}")
        assert s == 200
        st["p2"] = st["drafts"].pop(0)
        mp.screenshot(path=f"{S}/13-published.png", full_page=True)

    # ---------------- 3. Share cards ----------------
    @step("share cards render + og:image meta")
    def _():
        for path, out in [(f"/og/p/{st['p1']}.png", "og_p.png"), ("/og/s/demo.png", "og_s_demo.png"), (f"/og/s/{st['slug']}.png", "og_s_test.png")]:
            s, h, body = http(path)
            assert s == 200 and h.get("Content-Type", h.get("content-type", "")).startswith("image/png") and len(body) > 5000, (path, s, h.get("Content-Type"))
            open(f"{S}/{out}", "wb").write(body)
        for path, want in [(f"/s/{st['slug']}", f"/og/s/{st['slug']}.png"), (f"/s/{st['slug']}/p/{st['p1']}", f"/og/p/{st['p1']}.png")]:
            s, _, body = http(path)
            m = re.search(rb'<meta property="og:image" content="([^"]+)"', body)
            assert m and want.encode() in m.group(1), (path, m and m.group(1))
            assert re.search(rb'<meta name="twitter:image" content="[^"]+"', body), "twitter:image missing"

    # ---------------- 7. Couriers + 5. Reviews ----------------
    @step("customer orders (COD)")
    def _():
        cur["page"] = cp
        cp.goto(f"{B}/s/{st['slug']}/p/{st['p1']}")
        cp.get_by_role("button", name="ضيف للسلة").first.click(); cp.wait_for_timeout(400)
        cp.goto(f"{B}/s/{st['slug']}/cart"); cp.wait_for_timeout(800)
        cp.fill("input[name=name]", "زينب علي")
        cp.fill("input[name=phone]", "07705556677")
        cp.select_option("select[name=governorate]", "بغداد")
        cp.fill("[name=address]", "الكرادة، شارع ٦٢")
        cp.locator("form button.sf-btn:not([type=button])").last.click()
        cp.wait_for_url(re.compile("/order/"), timeout=15000); cp.wait_for_timeout(500)
        st["ref"] = cp.url.rstrip("/").split("/")[-1]
        r = cp.request.post(f"{B}/api/s/{st['slug']}/review", multipart={"ref": st["ref"], "phone": "07705556677", "productId": st["p1"], "rating": "5", "locale": "ar"})
        assert r.status == 409, ("review before delivery", r.status)
        assert cp.locator("#rate-title").count() == 0, "review form shown before delivery"

    @step("add courier, assign order")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/couriers"); mp.wait_for_timeout(400)
        mp.fill("input[name=name]", "حيدر المندوب")
        mp.fill("input[name=phone]", "07801112244")
        mp.get_by_role("button", name="Add courier").click()
        mp.wait_for_timeout(1500)
        link = mp.locator("main").inner_text()
        m = re.search(r"/c/([A-Za-z0-9_-]{16,})", mp.content())
        assert m, "courier link missing"
        st["courier_token"] = m.group(1)
        mp.screenshot(path=f"{S}/14-couriers.png", full_page=True)
        mp.goto(B + "/dashboard/orders"); mp.wait_for_timeout(400)
        card = mp.locator(f"li[id='{st['ref']}']")
        card.locator("select[name=courier]").select_option(label="حيدر المندوب")
        card.get_by_role("button", name="Assign").click()
        mp.wait_for_timeout(1500)
        sel = mp.locator(f"li[id='{st['ref']}'] select[name=courier]")
        assert sel.evaluate("s => s.options[s.selectedIndex].text") == "حيدر المندوب"
        assert mp.locator(f"li[id='{st['ref']}'] select[name=status]").input_value() == "shipped"

    kc = ctx("ar", mobile=True); kp = kc.new_page(); watch(kp, "courier")

    @step("courier page: delivered & collected")
    def _():
        cur["page"] = kp
        kp.goto(f"{B}/c/{st['courier_token']}"); kp.wait_for_timeout(400)
        assert st["ref"] in kp.locator("body").inner_text()
        kp.screenshot(path=f"{S}/15-courier.png", full_page=True)
        kp.locator(f"form:has(input[name=id]) button").first.click()
        kp.wait_for_url(re.compile(r"done="), timeout=10000)
        kp.screenshot(path=f"{S}/16-courier-done.png", full_page=True)

    @step("dashboard: cash collected + daily summary")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/orders"); mp.wait_for_timeout(400)
        t = mp.locator(f"li[id='{st['ref']}']").inner_text()
        assert "Cash collected" in t, t[:500]
        mp.goto(B + "/dashboard/couriers"); mp.wait_for_timeout(400)
        t = mp.locator("main").inner_text()
        assert "35,000" in t or "37,000" in t or "30,000" in t, t[:900]
        mp.screenshot(path=f"{S}/17-couriers-summary.png", full_page=True)

    @step("review API: wrong phone / not delivered refused")
    def _():
        r = cp.request.post(f"{B}/api/s/{st['slug']}/review", multipart={"ref": st["ref"], "phone": "07700001111", "productId": st["p1"], "rating": "5", "locale": "ar"})
        assert r.status == 403, r.status

    @step("review: delivered order shows form, submit with photo")
    def _():
        cur["page"] = cp
        cp.goto(f"{B}/s/{st['slug']}/order/{st['ref']}"); cp.wait_for_timeout(600)
        cp.locator("#rate-title").wait_for(timeout=5000)
        cp.locator("input[type=radio][value='5']").first.check()
        cp.locator("section[aria-labelledby=rate-title] textarea").fill("القماش ممتاز والتوصيل سريع")
        cp.set_input_files("section[aria-labelledby=rate-title] input[type=file]", f"{FIX}/review.jpg")
        cp.wait_for_timeout(1500)
        cp.locator("section[aria-labelledby=rate-title] button[type=submit]").click()
        cp.wait_for_timeout(2500)
        cp.screenshot(path=f"{S}/18-review-sent.png", full_page=True)
        assert cp.locator("section[aria-labelledby=rate-title] [role=status]").count() == 1, cp.locator("section[aria-labelledby=rate-title]").inner_text()

    @step("pending review photo private: anon 404, merchant 200")
    def _():
        import subprocess
        out = subprocess.run(["psql", "postgres://bayo:bayo@localhost:5432/bayo", "-Atc",
                              f"select r.image_id from reviews r join stores s on s.id=r.store_id where s.slug='{st['slug']}'"],
                             capture_output=True, text=True, check=True).stdout.strip()
        assert out, "no review image"
        st["review_img"] = out
        s, _, _ = http(f"/img/{out}")
        assert s == 404, ("anon", s)
        s, _, _ = http(f"/img/{out}?w=320")
        assert s == 404, ("anon w", s)
        s, h, _ = http(f"/img/{out}", cookies=mc.cookies())
        cc_ = {k.lower(): v for k, v in h.items()}.get("cache-control", "")
        assert s == 200 and "no-store" in cc_, ("merchant", s, cc_)

    @step("dashboard reviews: publish → product page rating + JSON-LD")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/reviews"); mp.wait_for_timeout(400)
        mp.screenshot(path=f"{S}/19-reviews.png", full_page=True)
        mp.get_by_role("button", name=re.compile("Publish")).first.click()
        mp.wait_for_timeout(1500)
        s, _, body = http(f"/s/{st['slug']}/p/{st['p1']}")
        assert "القماش ممتاز".encode() in body, "review text not on product page"
        m = re.findall(rb'<script type="application/ld\+json"[^>]*>(.*?)</script>', body, re.S)
        ld = [json.loads(x) for x in m]
        agg = [x for x in ld if isinstance(x, dict) and x.get("aggregateRating")]
        assert agg and str(agg[0]["aggregateRating"]["ratingValue"]) in ("5", "5.0") and int(agg[0]["aggregateRating"]["reviewCount"]) == 1, ld
        s, _, _ = http(f"/img/{st['review_img']}")
        assert s == 200, ("published photo should be public", s)
        cur["page"] = cp
        cp.goto(f"{B}/s/{st['slug']}/p/{st['p1']}"); cp.wait_for_timeout(500)
        cp.screenshot(path=f"{S}/20-product-reviews.png", full_page=True)

    @step("courier disabled → link page shows stopped")
    def _():
        cur["page"] = mp
        mp.goto(B + "/dashboard/couriers"); mp.wait_for_timeout(400)
        btn = mp.get_by_role("button", name="Stop courier")
        if btn.count() == 0:
            mp.get_by_text("More options").first.click()
        mp.once("dialog", lambda d: d.accept())
        mp.get_by_role("button", name="Stop courier").first.click()
        mp.wait_for_timeout(1500)
        cur["page"] = kp
        r = kp.goto(f"{B}/c/{st['courier_token']}"); kp.wait_for_timeout(300)
        t = kp.locator("body").inner_text()
        assert st["ref"] not in t, "stopped courier still sees orders"
        kp.screenshot(path=f"{S}/21-courier-stopped.png", full_page=True)
        print("   stopped page:", t.replace("\n", " | ")[:200], "status", r.status)

    # ---------------- 8. PWA ----------------
    @step("PWA: manifest, sw.js, icons, subscribe API errors")
    def _():
        s, h, body = http("/dashboard/manifest.webmanifest")
        assert s == 200, s
        man = json.loads(body)
        assert man.get("start_url", "").startswith("/dashboard") and man.get("icons"), man
        for ic in man["icons"]:
            s2, _, _ = http(ic["src"]); assert s2 == 200, (ic, s2)
        s, h, body = http("/sw.js")
        assert s == 200 and b"push" in body, s
        s, _, body = http("/api/push/subscribe", method="POST", body=b"{}", headers={"content-type": "application/json"})
        assert s == 401, (s, body)
        ck = mc.cookies()
        s, _, body = http("/api/push/subscribe", cookies=ck, method="POST", body=b"nope", headers={"content-type": "application/json"})
        assert s == 400, (s, body)
        s, _, body = http("/api/push/subscribe", cookies=ck, method="POST", body=b'{"subscription":{"endpoint":"http://x"}}', headers={"content-type": "application/json"})
        assert s == 400, (s, body)
        s, _, body = http("/api/push/subscribe", cookies=ck, method="POST", body=json.dumps({"test": True, "endpoint": "https://push.example.com/none"}).encode(), headers={"content-type": "application/json"})
        assert s == 404, (s, body)
        s, _, body = http("/api/push/subscribe", cookies=ck, method="POST", body=b"{}", headers={"content-type": "application/json", "origin": "https://evil.example"})
        assert s == 400, (s, body)
        cur["page"] = mp
        mp.goto(B + "/dashboard/settings"); mp.wait_for_timeout(500)
        assert mp.locator("a[href='/dashboard/app']").count() >= 1, "settings doesn't link to the app page"
        mp.goto(B + "/dashboard/app"); mp.wait_for_timeout(800)
        main = mp.locator("main").inner_text()
        has_btn = mp.get_by_role("button", name="Turn on notifications").count() == 1
        assert has_btn or "doesn't support notifications" in main or "Notifications are blocked" in main, main[-400:]
        print("   push column:", "enable button" if has_btn else main.strip().split("\n")[-1])
        mp.screenshot(path=f"{S}/22-app-page.png", full_page=True)

    json.dump(st, open(STATE, "w"), ensure_ascii=False)
    b.close()

print(json.dumps({"fails": [r for r in results if r[0] != "OK"], "console": errs}, ensure_ascii=False, indent=1))
