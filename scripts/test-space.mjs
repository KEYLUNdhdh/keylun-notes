// Local only. All credentials and records are fixtures. No outbound GitHub traffic is allowed.
import assert from "node:assert/strict";
import { createHash, randomBytes, createCipheriv } from "node:crypto";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import build from "./build-with-pagefind.cjs";
import { fromWrangler, bundle, runtime } from "./space-worker.mjs";
import { testTasks } from "./test-tasks.mjs";
import { testVisitors } from "./test-visitors.mjs";
const { Miniflare } = fromWrangler("miniflare");
const owner = 186385901;
const origin = "https://me.keylun.top";
const status = "https://status.internal/legacy";

const dir = mkdtempSync(join(tmpdir(), "keylun-space-test-"));
const index = join(dir, "index.html");
const chunk = join(dir, "chunk.js");
try {
    writeFileSync(chunk, "");
    for (const link of ["/me/", "https://keylun.top/me", origin, origin + "/setup", "//me.keylun.top/"]) {
        writeFileSync(index, `<a href="${link}">link</a>`);
        assert.throws(() => build.checkPrivateRoute(dir), /private route must not be linked/i);
    }
    writeFileSync(index, '<a href="/posts/hello/">link</a>');
    build.checkPrivateRoute(dir);
    for (const marker of [status, "__Host-space-flow"]) {
        writeFileSync(chunk, JSON.stringify(marker));
        assert.throws(() => build.checkPrivateRoute(dir), /bundled into static output/);
    }
    console.log("Static checks block both entry points and bundled server code.");
} finally {
    unlinkSync(index);
    unlinkSync(chunk);
    rmdirSync(dir);
}
const sha = value => createHash("sha256").update(value).digest("base64");
const key = randomBytes(32);
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const data = JSON.stringify({ year: "2030", title: "Private fixture", items: [{ label: "Test", text: "<secret>" }] });
const encrypted = Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]).toString("base64");
const bindings = { APP_KEY: randomBytes(32).toString("base64"), SPACE_KEY: key.toString("base64"), SPACE_PAYLOAD: encrypted };
const script = await bundle();
const proof = randomBytes(32).toString("base64");
const legacy = JSON.stringify({ verifier: sha(proof), payload: "old-fixture" });
const pages = await bundle("functions/me.js");
const visits = await bundle("functions/visit.js");
const pagesScript = pages + `
export default {
    fetch(request, env) {
        const mode = request.headers.get("X-Test");
        env = { ...env };
        if (mode === "absent") delete env.SPACE;
        if (mode === "offline") env.SPACE = { fetch: async () => {throw Error("offline")} };
        if (mode === "unexpected") env.SPACE = { fetch: async () => new Response(null, {status:200}) };
        return onRequest({request, env});
    }
};`;
const oldUrl = "https://keylun.top/me/";

