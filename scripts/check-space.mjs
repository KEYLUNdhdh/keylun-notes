// Password-free production check. Stop before entering any credentials if this fails.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const url = "https://keylun.top/me/";
const request = { redirect: "error", signal: AbortSignal.timeout(20000) };
const response = await fetch(url, request);
assert.equal(response.status, 200);
const template = await readFile(new URL("../src/private/space.html", import.meta.url), "utf8");
const normalize = value => value.replace(/\r\n?/g, "\n");
assert(normalize(await response.text()) === normalize(template), "Login page was changed in transit");
const policy = response.headers.get("content-security-policy") || "";
for (const tag of ["script", "style"]) {
    const [block, extra] = normalize(template).split(`<${tag}>`).slice(1);
    assert(block && !extra, `Expected one inline ${tag}`);
    const hash = createHash("sha256").update(block.split(`</${tag}>`)[0]).digest("base64");
    assert(policy.split(";").some(part => part.trim() === `${tag}-src 'sha256-${hash}'`));
}
const cache = response.headers.get("cache-control") || "";
assert(cache.includes("private") && cache.includes("no-store") && cache.includes("no-transform"));
assert(response.headers.get("x-robots-tag")?.includes("noindex"));
const denied = await fetch(url, { ...request, method: "POST", headers: { Origin: new URL(url).origin } });
assert(denied.status === 401 && (await denied.text()) === "", "Unexpected anonymous POST response");
console.log("Private route verified: unchanged login page, restrictive CSP, anonymous access denied.");
