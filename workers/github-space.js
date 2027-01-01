import { DurableObject } from "cloudflare:workers";
import template from "../src/private/space.html";
import horizon from "../public/assets/images/horizon.svg";
import tasks from "./tasks.html";
import taskStyle from "./tasks.css";
import taskScript from "./tasks.client.js";
import calendarScript from "./calendar.client.js";
import { taskApi, taskKey } from "./tasks.js";
import { updateMetrics } from "./visitors.js";
import { browserId, dayNumber, excludeOwner } from "./visit-cookies.js";
import visitors from "./visitors.html";
import visitorStyle from "./visitors.css";
import visitorScript from "./visitors.client.js";

const ORIGIN = "https://me.keylun.top";
const OWNER = 186385901;
const CALLBACK = ORIGIN + "/callback";
const SESSION_SECONDS = 7200;
const encoder = new TextEncoder();
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const base64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const urlSafe = s => s.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const token = () => urlSafe(base64(crypto.getRandomValues(new Uint8Array(32))));
const digest = async s => base64(await crypto.subtle.digest("SHA-256", encoder.encode(s)));
const escape = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// The encrypted client, session digests, cutover flag and sealed tasks have separate keys.
// These methods are available to the bound Worker, never as public HTTP endpoints.
export class SpaceAuth extends DurableObject {
    metrics(action, event) { return updateMetrics(this.ctx.storage, action, event); }
    alarm() { return updateMetrics(this.ctx.storage, "rollover"); }
    get store() { return this.ctx.storage.kv; }
    app() { return this.store.get("app"); }
    register(app) {
        if (this.app()) return false;
        this.store.put("app", app);
        return true;
    }
    sessions() {
        return (this.store.get("sessions") || []).filter(s => s.until > Date.now());
    }
    issue(hash) {
        const sessions = this.sessions().slice(-7);
        sessions.push({ hash, until: Date.now() + SESSION_SECONDS * 1000 });
        this.store.put("sessions", sessions);
    }
    revoke(hash) {
        this.store.put("sessions", this.sessions().filter(s => s.hash !== hash));
    }
    active(hash) { return this.sessions().some(s => s.hash === hash); }
    retired() { return this.store.get("retired") === true; }
    confirmRead(hash) {
        if (!this.active(hash)) return false;
        if (!this.retired()) this.store.put("retired", true);
        return true;
    }
    listTasks(hash) {
        if (!this.active(hash)) return null;
        return Array.from(this.store.list({ prefix: taskKey }), ([, row]) => row);
    }
    writeTask(hash, id, version, next) {
        // No await between the version check and the write. A stale device cannot overwrite a newer edit.
        if (!this.active(hash)) return { status: 401 };
        const key = taskKey + id;
        const old = this.store.get(key);
        if ((old?.version ?? null) !== version) return { status: 409, current: old ?? null };
        if (!next) {
            this.store.delete(key);
            return { status: 204 };
        }
        const now = Date.now();
        const times = { created: old?.created ?? now, updated: now };
        this.store.put(key, { id, ...next, ...times });
        return { status: 200, times };
    }
}

async function encrypt(key, value, additionalData) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await crypto.subtle.importKey("raw", bytes(key), "AES-GCM", false, ["encrypt"]);
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, k, encoder.encode(JSON.stringify(value)));
    return base64([...iv, ...new Uint8Array(data)]);
}
async function decrypt(key, payload, additionalData) {
    const k = await crypto.subtle.importKey("raw", bytes(key), "AES-GCM", false, ["decrypt"]);
    const data = bytes(payload);
    const result = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12), additionalData }, k, data.slice(12));
    return JSON.parse(new TextDecoder().decode(result));
}

