import { browserId, dayCookie, dayNumber } from "../workers/visit-cookies.js";

const origin = "https://keylun.top";
const bot = /bot|crawl|spider|headless|selenium|playwright|puppeteer|lighthouse|prerender|preview|monitor|slurp|httpclient|python|curl|wget|phantomjs|pagespeed|pingdom|facebookexternalhit|scrapy|uptime|bytespider|gpt-user|scanner/i;
const response = (status, cookie) => new Response(null, { status, headers: {
    "Cache-Control": "private, no-store", ...(cookie ? { "Set-Cookie": cookie } : {}),
} });

export async function onRequest({ request, env }) {
    const url = new URL(request.url);
    if (url.origin !== origin || url.search) return response(404);
    if (request.method !== "POST") return response(405);
    const h = request.headers, ua = h.get("User-Agent") || "";
    if (h.get("Origin") !== origin || h.get("Sec-Fetch-Site") !== "same-origin" ||
        h.get("Content-Type") !== "application/json") return response(403);
    const bm = request.cf?.botManagement;
    if (/(?:^|;\s*)__Secure-kn-skip=1(?:;|$)/.test(h.get("Cookie")) ||
        h.get("DNT") === "1" || h.get("Sec-GPC") === "1" || h.has("Sec-Purpose") ||
        !/Mozilla\/5\.0/.test(ua) || bot.test(ua) || bm?.verifiedBot ||
        (bm?.score > 0 && bm.score < 30)) return response(204);
    if (!request.body || Number(h.get("Content-Length")) > 4096) return response(400);
    const decoder = new TextDecoder();
    let size = 0, text = "", data;
    for await (const chunk of request.body) {
        size += chunk.byteLength;
        if (size > 4096) return response(400);
        text += decoder.decode(chunk, { stream: true });
    }
    try { data = JSON.parse(text + decoder.decode()); } catch { return response(400); }
    if (typeof data?.path !== "string" || data.path.length > 1024) return response(400);
    let path;
    try { path = decodeURIComponent(data.path); } catch { return response(400); }
    if (!/^\/(?:[\p{L}\p{N}_.-]+\/)*$/u.test(path) || /^\/(?:me|api|assets|404|\.)\//i.test(path) ||
        path.includes("..") || path.length > 280) return response(400);
    const title = path.startsWith("/posts/") && typeof data.title === "string"
        ? data.title.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 140) : "";
    const host = typeof data.source === "string" ? data.source.toLowerCase() : "";
    const source = /^[a-z0-9.-]{1,120}\.[a-z]{2,24}$/.test(host) && !/(^|\.)keylun\.top$/.test(host)
        ? host.replace(/^www\./, "") : "";
    const country = /^[A-Z]{2}$/.test(request.cf?.country) ? request.cf.country : "XX";
    const day = dayNumber(Date.now()), existing = browserId(request, day);
    const id = existing || crypto.randomUUID();
    // Send no cookies, IP, raw user agent or query strings through the binding.
    const result = await env.SPACE.fetch("https://metrics.internal/count", {
        method: "POST", body: JSON.stringify({ day, id, country, source, path, title }),
    });
    if (result.status !== 204) return response(503);
    return response(204, existing ? null : dayCookie(day, id));
}
