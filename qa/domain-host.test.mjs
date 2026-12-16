// Unit tests for custom-domain host rules (src/lib/store-url/host.ts) and the DNS check (domain-dns.ts, fake resolvers).
// Run: node --experimental-strip-types --test qa/domain-host.test.mjs   (Node 22+, no server or database needed)
import { test } from "node:test";
import assert from "node:assert/strict";

const host = await import("../src/lib/store-url/host.ts");
const { classifyHost, normalizeDomain, pairHost, dnsName, isApex, storeRewritePath, apexOf } = host;

const cfg = { appHosts: ["bayo-iq.netlify.app"], root: undefined };

test("normalizeDomain keeps the merchant's www/apex choice and strips scheme, path, port-less junk", () => {
  assert.deepEqual(normalizeDomain("https://WWW.MyStore.com/shop?x=1"), { host: "www.mystore.com" });
  assert.deepEqual(normalizeDomain("mystore.com."), { host: "mystore.com" });
  assert.deepEqual(normalizeDomain("  shop.mystore.iq "), { host: "shop.mystore.iq" });
  assert.deepEqual(normalizeDomain("mystore.com.iq"), { host: "mystore.com.iq" });
  assert.deepEqual(normalizeDomain("متجري.com"), { host: "xn--pgbep1f2a.com" });
  assert.deepEqual(normalizeDomain(""), { error: "empty" });
  for (const bad of ["mystore", "http://1.2.3.4", "my store.com", "-x.com", "x.123", "user:pw@x.com", "x.com:8080", "com.iq"])
    assert.deepEqual(normalizeDomain(bad), { error: "invalid" }, bad);
  for (const ours of ["bayo-iq.netlify.app", "foo.netlify.app", "localhost"])
    assert.ok("error" in normalizeDomain(ours), ours);
  assert.deepEqual(normalizeDomain("www.bayo.iq", ["bayo.iq"]), { error: "reserved" });
  assert.deepEqual(normalizeDomain("demo.bayo.iq", ["bayo.iq"]), { error: "reserved" });
  assert.deepEqual(normalizeDomain("notbayo.iq", ["bayo.iq"]), { host: "notbayo.iq" });
});

test("apex / pair / dns name", () => {
  assert.equal(apexOf("www.mystore.com"), "mystore.com");
  assert.equal(apexOf("shop.mystore.com.iq"), "mystore.com.iq");
  assert.equal(isApex("mystore.com"), true);
  assert.equal(isApex("www.mystore.com"), false);
  assert.equal(pairHost("www.mystore.com"), "mystore.com");
  assert.equal(pairHost("mystore.com"), "www.mystore.com");
  assert.equal(pairHost("mystore.com.iq"), "www.mystore.com.iq");
  assert.equal(pairHost("shop.mystore.com"), null);
  assert.equal(pairHost("www.shop.mystore.com"), null);
  assert.equal(dnsName("mystore.com"), "@");
  assert.equal(dnsName("www.mystore.com"), "www");
  assert.equal(dnsName("shop.mystore.com.iq"), "shop");
});