const headers = {
    "Cache-Control": "private, no-store, no-transform",
    "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000",
};
const empty = status => new Response(null, { status, headers });
function cookie(name, value = "", age = 0) {
    return `__Host-space-${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
}
function readCookie(req, name) {
    const prefix = "__Host-space-" + name + "=";
    return req.headers.get("Cookie")?.split(/; */).find(c => c.startsWith(prefix))?.slice(prefix.length) || "";
}
function redirect(location, ...cookies) {
    const h = new Headers({ ...headers, Location: location, "Referrer-Policy": "no-referrer" });
    for (const c of cookies) h.append("Set-Cookie", c);
    return new Response(null, { status: 303, headers: h });
}

// Share the illustration and typography with the original page. No password code is served here.
const style = template.split("<style>")[1].split("</style>")[0].replace(/\r\n?/g, "\n") + `
    nav form {padding:0;margin:0}
    nav button {width:auto;height:38px;margin:0;padding:0 16px}
    .access {align-self:center;padding:16px 12px}
    .access p {color:var(--muted);margin:8px 0 0}
    .access h2 {font-size:clamp(21px,3vw,26px);margin:0}
    .access form {padding:8px 0 0;margin:0}
    .access a {display:block;text-align:center;padding:11px;margin-top:24px;border-radius:11px;background:#3068b9;color:white}
    .access a:hover,.access button:hover {background:#26589f;text-decoration:none}
    @media(max-width:860px){.access {padding:14px 16px 26px}}
`;
const privateStyle = style + (taskStyle + "\n" + visitorStyle).replace(/\r\n?/g, "\n");
const privateScript = [calendarScript, visitorScript, taskScript].join("\n").replace(/\r\n?/g, "\n");
async function page(body, { status = 200, record, setup = false } = {}) {
    const css = record ? privateStyle : style;
    const policy = [
        "default-src 'none'", "img-src 'self'", "base-uri 'none'", "frame-ancestors 'none'",
        setup ? "form-action https://github.com" : "form-action 'self'",
        `style-src 'sha256-${await digest(css)}'`,
        record ? `script-src 'sha256-${await digest(privateScript)}'` : "script-src 'none'",
        record ? "connect-src 'self'" : "connect-src 'none'",
    ].join("; ");
    const html = `<!doctype html><html lang="zh-Hans" translate="no"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>私人空间 · Keylun Notes</title><style>${css}</style></head>
<body><main${record ? ' class="open"' : ""}>
<nav><a href="https://keylun.top/">← Keylun Notes</a>
${record ? `<div class="switch" role="group" aria-label="私人栏目">
<a href="#goals" aria-current="page">年度目标</a><a href="#tasks">待办清单<span id="pending" hidden></span></a><a href="#calendar">日历</a><a href="#visitors">访客统计</a></div>
<form method="post" action="/logout"><button>退出登录</button></form>` : ""}</nav>
<div class="panel" id="goals"><div class="scene">${record ? "<span>" + escape(record.year) + "</span>" : ""}
<h1>${record ? escape(record.title) : "私人空间"}</h1></div>${body}</div>${record ? tasks + visitors : ""}</main>
${record ? "<script>" + privateScript + "</script>" : ""}</body></html>`;
    return new Response(html, { status, headers: { ...headers, "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": policy } });
}
function notice(title, message, action, options) {
    return page(`<section class="access"><h2>${title}</h2><p>${message}</p>${action}</section>`, options);
}
const retry = '<form action="/"><button>返回登录页</button></form>';
const denied = () => notice("无法进入", "请使用空间所有者的 GitHub 账号重新验证。", retry, { status: 403 });
const login = '<a href="/login">使用 GitHub 登录</a>';

async function setup() {
    const state = token();
    const manifest = {
        name: "Keylun Notes Private", url: ORIGIN + "/", public: false,
        redirect_url: ORIGIN + "/register", callback_urls: [CALLBACK],
        hook_attributes: { active: false, url: ORIGIN + "/hooks" },
        default_permissions: {}, default_events: [], request_oauth_on_install: false,
    };
    const form = `<form action="https://github.com/settings/apps/new?state=${state}" method="post">
        <input type="hidden" name="manifest" value="${escape(JSON.stringify(manifest))}">
        <button>在 GitHub 创建登录应用</button></form>`;
    const response = await notice("启用 GitHub 登录", "仅需首次设置。请用博客所有者的账号创建私有应用，无需安装到任何仓库。", form, { setup: true });
    response.headers.set("Set-Cookie", cookie("setup", state, 3600));
    return response;
}
function validCallback(query, state) {
    const code = query.get("code");
    return !query.has("error") && /^[A-Za-z0-9_-]{43}$/.test(state) && query.get("state") === state
        && code && /^[A-Za-z0-9_-]{1,512}$/.test(code);
}
async function github(url, options) {
    const response = await fetch(url, {
        ...options, redirect: "manual",
        headers: { "User-Agent": "Keylun-Notes", Accept: "application/json", ...options.headers },
    });
    if (!response.ok) return null;
    return response.json();
}
async function register(query, auth, env) {
    const app = await github("https://api.github.com/app-manifests/" + query.get("code") + "/conversions", { method: "POST" });
    if (app?.owner?.id !== OWNER || !app.client_id || !app.client_secret ||
        Object.keys(app.permissions || {}).some(p => p !== "metadata")) return denied();
    const sealed = await encrypt(env.APP_KEY, { client_id: app.client_id, client_secret: app.client_secret });
    if (!await auth.register(sealed)) return empty(409);
    return redirect("/login", cookie("setup"));
}
async function authorize(app) {
    const state = token();
    const verifier = token();
    const params = new URLSearchParams({
        client_id: app.client_id, redirect_uri: CALLBACK, state, allow_signup: "false",
        code_challenge_method: "S256", code_challenge: urlSafe(await digest(verifier)),
    });
    return redirect("https://github.com/login/oauth/authorize?" + params, cookie("flow", state + "." + verifier, 600));
}
async function callback(query, req, app, auth) {
    const [state, verifier] = readCookie(req, "flow").split(".");
    if (!validCallback(query, state) || !/^[A-Za-z0-9_-]{43}$/.test(verifier)) return denied();
    const result = await github("https://github.com/login/oauth/access_token", {
        method: "POST", body: new URLSearchParams({ ...app, code: query.get("code"), redirect_uri: CALLBACK, code_verifier: verifier }),
    });
    if (!result?.access_token) return denied();
    const user = await github("https://api.github.com/user", {
        headers: { Authorization: "Bearer " + result.access_token },
    });
    if (user?.id !== OWNER) return denied();
    const session = token();
    await auth.issue(await digest(session));
    return redirect("/", cookie("flow"), cookie("session", session, SESSION_SECONDS));
}
async function handle(req, env) {
    const url = new URL(req.url);
    const traffic = () => env.AUTH.getByName("public-blog-visits:v1");
    if (req.url === "https://metrics.internal/count" && req.method === "POST") {
        await traffic().metrics("view", await req.json());
        return empty(204);
    }
    const auth = env.AUTH.getByName("owner:" + OWNER);
    // Only the Pages service binding uses this host. It cannot return data or change state.
    if (req.url === "https://status.internal/legacy" && req.method === "GET") {
        return empty(await auth.retired() ? 410 : 204);
    }
    if (url.origin !== ORIGIN) return empty(404);
    const path = url.pathname;
    const session = readCookie(req, "session");
    if (path === "/api/visitors") {
        if (!session || !await auth.active(await digest(session))) return empty(401);
        if (req.method !== "GET") return empty(405);
        const id = browserId(req, dayNumber(Date.now()));
        if (id) await traffic().metrics("forget", { id });
        return Response.json(await traffic().metrics("report"), {
            headers: { ...headers, "Set-Cookie": excludeOwner },
        });
    }
    if (path === "/api/tasks") {
        const hash = session && await digest(session);
        if (!hash || !await auth.active(hash)) return empty(401);
        return taskApi(req, { auth, hash, key: env.SPACE_KEY, encrypt, decrypt, headers });
    }
    if (req.method === "POST" && path === "/logout") {
        if (req.headers.get("Origin") !== ORIGIN) return empty(403);
        if (session) await auth.revoke(await digest(session));
        return redirect("/", cookie("session"), cookie("flow"));
    }
    if (req.method !== "GET") return empty(405);
    if (path === "/assets/images/horizon.svg") {
        return new Response(horizon, { headers: { ...headers, "Content-Type": "image/svg+xml" } });
    }
    if (!["/", "/setup", "/register", "/login", "/callback"].includes(path)) return empty(404);
    const app = await auth.app();
    if (path === "/setup") return app ? redirect("/") : setup();
    if (path === "/register") {
        if (app || !validCallback(url.searchParams, readCookie(req, "setup"))) return denied();
        return register(url.searchParams, auth, env);
    }
    if (!app) return path === "/" ? notice("仅限本人访问", "GitHub 登录尚未启用。", "") : denied();
    if (path === "/login") return authorize(await decrypt(env.APP_KEY, app));
    if (path === "/callback") return callback(url.searchParams, req, await decrypt(env.APP_KEY, app), auth);
    const hash = session && await digest(session);
    if (!hash || !await auth.active(hash)) {
        return notice("欢迎回来", "这个空间仅向博客所有者开放。", login);
    }
    const record = await decrypt(env.SPACE_KEY, env.SPACE_PAYLOAD);
    if (!Array.isArray(record.items) || !record.items.length) throw new Error("Empty record");
    const rows = record.items.map(({ label, text }) => `<div><dt>${escape(label)}</dt><dd>${escape(text)}</dd></div>`);
    const response = await page("<dl>" + rows.join("") + "</dl>", { record });
    // Never retire the legacy endpoint on registration, an OAuth redirect or a failed read.
    if (!await auth.confirmRead(hash)) return denied();
    response.headers.append("Set-Cookie", excludeOwner);
    const id = browserId(req, dayNumber(Date.now()));
    // A metrics outage cannot block access to private content. The panel also reconciles on read.
    if (id) await traffic().metrics("forget", { id }).catch(() => {});
    return response;
}

export default {
    async fetch(req, env) {
        try { return await handle(req, env); }
        catch { return notice("暂时无法访问", "请稍后重试。", retry, { status: 503 }); }
    },
};
