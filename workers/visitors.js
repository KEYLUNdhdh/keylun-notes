import { dayNumber, midnight } from "./visit-cookies.js";

// This instance has its own SQLite database, separate from the owner's SpaceAuth instance.
// Keep browser identifiers for today only. Past days contain counts, not browsing histories.
function totals(sql, day) {
    const rows = (q) => sql.exec(q, day).toArray();
    return {
        day,
        ...rows("SELECT count(DISTINCT browser) AS visitors, coalesce(sum(views),0) AS views FROM views WHERE day=?")[0],
        posts: rows("SELECT path, max(title) AS title, sum(views) AS n FROM views WHERE day=? AND path LIKE '/posts/%' GROUP BY path"),
        sources: rows("SELECT source AS label, count(*) AS n FROM browsers WHERE day=? GROUP BY source"),
        countries: rows("SELECT country AS label, count(*) AS n FROM browsers WHERE day=? GROUP BY country"),
    };
}

function prepare(storage, day) {
    const sql = storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS browsers(day INTEGER, browser TEXT, country TEXT, source TEXT, PRIMARY KEY(day,browser))");
    sql.exec("CREATE TABLE IF NOT EXISTS views(day INTEGER, browser TEXT, path TEXT, title TEXT, views INTEGER, PRIMARY KEY(day,browser,path))");
    sql.exec("CREATE TABLE IF NOT EXISTS history(day INTEGER PRIMARY KEY, counts TEXT)");
    for (const { day: past } of sql.exec("SELECT DISTINCT day FROM browsers WHERE day < ?", day).toArray()) {
        sql.exec("INSERT OR REPLACE INTO history VALUES(?,?)", past, JSON.stringify(totals(sql, past)));
        sql.exec("DELETE FROM views WHERE day=?", past);
        sql.exec("DELETE FROM browsers WHERE day=?", past);
    }
    sql.exec("DELETE FROM history WHERE day < ?", day - 29);
    return sql;
}

export async function updateMetrics(storage, action, event, now = Date.now()) {
    const day = dayNumber(now);
    const sql = prepare(storage, day);
    if (action === "report") {
        const history = sql.exec("SELECT counts FROM history ORDER BY day").toArray().map(row => JSON.parse(row.counts));
        return { now, days: [...history, totals(sql, day)] };
    }
    if (action === "forget") {
        sql.exec("DELETE FROM views WHERE day=? AND browser=?", day, event.id);
        sql.exec("DELETE FROM browsers WHERE day=? AND browser=?", day, event.id);
        return;
    }
    if (action === "view") {
        if (event.day !== day) return;
        const { id, country, source, path, title } = event;
        sql.exec("INSERT OR IGNORE INTO browsers VALUES(?,?,?,?)", day, id, country, source);
        sql.exec(`INSERT INTO views VALUES(?,?,?,?,1)
            ON CONFLICT(day,browser,path) DO UPDATE SET views=views+1`, day, id, path, title);
    }
    if (action === "view" || sql.exec("SELECT 1 FROM history LIMIT 1").toArray().length) {
        const next = midnight(day);
        if (await storage.getAlarm() !== next) await storage.setAlarm(next);
    }
}
