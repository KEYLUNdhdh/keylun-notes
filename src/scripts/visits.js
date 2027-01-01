// One view per visible page after trusted input. Prefetches and idle tabs do not count.
export function watchVisits(win, doc) {
    if (win.location.origin !== "https://keylun.top" || win.navigator.webdriver ||
        win.navigator.globalPrivacyControl || win.navigator.doNotTrack === "1") return;
    let recorded = "", source = "";
    try { source = new URL(doc.referrer).hostname; } catch { /* direct visit */ }
    function record(event) {
        const path = win.location.pathname;
        if (!event.isTrusted || doc.visibilityState !== "visible" || doc.prerendering ||
            path === recorded || path.startsWith("/me/") || path === "/me") return;
        recorded = path;
        const title = path.startsWith("/posts/") ?
            doc.querySelector('[data-pagefind-meta="title"]')?.textContent.trim().slice(0, 140) : "";
        win.fetch("/visit", {
            method: "POST", credentials: "same-origin", keepalive: true, referrerPolicy: "no-referrer",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path, title, source }),
        }).catch(() => {});
        source = "";
    }
    for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) {
        doc.addEventListener(type, record, { capture: true, passive: true });
    }
    doc.addEventListener("swup:contentReplaced", () => {
        if (recorded !== win.location.pathname) recorded = "";
    });
    win.addEventListener("pageshow", e => { if (e.persisted) recorded = ""; });
}
