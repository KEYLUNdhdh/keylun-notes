const loadVisitors = (() => {
    const el = id => document.getElementById(id);
    const buttons = document.querySelectorAll("#visitors [data-days]");
    const region = new Intl.DisplayNames(["zh-CN"], { type: "region" });
    const format = n => n.toLocaleString("zh-CN");
    const date = day => new Date(day * 86400000).toISOString().slice(5, 10).replace("-", "/");
    let report, span = 7, sequence = 0;
    const node = (tag, text = "") => {
        const element = document.createElement(tag);
        element.textContent = text;
        return element;
    };
    function rank(list, rows, name) {
        const sums = new Map();
        for (const row of rows) {
            const key = row.path ?? row.label;
            const item = sums.get(key) || { ...row, n: 0 };
            item.n += row.n;
            sums.set(key, item);
        }
        const items = [...sums.values()].sort((a,b) => b.n - a.n).slice(0,10);
        list.replaceChildren();
        for (const row of items) {
            const li = node("li"), label = node(row.path ? "a" : "span", name(row));
            if (row.path) {
                label.href = "https://keylun.top" + row.path;
                label.target = "_blank";
                label.rel = "noreferrer";
            }
            li.append(label, node("strong", format(row.n)));
            list.append(li);
        }
        if (!items.length) list.append(node("li", "暂无记录"));
    }
    function draw() {
        if (!report) return;
        const today = report.days.at(-1);
        const days = report.days.filter(d => d.day > today.day - span);
        const views = days.reduce((n,d) => n + d.views, 0);
        el("visit-today").textContent = format(today.visitors);
        el("visit-views").textContent = format(today.views);
        el("period-label").textContent = span === 1 ? "今日文章浏览" : "近 " + span + " 天浏览量";
        el("visit-total").textContent = format(span === 1 ? today.posts.reduce((n,p) => n + p.n,0) : views);
        el("visit-empty").hidden = views > 0;
        el("visit-chart").hidden = span === 1 || !views;
        const bars = el("visit-bars");
        bars.replaceChildren();
        const peak = Math.max(1, ...days.map(d => d.views));
        const describe = d => date(d.day) + "　访客 " + format(d.visitors) + " · 浏览量 " + format(d.views);
        el("visit-point").textContent = describe(today);
        for (let i = span - 1; i >= 0; i--) {
            const day = today.day - i;
            const d = days.find(item => item.day === day) || { day, visitors: 0, views: 0 };
            const button = node("button");
            button.setAttribute("aria-label", describe(d));
            button.title = describe(d);
            button.onfocus = button.onmouseenter = button.onclick = () => {
                el("visit-point").textContent = describe(d);
            };
            // SVG attributes work without unsafe-inline styling in the private CSP.
            const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            svg.setAttribute("viewBox", "0 0 24 100");
            svg.setAttribute("preserveAspectRatio", "none");
            svg.setAttribute("aria-hidden", "true");
            for (const [x,n] of [[1,d.visitors],[13,d.views]]) {
                const bar = document.createElementNS(svg.namespaceURI,"rect");
                const h = n ? Math.max(2, n * 98 / peak) : 0;
                for (const [attr,v] of Object.entries({x, y:100-h, width:10, height:h, rx:1})) bar.setAttribute(attr, v);
                svg.append(bar);
            }
            button.append(svg, node("small", span === 7 || i % 7 === 0 ? date(day) : ""));
            bars.append(button);
        }
        rank(el("visit-posts"), days.flatMap(d => d.posts), row => row.title || row.path);
        rank(el("visit-sources"), days.flatMap(d => d.sources), row => row.label || "直接访问或来源未知");
        rank(el("visit-regions"), days.flatMap(d => d.countries), row =>
            row.label === "XX" ? "未知" : region.of(row.label));
    }
    for (const button of buttons) button.onclick = () => {
        span = Number(button.dataset.days);
        for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
        draw();
    };
    async function load() {
        const seq = ++sequence;
        const status = el("visit-status");
        el("visit-login").hidden = true;
        status.textContent = "正在读取访客统计…";
        try {
            const r = await fetch("/api/visitors", { cache: "no-store" });
            if (seq !== sequence) return;
            if (!r.ok) {
                el("visit-login").hidden = r.status !== 401;
                throw Error();
            }
            const data = await r.json();
            if (seq !== sequence) return;
            report = data;
            draw();
            el("visit-data").hidden = false;
            status.textContent = "更新于 " + new Date(report.now).toLocaleTimeString("zh-CN", { timeZone: "Asia/Shanghai" });
        } catch {
            if (seq !== sequence) return;
            report = null;
            el("visit-data").hidden = true;
            status.textContent = el("visit-login").hidden ? "读取统计失败，请刷新重试。" : "登录已过期。";
        }
    }
    el("visit-refresh").onclick = load;
    return load;
})();
