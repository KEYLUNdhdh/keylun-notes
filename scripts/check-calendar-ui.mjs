import assert from "node:assert/strict";

// Fixture-only checks in the same offline context as the list editor.
export async function checkCalendarUI({ page, origin, el, click, fit, add, count, settled, screenshot }) {
    // Late evening local time must stay on Jan 31 even when the UTC date differs.
    await page.clock.setFixedTime(new Date(2028, 0, 31, 23, 45));
    await fit(1280);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(origin + "/#calendar");
    await page.reload();
    await settled();
    const day = key => `#dates [data-day="${key}"]`;
    const selection = () => el('#dates [aria-pressed="true"]').getAttribute("data-day");
    assert.equal(await selection(), "2028-01-31");
    assert.equal(await el("#dates button").count(), 42);
    assert.equal(await el("#dates button").first().getAttribute("data-day"), "2027-12-27");
    await click("#month-prev");
    assert.equal(await selection(), "2027-12-31");
    await el(day("2027-12-31")).press("ArrowRight");
    assert.equal(await selection(), "2028-01-01");
    await click("#month-today");
    await click("#month-next");
    assert.equal(await selection(), "2028-02-29");
    await add("读书会");
    await count(1);
    assert(await el(day("2028-02-29") + ".planned").isVisible());
    await click(".toggle");
    await count(1);
    assert(await el(day("2028-02-29") + ".finished").isVisible());
    await click(day("2028-02-05"));
    await count(0);
    await add("寄出明信片");
    await click(day("2028-02-12"));
    await click("#detail");
    assert.equal(await el("#due").inputValue(), "2028-02-12");
    await el("#title").fill("梳理下周的工作安排");
    await el("#note").fill("看一下项目进度，确认会议时间");
    await click("#save");
    await click(".star");
    await add("整理阅读笔记");
    await count(2);
    await screenshot("calendar");
    for (const width of [1024, 861, 801, 800, 768, 560, 460, 360, 320, 390]) {
        await fit(width);
        assert(await page.evaluate(() => [...document.querySelectorAll("#calendar button")].every(b =>
            b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().width >= 30)));
    }
    await screenshot("calendar-phone");
    await page.emulateMedia({ colorScheme: "dark" });
    await screenshot("calendar-dark");
    await el("#search").fill("项目进度");
    await count(1);
    await click(".summary");
    await el("#due").fill("2028-03-03");
    await click("#save");
    assert.equal(await selection(), "2028-03-03");
    await count(1);
    await click("#month-prev");
    await click(day("2028-02-12"));
    await count(1);
    await click(".summary");
    await click("#remove");
    assert.equal(await el(day("2028-02-12") + ".planned").count(), 0);
    await click("#undo");
    await count(1);
    await click('a[href="#tasks"]');
    await el("#search").fill("梳理下周");
    await count(1);
    await click(".summary");
    assert.equal(await el("#due").inputValue(), "2028-03-03");
    await click("#cancel");
    await click('a[href="#calendar"]');
    await click("#month-today");
    assert.equal(await selection(), "2028-01-31");
    await page.reload();
    await settled();
    await click("#month-next");
    await count(1);
    assert.equal(await el(".toggle").getAttribute("aria-checked"), "true");
    console.log("Calendar passed month boundaries, leap day, day markers, scheduling, edits, undo and list parity.");
}
