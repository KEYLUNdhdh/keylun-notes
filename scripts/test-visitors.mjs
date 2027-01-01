import assert from "node:assert/strict";
import { watchVisits } from "../src/scripts/visits.js";
import { dayNumber, midnight } from "../workers/visit-cookies.js";
import { onRequest } from "../functions/visit.js";
import { updateMetrics } from "../workers/visitors.js";
import { DatabaseSync } from "node:sqlite";

async function testRollover() {
    const db = new DatabaseSync(":memory:");
    try {
        let alarm;
        const storage = {
            sql: { exec(query, ...params) {
                const rows = db.prepare(query).all(...params);
                return { toArray: () => rows };
            } },
            getAlarm: () => alarm, setAlarm: time => { alarm = time; },
        };
        const day = dayNumber(Date.now()), end = midnight(day);
        const entry = { ...payload, id: "anonymous-fixture", day, country: "CN" };
        await updateMetrics(storage, "view", entry, end - 1);
        assert.equal(alarm, end);
        await updateMetrics(storage, "rollover", null, end);
        const report = await updateMetrics(storage, "report", null, end);
        assert.deepEqual(report.days.map(d => d.visitors), [1, 0]);
        assert.equal(db.prepare("SELECT count(*) n FROM browsers").get().n, 0);
        assert.equal(db.prepare("SELECT count(*) n FROM views").get().n, 0);
        assert(!JSON.stringify(report).includes(entry.id));
        assert.equal((await updateMetrics(storage, "report", null, midnight(day+28))).days.length, 2);
        assert.equal((await updateMetrics(storage, "report", null, midnight(day+29))).days.length, 1);
    } finally { db.close(); }
}

const base = "https://keylun.top";
const headers = { "User-Agent": "Mozilla/5.0 Chrome/120.0", Origin: base,
    "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" };
const payload = { path: "/posts/test/", title: "测试文章", source: "www.google.com" };

export async function testVisitors({ request, mf, session, opened }) {
    await testRollover();
    const end = midnight(dayNumber(Date.now()));
    assert.equal(dayNumber(end), dayNumber(end - 1) + 1);
    const hooks = {}, sent = [];
    const browser = { location: { origin: base, pathname: "/" }, navigator: { webdriver: true },
        referrer: "https://example.org/secret?q=abc", visibilityState: "hidden",
        fetch: async (_, opts) => sent.push(JSON.parse(opts.body)),
        addEventListener: (name, fn) => { hooks[name] = fn; } };
    watchVisits(browser, browser);
    assert.deepEqual(hooks, {});
    browser.navigator.webdriver = false;
    watchVisits(browser, browser);
    hooks.wheel({ isTrusted: true });
    browser.visibilityState = "visible";
    hooks.keydown({ isTrusted: false });
    assert.equal(sent.length, 0);
    hooks.pointerdown({ isTrusted: true });
    hooks.wheel({ isTrusted: true });
    browser.location.pathname = "/about/";
    hooks["swup:contentReplaced"]();
    hooks.touchstart({ isTrusted: true });
    assert.deepEqual(sent.map(v => [v.path, v.source]), [["/", "example.org"], ["/about/", ""]]);

    const api = "/api/visitors";
    const read = async () => {
        const r = await request(api, session);
        assert.equal(r.status, 200);
        assert.match(r.headers.get("cache-control"), /no-store/);
        const raw = await r.text();
        assert(!raw.includes("kn-day") && !raw.includes("browser") && !raw.includes("User-Agent"));
        return JSON.parse(raw).days.at(-1);
    };
    const send = (custom = {}, body = payload) => mf.dispatchFetch(base + "/visit", {
        method: "POST", headers: { ...headers, ...custom }, body: JSON.stringify(body),
    });
    const owner = opened.headers.getSetCookie().find(v => v.startsWith("__Secure-kn-skip="));
    assert.match(owner, /Domain=keylun.top; Path=\/; Secure; HttpOnly/);
    assert.equal((await request(api)).status, 401);
    assert.equal((await request(api, owner.split(";")[0])).status, 401);
    assert.equal((await request(api, session, "POST")).status, 405);
    assert.equal((await mf.dispatchFetch(base + "/visit")).status, 405);
    assert.equal((await send({ Origin: "https://other.test" })).status, 403);
    assert.equal((await send({}, { path: "/me/" })).status, 400);
    assert.equal((await send({}, { path: "/", title: "a".repeat(4096) })).status, 400);
    const chunked = new Request(base + "/visit", { method: "POST", headers, body: JSON.stringify(payload) });
    assert(!chunked.headers.has("Content-Length"));
    const fixture = { SPACE: { fetch: async () => new Response(null, { status: 204 }) } };
    assert.equal((await onRequest({ request: chunked, env: fixture })).status, 204);
    for (const h of [{ Cookie: owner }, { "User-Agent": "Mozilla/5.0 HeadlessChrome/123" },
        { "User-Agent": "Mozilla/5.0 Googlebot" }, { DNT: "1" }, { "Sec-GPC": "1" }, { "Sec-Purpose": "prefetch" }]) {
        assert.equal((await send(h)).status, 204);
    }
    for (const botManagement of [{ score: 3 }, { verifiedBot: true }]) {
        const r = await onRequest({ request: { url: base + "/visit", method: "POST", headers: new Headers(headers), cf: { botManagement } } });
        assert.equal(r.status, 204);
    }
    assert.equal((await read()).views, 0);
    const first = await send();
    assert.equal(first.status, 204);
    const cookie = first.headers.get("set-cookie").split(";")[0];
    assert.equal((await send({ Cookie: cookie }, { ...payload, source: "" })).status, 204);
    const counted = await read();
    assert.equal(counted.visitors, 1);
    assert.equal(counted.views, 2);
    assert.deepEqual(counted.sources, [{ label: "google.com", n: 1 }]);
    assert.equal(counted.posts[0].n, 2);
    await send();
    assert.equal((await read()).visitors, 2);
    assert.equal((await request("/", session + "; " + cookie)).status, 200);
    const cleaned = await read();
    assert.equal(cleaned.visitors, 1);
    assert.equal(cleaned.views, 1);
    console.log("Visitors: first touch, browser deduplication, owner reconciliation, bot filters and access checks passed.");
}
