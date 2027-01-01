// Only the owner session can reach this handler. Opaque IDs, versions and timestamps
// allow conflict checks before modifying individual encrypted records.
export const taskKey = "task:v1:";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const context = (id, version) => new TextEncoder().encode(taskKey + id + ":" + version);

function validDate(value) {
    if (value === "") return true;
    if (typeof value !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export async function taskApi(req, { auth, hash, key, encrypt, decrypt, headers }) {
    const empty = status => new Response(null, { status, headers });
    const json = body => Response.json(body, { headers });
    const open = async ({ sealed, id, version, created, updated }) => ({
        id, version, created, updated, ...await decrypt(key, sealed, context(id, version)),
    });
    async function failure(result) {
        if (result.status !== 409) return empty(result.status);
        // Send the latest version from the same atomic read that rejected this edit.
        const current = result.current ? await open(result.current) : null;
        return Response.json({ current }, { headers, status: 409 });
    }
    const origin = req.headers.get("Origin");
    if (origin && origin !== new URL(req.url).origin) return empty(403);
    if (req.method === "GET") {
        const rows = await auth.listTasks(hash);
        if (!rows) return empty(401);
        return json(await Promise.all(rows.map(open)));
    }
    if (req.method !== "POST" && req.method !== "DELETE") return empty(405);
    if (!origin) return empty(403);
    if (req.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") return empty(415);
    if (Number(req.headers.get("Content-Length")) > 32768) return empty(413);
    const data = await req.json().catch(() => null);
    if (!data || typeof data.id !== "string" || !uuid.test(data.id)) return empty(400);
    const { id, version, title, note, due, important, done } = data;
    if (version !== null && (typeof version !== "string" || !uuid.test(version))) return empty(400);
    if (req.method === "DELETE") {
        if (!version) return empty(400);
        const result = await auth.writeTask(hash, id, version, null);
        return result.status === 204 ? empty(204) : failure(result);
    }
    if (typeof title !== "string" || !title.trim() || title.length > 180 ||
        typeof note !== "string" || note.length > 4000 || !validDate(due) ||
        typeof important !== "boolean" || typeof done !== "boolean") return empty(400);
    const fields = { title: title.trim(), note: note.trim(), due, important, done };
    const next = crypto.randomUUID();
    const sealed = await encrypt(key, fields, context(id, next));
    const result = await auth.writeTask(hash, id, version, { version: next, sealed });
    if (result.status !== 200) return failure(result);
    return json({ id, version: next, ...result.times, ...fields });
}
