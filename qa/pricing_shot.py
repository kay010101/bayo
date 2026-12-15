# Screenshot the landing pricing section + the marketing card in each locale.
import re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
with sync_playwright() as p:
    b=p.chromium.launch()
    for lang, mode in [("ar","light"),("ckb","dark"),("bad","light"),("en","dark")]:
        c=b.new_context(viewport={"width":1280,"height":900})
        c.add_cookies([{"name":"bayo_lang","value":lang,"url":B},{"name":"bayo_mode","value":mode,"url":B}])
        pg=c.new_page(); pg.goto(B+"/",wait_until="networkidle")
        pg.evaluate("document.querySelectorAll('[data-reveal]').forEach(e=>e.dataset.in='1')"); pg.wait_for_timeout(800)
        pg.locator("#pricing").screenshot(path=f"/tmp/pricing_{lang}.png")
        c.close()