for (const corrupt of [true, false]) {
    let calls = 0, appOwner = 42, userId = 42, challenge, redirected = false;
    const mf = new Miniflare({
        // Do not inherit a cached bot score from the machine running the test.
        cf: { country: "CN", botManagement: { score: 99, verifiedBot: false } },
        port: 0, host: "127.0.0.1", workers: [{
        name: "space", modules: true, script, compatibilityDate: runtime,
        bindings: corrupt ? { ...bindings, SPACE_PAYLOAD: "AAAA" } : bindings,
        durableObjects: { AUTH: { className: "SpaceAuth", useSQLite: true } },
        outboundService: async req => {
            calls++;
            if (req.url === "https://api.github.com/app-manifests/demo/conversions") {
                assert.equal(req.method, "POST");
                if (redirected) return Response.redirect("https://other.test/", 307);
                return Response.json({ owner: { id: appOwner }, client_id: "demo-id", client_secret: "demo-secret" }, { status: 201 });
            }
            if (req.url === "https://github.com/login/oauth/access_token") {
                const form = new URLSearchParams(await req.text());
                assert.equal(form.get("client_id"), "demo-id");
                assert.equal(form.get("client_secret"), "demo-secret");
                assert.equal(form.get("redirect_uri"), origin + "/callback");
                assert.equal(createHash("sha256").update(form.get("code_verifier")).digest("base64url"), challenge);
                return Response.json({ access_token: "demo-bearer" });
            }
            assert.equal(req.url, "https://api.github.com/user");
            assert.equal(req.headers.get("Authorization"), "Bearer demo-bearer");
            return Response.json({ id: userId, login: "KEYLUNdhdh" });
        },
    }, {
        name: "pages", modules: true, script: pagesScript, compatibilityDate: runtime, routes: ["keylun.top/*"],
        bindings: { PERSONAL_SPACE: legacy }, serviceBindings: { SPACE: "space" },
    }, {
        name: "visits", modules: true, compatibilityDate: runtime, routes: ["keylun.top/visit"],
        script: visits + "\nexport default {fetch(request,env){return onRequest({request,env})}}",
        serviceBindings: { SPACE: "space" },
    }] });
    const service = { fetch: url => mf.dispatchFetch(url) };
    const request = (path, cookie = "", method = "GET", from = origin) =>
        mf.dispatchFetch(origin + path, { method, redirect: "manual", headers: { Cookie: cookie, Origin: from } });
    function getCookie(response, name) {
        const value = response.headers.getSetCookie().find(c => c.startsWith("__Host-space-" + name + "="));
        assert(value?.includes("Secure; HttpOnly; SameSite=Lax") && !value.includes("Domain="));
        return value.split(";")[0];
    }
    try {
        const old = (method = "GET", mode = "") => mf.dispatchFetch(oldUrl, {
            method, redirect: "manual", headers: { Origin: "https://keylun.top", Authorization: "Bearer " + proof, "X-Test": mode },
        });
        for (const mode of ["absent", "offline", "unexpected"]) assert.equal((await old("POST", mode)).status, 503, mode);
        assert.equal((await service.fetch("https://other.test/")).status, 404);
        assert.equal((await request("/legacy")).status, 404);
        assert.equal((await service.fetch(status)).status, 204);
        assert.equal((await old()).status, 200);
        assert.equal(await (await old("POST")).text(), "old-fixture");
        const setup = await request("/setup");
        const cookie = getCookie(setup, "setup");
        const html = await setup.text();
        const manifest = JSON.parse(html.match(/name="manifest" value="([^"]+)"/)[1].replaceAll("&quot;", '"'));
        assert.equal(manifest.public, false);
        assert.deepEqual(manifest.default_permissions, {});
        assert.deepEqual(manifest.callback_urls, [origin + "/callback"]);
        const reg = "/register?code=demo&state=" + cookie.split("=")[1];
        assert.equal((await request(reg)).status, 403);
        assert.equal(calls, 0);
        redirected = true;
        assert.equal((await request(reg, cookie)).status, 403);
        assert.equal(calls, 1);
        redirected = false;
        assert.equal((await request(reg, cookie)).status, 403);
        appOwner = owner;
        assert.equal((await request(reg, cookie)).headers.get("location"), "/login");
        assert.equal((await request(reg, cookie)).status, 403);
        assert.equal((await request("/setup")).headers.get("location"), "/");
        const anon = await (await request("/", "__Host-space-session=bogus")).text();
        assert(anon.includes("/login") && !/demo-secret|<dl>|Private fixture|<script>/.test(anon));
        assert(!anon.includes('id="tasks"') && !anon.includes('id="calendar"'));
        assert.equal((await request("/api/tasks")).status, 401);
        const start = await request("/login");
        const url = new URL(start.headers.get("location"));
        assert.equal(url.origin + url.pathname, "https://github.com/login/oauth/authorize");
        assert(!url.searchParams.has("scope"));
        assert.equal(url.searchParams.get("code_challenge_method"), "S256");
        challenge = url.searchParams.get("code_challenge");
        const flow = getCookie(start, "flow");
        const callback = "/callback?code=demo&state=" + url.searchParams.get("state");
        const count = calls;
        assert.equal((await request(callback)).status, 403);
        assert.equal((await request(callback + "x", flow)).status, 403);
        assert.equal((await request(callback + "&error=access_denied", flow)).status, 403);
        assert.equal(calls, count);
        assert.equal((await request(callback, flow)).status, 403);
        assert.equal((await service.fetch(status)).status, 204);
        userId = owner;
        const accepted = await request(callback, flow);
        assert.equal(accepted.status, 303);
        assert.equal((await service.fetch(status)).status, 204);
        const session = getCookie(accepted, "session");
        const opened = await request("/", session);
        if (corrupt) {
            assert.equal(opened.status, 503);
            assert.equal((await service.fetch(status)).status, 204);
            assert.equal(await (await old("POST")).text(), "old-fixture");
            console.log("Invalid content keeps the old entry available.");
            continue;
        }
        assert.equal(opened.status, 200);
        const content = await opened.text();
        assert(content.includes("&lt;secret&gt;") && !content.includes("<secret>"));
        assert(opened.headers.get("cache-control").includes("no-store"));
        for (const tag of ["style", "script"]) {
            const block = content.split("<" + tag + ">")[1].split("</" + tag + ">")[0];
            assert(opened.headers.get("content-security-policy").includes(tag + "-src 'sha256-" + sha(block) + "'"));
        }
        assert.equal((await service.fetch(status)).status, 410);
        assert.equal((await old()).headers.get("location"), origin + "/");
        assert.equal((await old("POST")).status, 410);
        assert(content.includes('id="tasks"') && content.includes('id="goals"'));
        assert(content.includes('href="#calendar"') && content.includes('id="calendar"'));
        assert(opened.headers.get("content-security-policy").includes("connect-src 'self'"));
        const newSession = async () => getCookie(await request(callback, flow), "session");
        const other = await newSession();
        await testVisitors({ request, mf, session, opened });
        await testTasks({ mf, origin, session, other });
        if (process.argv.includes("--ui")) {
            const { checkTaskUI } = await import("./check-task-ui.mjs");
            await checkTaskUI({ mf, origin, session, other });
        }
        assert.equal((await request("/logout", session, "POST", "https://other.test")).status, 403);
        assert.equal((await request("/logout", session, "POST")).status, 303);
        assert.equal((await request("/api/tasks", session)).status, 401);
        assert.equal((await request("/api/visitors", session)).status, 401);
        assert.equal((await request("/api/tasks", session, "POST")).status, 401);
        assert.equal((await request("/api/tasks", other)).status, 200);
        assert(!(await (await request("/", session)).text()).includes("Private fixture"));
        assert.equal((await service.fetch(status)).status, 410);
        console.log("Passed owner checks, OAuth state, PKCE, rendering, cutover, logout and revoked cookie replay.");
    } finally { await mf.dispose(); }
}
