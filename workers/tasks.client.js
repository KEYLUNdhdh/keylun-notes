// This script runs only inside the authenticated page. Keep drafts and the undo entry in memory.
(() => {
    const $ = id => document.getElementById(id);
    const editor = $("editor");
    const filters = [...document.querySelectorAll("[data-filter]")];
    const labels = { open: "我的待办", today: "今天到期", star: "重要待办", done: "已完成" };
    const hints = {
        open: ["暂无待办", "写下第一件事，按回车即可添加。"],
        today: ["今天没有到期的待办", "在这里添加会自动设为今天到期。"],
        star: ["还没有重要待办", "点亮待办右侧的星标，就能在这里找到它。"],
        done: ["还没有完成记录", "勾选待办后，可以在这里查看或恢复。"],
    };
    let items = [], filter = "open", editing, undo, busy = false, ready = false, serial = 0;
    let today, calendarView = false;
    const calendar = createCalendar($, () => {
        $("search").value = "";
        if (!busy && !undo && ready && $("retry").hidden) feedback();
        render();
    });
    const dateString = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")].join("-");
    const matches = {
        open: item => !item.done,
        today: item => !item.done && item.due === today,
        star: item => !item.done && item.important,
        done: item => item.done,
    };
    function feedback(text = "", mode = "") {
        const modal = editor.open;
        const message = $(modal ? "edit-msg" : "status");
        message.textContent = text;
        message.parentNode.classList.toggle("error", Boolean(mode));
        $(modal ? "edit-login" : "sign-in").hidden = mode !== "login";
        if (!modal) {
            $("retry").hidden = mode !== "error";
            $("undo").hidden = !undo || !!mode;
        }
    }
    function render() {
        const now = new Date();
        today = dateString(now);
        $("day").textContent = now.toLocaleDateString("zh-CN", { month: "long", day: "numeric" });
        $("weekday").textContent = now.toLocaleDateString("zh-CN", { weekday: "long" });
        $("quick").hidden = !calendarView && filter === "done";
        $("day-progress").hidden = !calendarView;
        if (calendarView) {
            calendar.paint(items, today, ready);
            $("quick-title").placeholder = "添加当天待办…";
        } else {
            $("list-title").textContent = labels[filter];
            $("quick-title").setAttribute("aria-label", "待办标题");
            $("quick-title").placeholder = ({ today: "添加今天的待办…", star: "添加重要待办…" })[filter] || "添加一条待办…";
        }
        for (const button of filters) {
            const key = button.dataset.filter;
            button.setAttribute("aria-pressed", key === filter);
            const count = items.filter(matches[key]).length;
            button.querySelector("span").textContent = ready ? count : "–";
            if (key === "open") {
                $("pending").textContent = count;
                $("pending").hidden = !count;
            }
        }
        const query = $("search").value.trim().toLowerCase();
        const rows = items.filter(t => (calendarView ? t.due === calendar.selected : matches[filter](t)) &&
            (t.title + "\n" + t.note).toLowerCase().includes(query));
        rows.sort((a, b) => calendarView ? a.done - b.done || b.important - a.important || b.created - a.created :
            filter === "done" ? b.updated - a.updated :
            (a.due || "z").localeCompare(b.due || "z") || b.important - a.important || b.created - a.created);
        $("rows").replaceChildren(...rows.map(row));
        $("empty").hidden = !ready || rows.length > 0;
        const [title, hint] = query ? ["没有匹配的待办", "换个关键词试试。"] :
            calendarView ? ["当天暂无安排", "在上方输入标题，即可添加到这一天。"] : hints[filter];
        $("empty-title").textContent = title;
        $("empty-hint").textContent = hint;
    }
    function row(item) {
        const li = $("row").content.firstElementChild.cloneNode(true);
        const [toggle, summary, star] = li.querySelectorAll("button");
        toggle.setAttribute("aria-checked", item.done);
        toggle.setAttribute("aria-label", (item.done ? "恢复待办 " : "完成 ") + item.title);
        toggle.onclick = () => save({ ...item, done: !item.done }, "toggle");
        summary.querySelector("strong").textContent = item.title;
        summary.querySelector(".preview").textContent = item.note;
        summary.setAttribute("aria-label", "编辑 " + item.title);
        summary.onclick = () => showEditor(item);
        const due = summary.querySelector("time");
        due.hidden = !item.due || calendarView;
        if (item.due) {
            const past = !item.done && item.due < today;
            due.dateTime = item.due;
            due.className = past ? "late" : item.due === today ? "now" : "";
            due.textContent = item.due === today ? "今天到期" : (past ? "已逾期 · " : "截止 ") + item.due;
        }
        star.setAttribute("aria-pressed", item.important);
        star.setAttribute("aria-label", (item.important ? "取消重要 " : "标为重要 ") + item.title);
        star.onclick = () => save({ ...item, important: !item.important }, "star");
        return li;
    }
    function switchPage() {
        const page = ["#calendar", "#tasks", "#visitors"].includes(location.hash) ? location.hash : "#goals";
        if (calendarView !== (page === "#calendar")) $("search").value = "";
        calendarView = page === "#calendar";
        $("calendar").hidden = !calendarView;
        $("lists").hidden = calendarView;
        $("tasks").classList.toggle("calendar-view", calendarView);
        if (editor.open) editor.close();
        $("goals").hidden = page !== "#goals";
        $("tasks").hidden = page !== "#tasks" && !calendarView;
        $("visitors").hidden = page !== "#visitors";
        if (page === "#visitors") loadVisitors();
        for (const link of document.querySelectorAll(".switch a")) {
            if (link.hash === page) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        }
        render();
        window.scrollTo(0, 0);
    }
    function draft() {
        return { id: crypto.randomUUID(), version: null, title: $("quick-title").value, note: "",
            due: calendarView ? calendar.selected : filter === "today" ? dateString(new Date()) : "",
            important: !calendarView && filter === "star", done: false };
    }
    function showEditor(item) {
        if (busy) return;
        editing = item;
        $("editor-heading").textContent = item.version ? "编辑待办" : "新建待办";
        $("title").value = item.title;
        $("note").value = item.note;
        $("due").value = item.due;
        $("important").checked = item.important;
        $("remove").hidden = !item.version;
        $("save").textContent = "保存";
        editor.showModal();
        feedback();
        $(item.title ? "note" : "title").focus();
    }
    async function api(method, body) {
        const response = await fetch("/api/tasks", {
            method, mode: "same-origin", cache: "no-store", redirect: "error",
            ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        });
        if (response.status === 409) {
            const { current } = await response.json();
            items = items.filter(t => t.id !== body.id);
            if (current) items.push(current);
            undo = null;
            render();
        }
        if (!response.ok) throw response.status;
        return response.status === 204 ? null : response.json();
    }
    function problem(code, writing) {
        if (code === 401) {
            items = [];
            ready = false;
            undo = null;
            render();
            feedback("登录已过期，请在新标签页登录后回来。", "login");
        } else if (code === 409) {
            if (editor.open) {
                editing = { ...editing, id: crypto.randomUUID(), version: null };
                $("remove").hidden = true;
                $("save").textContent = "另存为新待办";
                feedback("其他设备已更改这条待办。你的输入已保留，可以另存一条。", "conflict");
            } else feedback("这条待办已在别处更改，已显示最新内容。", "conflict");
        } else {
            feedback(writing ? "未能确认保存，请检查网络后再试。" : "读取失败，请检查网络。", "error");
        }
    }
    async function refresh() {
        if (busy) return;
        const request = ++serial;
        try {
            const data = await api("GET");
            if (request !== serial) return;
            items = data;
            ready = true;
            render();
            if (!editor.open && (!undo || !$("retry").hidden)) feedback();
        } catch (err) {
            if (request === serial) problem(err, false);
        }
    }
    async function save(item, action) {
        if (busy) return;
        busy = true;
        const request = ++serial;
        const deleting = action === "delete";
        const originalDay = calendarView && calendar.selected;
        const controls = document.querySelectorAll("#quick input, #quick button, #edit button, #edit input, #edit textarea, #undo");
        controls.forEach(el => { el.disabled = true; });
        feedback("正在保存…");
        try {
            const saved = deleting ? await api("DELETE", { id: item.id, version: item.version }) : await api("POST", item);
            if (request !== serial) return;
            const changedDay = originalDay && calendarView && originalDay === calendar.selected &&
                (action === "create" || action === "edit") && saved.due !== originalDay;
            if (changedDay && saved.due) calendar.selected = saved.due;
            if (editor.open) editor.close();
            items = items.filter(t => t.id !== item.id);
            if (saved) items.push(saved);
            if (action === "create") {
                $("quick-title").value = "";
                $("search").value = "";
                if (!calendarView && !matches[filter](saved)) filter = "open";
            }
            undo = deleting ? { ...item, version: null } :
                action === "toggle" ? { ...saved, done: !saved.done } : null;
            render();
            feedback(changedDay && !saved.due ? "已保存到清单，未设日期。" :
                deleting ? "已删除" : action === "toggle" ? (saved.done ? "已完成" : "已恢复待办") :
                action === "undo" ? "已撤销" : "已保存");
        } catch (err) {
            if (request === serial) problem(err, true);
        } finally {
            busy = false;
            controls.forEach(el => { el.disabled = false; });
            if (action === "create" && !editor.open) $("quick-title").focus();
        }
    }
    $("quick").onsubmit = event => {
        event.preventDefault();
        const item = draft();
        if (item.title.trim()) save(item, "create");
        else $("quick-title").focus();
    };
    $("edit").onsubmit = event => {
        event.preventDefault();
        if (!$("title").value.trim()) return $("title").focus();
        save({ ...editing, title: $("title").value, note: $("note").value, due: $("due").value,
            important: $("important").checked }, editing.version ? "edit" : "create");
    };
    $("note").onkeydown = event => {
        if (!event.isComposing && event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            $("edit").requestSubmit();
        }
    };
    $("detail").onclick = () => showEditor(draft());
    $("close").onclick = $("cancel").onclick = () => editor.close();
    editor.oncancel = e => { if (busy) e.preventDefault(); };
    editor.onclose = () => { $("edit").reset(); editing = null; };
    $("remove").onclick = () => save(editing, "delete");
    $("undo").onclick = () => { if (undo) save(undo, "undo"); };
    $("retry").onclick = refresh;
    $("search").oninput = render;
    for (const button of filters) button.onclick = () => {
        filter = button.dataset.filter;
        render();
    };
    addEventListener("hashchange", () => { switchPage(); if (!$("tasks").hidden) refresh(); });
    addEventListener("focus", refresh);
    addEventListener("online", refresh);
    addEventListener("pagehide", () => {
        serial++;
        items = [];
        undo = editing = null;
        document.body.replaceChildren();
    });
    addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
    switchPage();
    refresh();
})();
