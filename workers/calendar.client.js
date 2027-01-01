// Task dates are calendar days. Use UTC only for arithmetic on the supplied date,
// so a time zone change or daylight saving transition never moves a stored due date.
function createCalendar(byId, onChange) {
    const grid = byId("dates");
    const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    let selected, today;
    const day = key => new Date(key + "T00:00:00Z");
    const keyOf = d => d.toISOString().slice(0, 10);
    const inRange = d => d.getUTCFullYear() >= 1000 && d.getUTCFullYear() <= 9999;
    const mondayOffset = d => (d.getUTCDay() + 6) % 7;

    function choose(date, focusDay = false) {
        if (!inRange(date)) return;
        selected = keyOf(date);
        onChange();
        if (focusDay) grid.querySelector('[aria-pressed="true"]').focus();
    }
    function shiftMonth(n, keyboard = false) {
        const date = day(selected);
        const target = date.getUTCDate();
        date.setUTCMonth(date.getUTCMonth() + n + 1, 0);
        date.setUTCDate(Math.min(target, date.getUTCDate()));
        choose(date, keyboard);
    }
    byId("month-prev").onclick = () => shiftMonth(-1);
    byId("month-next").onclick = () => shiftMonth(1);
    byId("month-today").onclick = () => choose(day(today));
    grid.onclick = event => {
        const button = event.target.closest("button[data-day]");
        if (button) choose(day(button.dataset.day), true);
    };
    grid.onkeydown = event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const date = day(selected);
        const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
            Home: -mondayOffset(date), End: 6 - mondayOffset(date) };
        if (Object.hasOwn(steps, event.key)) {
            event.preventDefault();
            date.setUTCDate(date.getUTCDate() + steps[event.key]);
            choose(date, true);
        } else if (event.key === "PageUp" || event.key === "PageDown") {
            event.preventDefault();
            shiftMonth((event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1), true);
        }
    };
    function paint(items, localToday, ready) {
        today = localToday;
        selected ||= today;
        const counts = new Map();
        for (const item of items) {
            if (!item.due) continue;
            const count = counts.get(item.due) || { all: 0, done: 0 };
            count.all++;
            if (item.done) count.done++;
            counts.set(item.due, count);
        }
        const current = day(selected);
        const year = current.getUTCFullYear(), month = current.getUTCMonth();
        byId("month-name").textContent = year + "年" + (month + 1) + "月";
        byId("month-prev").disabled = year === 1000 && month === 0;
        byId("month-next").disabled = year === 9999 && month === 11;
        const first = new Date(Date.UTC(year, month, 1));
        const start = 1 - mondayOffset(first);
        const keepFocus = grid.contains(document.activeElement);
        const days = document.createDocumentFragment();
        for (let i = 0; i < 42; i++) {
            const date = new Date(Date.UTC(year, month, start + i));
            const b = document.createElement("button");
            days.append(b);
            if (!inRange(date)) { b.disabled = true; continue; }
            const key = keyOf(date);
            const count = counts.get(key);
            const label = key + " " + weekdays[date.getUTCDay()] +
                (count ? "，共 " + count.all + " 项，已完成 " + count.done + " 项" : "");
            b.dataset.day = key;
            b.textContent = date.getUTCDate();
            b.setAttribute("aria-label", label);
            b.title = label;
            b.setAttribute("aria-pressed", key === selected);
            b.tabIndex = key === selected ? 0 : -1;
            if (key === today) b.setAttribute("aria-current", "date");
            if (date.getUTCMonth() !== month) b.classList.add("adjacent");
            if (count) b.classList.add(count.done === count.all ? "finished" : "planned");
        }
        grid.replaceChildren(days);
        if (keepFocus) grid.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        const count = counts.get(selected);
        const label = (month + 1) + "月" + current.getUTCDate() + "日";
        byId("list-title").textContent = label;
        byId("day-progress").textContent = weekdays[current.getUTCDay()] +
            (selected === today ? " · 今天" : "") +
            (ready && count ? " · 已完成 " + count.done + "/" + count.all : "");
        byId("quick-title").setAttribute("aria-label", "为" + label + "添加待办");
    }
    return {
        paint,
        get selected() { return selected; },
        set selected(value) { selected = value; },
    };
}
