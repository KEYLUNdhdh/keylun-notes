// Anonymous checks only. Require --github after the owner has completed the first sign-in.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const origin = "https://me.keylun.top";
const old = "https://keylun.top/me/";
const normalize = value => value.replace(/\r\n?/g, "\n");
const request = (url, options = {}) => fetch(url, {
    ...options, redirect: "manual",
});
function checkHeaders(r) {
    const cache = r.headers.get("cache-control") || "";
    assert(cache.includes("private") && cache.includes("no-store") && cache.includes("no-transform"));
    assert(r.headers.get("x-robots-tag")?.includes("noindex"));
}
function checkHash(r, html, tag) {
    const [block, extra] = html.split(`<${tag}>`).slice(1);
    assert(block && !extra, `Expected one inline ${tag}`);
    const hash = createHash("sha256").update(block.split(`</${tag}>`)[0]).digest("base64");
    const policy = r.headers.get("content-security-policy") || "";
    assert(policy.split(";").some(part => part.trim() === `${tag}-src 'sha256-${hash}'`));
}
const entry = await request(origin + "/");
assert.equal(entry.status, 200);
checkHeaders(entry);
const home = normalize(await entry.text());
assert(!/<dl\b|<script\b|type="password"|id="(?:tasks|calendar|visitors)"|href="#(?:calendar|visitors)"/i.test(home));
assert(entry.headers.get("content-security-policy")?.includes("script-src 'none'"));
checkHash(entry, home, "style");
const configured = home.includes('href="/login"');
const setup = await request(origin + "/setup");
if (configured) {
    assert.equal(setup.status, 303);
    assert.equal(setup.headers.get("location"), "/");
    const login = await request(origin + "/login");
    assert.equal(login.status, 303);
    const target = new URL(login.headers.get("location"));
    assert.equal(target.origin + target.pathname, "https://github.com/login/oauth/authorize");
    assert.equal(target.searchParams.get("redirect_uri"), origin + "/callback");
    assert.equal(target.searchParams.get("code_challenge_method"), "S256");
    assert(!target.searchParams.has("scope"));
} else {
    assert(home.includes("GitHub 登录尚未启用"));
    assert.equal(setup.status, 200);
    checkHeaders(setup);
    const html = normalize(await setup.text());
    checkHash(setup, html, "style");
    assert(html.includes("https://github.com/settings/apps/new?state=") && !/<dl\b|<script\b/.test(html));
}
for (const route of ["/register", "/callback", "/legacy"]) {
    const r = await request(origin + route);
    assert.equal(r.status, route === "/legacy" ? 404 : 403);
    assert(!(await r.text()).includes("<dl>"));
}
const response = await request(old);
const visitors = await request(origin + "/api/visitors");
assert.equal(visitors.status, 401, "Visitor statistics must require a session");
checkHeaders(visitors);
assert.equal(await visitors.text(), "");
const tasks = await request(origin + "/api/tasks");
assert.equal(tasks.status, 401, "Task endpoint must require a session");
checkHeaders(tasks);
assert.equal(await tasks.text(), "");
checkHeaders(response);
const retired = response.status === 302;
if (retired) {
    assert(configured);
    assert.equal(response.headers.get("location"), origin + "/");
} else {
    assert.equal(response.status, 200);
    const template = normalize(await readFile(new URL("../src/private/space.html", import.meta.url), "utf8"));
    assert(normalize(await response.text()) === template, "Password page changed in transit");
    for (const tag of ["script", "style"]) checkHash(response, template, tag);
}
const denied = await request(old, { method: "POST", headers: { Origin: new URL(old).origin } });
assert.equal(denied.status, retired ? 410 : 401);
assert.equal(await denied.text(), "");
console.log("GitHub app registered:", configured, "| Password route retired:", retired);
if (process.argv.includes("--github")) assert(retired, "Awaiting first successful owner-only page view");
