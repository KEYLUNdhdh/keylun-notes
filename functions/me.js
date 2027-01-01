import loginPage from "../src/private/space.html";

const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
};

export async function onRequest({ request, env }) {
    const url = new URL(request.url);
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if ((!local && url.origin !== "https://keylun.top") || !env.PERSONAL_SPACE) {
        return new Response(null, { status: 404, headers });
    }
    if (request.method === "GET" || request.method === "HEAD") {
        const nonce = crypto.randomUUID();
        const policy = [
            "default-src 'none'", "img-src 'self'", "connect-src 'self'",
            "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
            `script-src 'nonce-${nonce}'`, `style-src 'nonce-${nonce}'`,
        ].join("; ");
        return new Response(request.method === "HEAD" ? null : loginPage.replaceAll("__NONCE__", nonce), {
            headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": policy },
        });
    }
    if (request.method !== "POST") {
        return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, HEAD, POST" } });
    }
    if (request.headers.get("Origin") !== url.origin) {
        return new Response(null, { status: 403, headers });
    }

    // The browser keeps the decryption key. Only a proof derived from it crosses the network.
    const proof = request.headers.get("Authorization")?.match(/^Bearer ([A-Za-z0-9+/]{43}=)$/)?.[1];
    if (!proof) return new Response(null, { status: 401, headers });

    try {
        const { verifier, payload } = JSON.parse(env.PERSONAL_SPACE);
        const actual = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof));
        const expected = Uint8Array.from(atob(verifier), char => char.charCodeAt(0));
        if (!crypto.subtle.timingSafeEqual(actual, expected)) {
            return new Response(null, { status: 401, headers });
        }
        return new Response(payload, { headers: { ...headers, "Content-Type": "text/plain" } });
    } catch {
        return new Response(null, { status: 503, headers });
    }
}
