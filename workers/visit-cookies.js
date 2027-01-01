// Neither cookie grants access. The host-only session is never sent to the blog.
const scope = "; Domain=keylun.top; Path=/; Secure; HttpOnly; SameSite=Lax";
export const excludeOwner = "__Secure-kn-skip=1" + scope + "; Max-Age=31536000";
export const dayNumber = now => Math.floor((now + 28800000) / 86400000);
export const midnight = day => (day + 1) * 86400000 - 28800000;
export const dayCookie = (day, id) => "__Secure-kn-day=" + day + "." + id + scope +
    "; Expires=" + new Date(midnight(day)).toUTCString();
export function browserId(req, day) {
    const value = req.headers.get("Cookie")?.match(/(?:^|;\s*)__Secure-kn-day=(\d+)\.([a-f0-9-]{36})(?:;|$)/);
    return value && Number(value[1]) === day ? value[2] : null;
}
