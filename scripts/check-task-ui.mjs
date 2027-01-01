// Optional local browser coverage: PLAYWRIGHT_LIB=<Playwright module> node scripts/test-space.mjs --ui
// Route everything to the fixture Worker. No request is forwarded to a real account.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { checkCalendarUI } from "./check-calendar-ui.mjs";

export async function checkTaskUI({ mf, origin, session, other }) {
    const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_LIB || "playwright");
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
        const context = await browser.newContext({
            viewport: { width: 1420, height: 820 }, locale: "zh-CN", serviceWorkers: "block",
        });
        const errors = [];
        let failNextWrite = false;
        await context.route("**/*", async route => {
            const req = route.request();
            if (new URL(req.url()).origin !== origin) {
                errors.push("external request");
                return route.abort();
            }
            if (req.method() === "POST" && failNextWrite) {
                failNextWrite = false;
                return route.fulfill({ status: 503 });
            }
            const headers = await req.allHeaders();
            headers.cookie = session;
            const response = await mf.dispatchFetch(req.url(), {
                method: req.method(), headers, body: req.postDataBuffer() || undefined, redirect: "manual",
            });
            return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
                body: Buffer.from(await response.arrayBuffer()) });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(0);
        page.on("pageerror", e => errors.push(e.message));
        page.on("console", msg => { if (/Content Security Policy/i.test(msg.text())) errors.push("CSP"); });
        const el = s => page.locator(s);
        const screenshot = name => page.screenshot({ path: `output/playwright/private-tasks/latest/${name}.png`, fullPage: true });
        const settled = () => page.waitForFunction(() => document.querySelector("#status")?.textContent !== "正在读取待办…" &&
            !document.querySelector("#quick-title")?.disabled);
        const click = async s => { await el(s).click(); await settled(); };
        const count = async n => { await settled(); assert.equal(await el("#rows li").count(), n); };
        const add = async title => {
            await el("#quick-title").fill(title);
            await el("#quick-title").press("Enter");
            await settled();
        };
        const fit = async width => {
            await page.setViewportSize({ width, height: 820 });
            const clipped = await page.evaluate(() => {
                const ctx = document.createElement("canvas").getContext("2d");
                return [...document.querySelectorAll("#search, #quick-title")].filter(input => {
                    const css = getComputedStyle(input);
                    ctx.font = css.font;
                    const width = input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
                    return ctx.measureText(input.placeholder).width > width;
                }).map(input => input.id);
            });
            assert.deepEqual(clipped, [], "Clipped placeholder at width " + width);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        };
        await page.goto(origin);
        await settled();
        assert(await el("#goals").isVisible());
        await click('a[href="#tasks"]');
        await count(0);
        assert(await el("#empty").isVisible());
        await screenshot("empty");
        await add("准备周五的读书会");
        await click(".summary");
        await el("#note").fill("给第三节加一个例子\n再读一遍结论");
        await el("#due").fill("2001-12-29");
        await el("#important").check();
        await click("#save");
        assert(await el("time.late").isVisible());
        await page.reload();
        await count(1);
        await click('[data-filter="today"]');
        await count(0);
        await add("整理书桌和资料夹");
        await count(1);
        assert(await el("time.now").isVisible());
        await click('[data-filter="open"]');
        await add("选出三张旅行照片");
        await count(3);
        await screenshot("desktop");
        for (const width of [1420, 1024, 861, 810, 800, 768, 560, 460, 360, 320, 390]) await fit(width);
        await screenshot("phone");
        await click('[data-filter="star"]');
        await count(1);
        await click(".summary");
        await screenshot("editor");
        await click("#cancel");
        await click(".star");
        await count(0);
        await click('[data-filter="open"]');
        await el("#search").fill("第三节");
        await count(1);
        await click(".toggle");
        await count(0);
        await click('[data-filter="done"]');
        await count(1);
        await click(".toggle");
        await click('[data-filter="open"]');
        await click(".summary");
        await click("#remove");
        await count(0);
        await click("#undo");
        await count(1);
        await click(".summary");
        await el("#note").fill("第三节\n</script><img src=x>");
        await el("#note").press("Control+Enter");
        await count(1);
        assert.equal(await el("#rows img").count(), 0);
        await page.emulateMedia({ colorScheme: "dark" });
        await click("#detail");
        await el("#title").fill("保留输入");
        failNextWrite = true;
        await click("#save");
        assert(await el("#editor").isVisible());
        assert.equal(await el("#title").inputValue(), "保留输入");
        await click("#cancel");
        await click(".summary");
        const headers = { Origin: origin, Cookie: other, "Content-Type": "application/json" };
        const url = origin + "/api/tasks";
        const tasks = await (await mf.dispatchFetch(url, { headers })).json();
        const latest = tasks.find(t => t.title.includes("读书会"));
        const change = await mf.dispatchFetch(url, {
            method: "POST", headers, body: JSON.stringify({ ...latest, title: "第二个设备" }),
        });
        assert.equal(change.status, 200);
        await el("#note").fill("保留冲突中的草稿");
        await click("#save");
        assert.equal(await el("#save").innerText(), "另存为新待办");
        assert.equal(await el("#note").inputValue(), "保留冲突中的草稿");
        await click("#save");
        await count(4);
        assert((await el(".summary strong").allTextContents()).includes("第二个设备"), "Stale title before reload");
        await page.reload();
        await count(4);
        await checkCalendarUI({ page, origin, el, click, fit, add, count, settled, screenshot });
        await click('a[href="#visitors"]');
        await el("#visit-data").waitFor({state:"visible"});
        assert.equal(await el("#visit-today").innerText(), "1");
        assert.equal(await el("#visit-posts a").innerText(), "测试文章");
        assert.equal(await el("#visit-bars button").count(), 7);
        await el('[data-days="30"]').click();
        assert.equal(await el("#visit-bars button").count(), 30);
        for (const width of [1280, 810, 520, 390, 320]) {
            await page.setViewportSize({ width, height: 850 });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Visitor overflow " + width);
            assert(await page.evaluate(() => [...document.querySelectorAll("#visit-bars svg")].every(s => s.clientWidth > 0)));
            if (width === 1280 || width === 390) await screenshot("visitors-" + width);
        }
        await el('[data-days="1"]').click();
        assert(await el("#visit-chart").isHidden());
        await el('#visit-refresh').click();
        await page.waitForFunction(() => document.querySelector("#visit-status").textContent.startsWith("更新于"));
        await click('a[href="#goals"]');
        assert(await el("#visitors").isHidden());
        assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
        assert.deepEqual(errors, []);
        console.log("Browser checks passed across 11 widths, including placeholder fit and conflict recovery before reload.");
    } finally { await browser.close(); }
}