test("classifyHost: app, previews, localhost, IPs, ROOT subdomains, custom", () => {
  assert.deepEqual(classifyHost("bayo-iq.netlify.app", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("BAYO-IQ.netlify.app:443", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("deploy-preview-12--bayo-iq.netlify.app", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("localhost:3000", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("127.0.0.1:3100", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("[::1]:3000", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("", cfg), { kind: "app" });
  assert.deepEqual(classifyHost("www.mystore.com", cfg), { kind: "custom", host: "www.mystore.com" });
  assert.deepEqual(classifyHost("WWW.MyStore.com.", cfg), { kind: "custom", host: "www.mystore.com" });
  // No APP_URL configured: custom domains are off.
  assert.deepEqual(classifyHost("www.mystore.com", { appHosts: [] }), { kind: "app" });
  const rooted = { appHosts: ["bayo.iq"], root: "bayo.iq" };
  assert.deepEqual(classifyHost("bayo.iq", rooted), { kind: "app" });
  assert.deepEqual(classifyHost("www.bayo.iq", rooted), { kind: "app" });
  assert.deepEqual(classifyHost("demo.bayo.iq", rooted), { kind: "sub", slug: "demo" });
  assert.deepEqual(classifyHost("admin.bayo.iq", rooted), { kind: "app" });
  assert.deepEqual(classifyHost("a.b.bayo.iq", rooted), { kind: "app" });
  assert.deepEqual(classifyHost("shop.example.com", rooted), { kind: "custom", host: "shop.example.com" });
});

test("storeRewritePath: root and store pages rewrite, shared paths and the store's own /s links pass", () => {
  assert.equal(storeRewritePath("/", "demo"), "/s/demo");
  assert.equal(storeRewritePath("/p/123", "demo"), "/s/demo/p/123");
  assert.equal(storeRewritePath("/cart", "demo"), "/s/demo/cart");
  assert.equal(storeRewritePath("/track", "demo"), "/s/demo/track");
  assert.equal(storeRewritePath("/s/demo", "demo"), null);
  assert.equal(storeRewritePath("/s/demo/p/1", "demo"), null);
  assert.equal(storeRewritePath("/s/demox", "demo"), "/s/demo/s/demox");
  assert.equal(storeRewritePath("/s/other/p/1", "demo"), "/s/demo/s/other/p/1");
  for (const p of ["/api/s/demo/order", "/img/abc", "/og/s/demo.png", "/c/tok", "/icons/icon-192.png", "/robots.txt", "/sitemap.xml"])
    assert.equal(storeRewritePath(p, "demo"), null, p);
  assert.equal(storeRewritePath("/dashboard", "demo"), "/s/demo/dashboard");
});

test("checkDns with fake resolvers", async () => {
  process.env.NETLIFY_SITE_DOMAIN = "bayo-iq.netlify.app";
  const { checkDns } = await import("../src/app/dashboard/settings/domain-dns.ts");
  const err = (code) => Object.assign(new Error(code), { code });
  const fake = (zone) => ({
    async resolveCname(h) { if (zone[h]?.CNAME) return zone[h].CNAME; throw err("ENODATA"); },
    async resolve4(h) { if (zone[h]?.A) return zone[h].A; throw err("ENOTFOUND"); },
    async resolve6(h) { if (zone[h]?.AAAA) return zone[h].AAAA; throw err("ENODATA"); },
  });
  const netlify = {
    "apex-loadbalancer.netlify.com": { A: ["75.2.60.5"] },
    "bayo-iq.netlify.app": { A: ["3.1.1.1"], AAAA: ["2600::1"] },
  };
  const z = (extra) => [fake({ ...netlify, ...extra })];
  assert.deepEqual(await checkDns("www.a.com", z({ "www.a.com": { CNAME: ["bayo-iq.netlify.app."], A: ["3.1.1.1"] } })), { ok: true, via: "cname" });
  assert.deepEqual(await checkDns("a.com", z({ "a.com": { A: ["75.2.60.5"] } })), { ok: true, via: "a" });
  assert.deepEqual(await checkDns("www.a.com", z({ "www.a.com": { CNAME: ["other.netlify.app"] } })), { ok: false, problem: "wrong", found: ["other.netlify.app"] });
  assert.deepEqual(await checkDns("a.com", z({ "a.com": { A: ["75.2.60.5", "9.9.9.9"] } })), { ok: false, problem: "wrong", found: ["75.2.60.5", "9.9.9.9"] });
  assert.deepEqual(await checkDns("a.com", z({})), { ok: false, problem: "none", found: [] });
  assert.deepEqual(await checkDns("a.com", z({ "a.com": { A: ["75.2.60.5"], AAAA: ["2a00::9"] } })), { ok: false, problem: "aaaa", found: ["2a00::9"] });
  // First resolver times out, the second answers.
  const down = { async resolveCname() { throw err("ETIMEOUT"); }, async resolve4() { throw err("ETIMEOUT"); }, async resolve6() { throw err("ETIMEOUT"); } };
  assert.deepEqual(await checkDns("a.com", [down, fake({ ...netlify, "a.com": { A: ["75.2.60.5"] } })]), { ok: true, via: "a" });
  assert.deepEqual(await checkDns("a.com", [down]), { ok: false, problem: "lookup", found: [] });
});
