import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Test against the real Worker and SQLite-backed object with two simulated owner sessions.
export async function testTasks({ mf, origin, session, other }) {
    const call = (cookie, method = "GET", data, source = origin, contentType = "application/json") =>
        mf.dispatchFetch(origin + "/api/tasks", {
            method, headers: { Cookie: cookie, Origin: source, "Content-Type": contentType },
            body: data && JSON.stringify(data),
        });
    const list = async cookie => {
        const response = await call(cookie);
        assert.equal(response.status, 200);
        assert(response.headers.get("cache-control").includes("no-store"));
        assert(!response.headers.has("access-control-allow-origin"));
        return response.json();
    };
    const input = { id: randomUUID(), version: null, title: "  <test>  ", note: "line one\n测试 & </script>",
        due: "2028-02-29", done: false, important: true };
    assert.deepEqual(await list(session), []);
    for (const method of ["POST", "DELETE"]) {
        assert.equal((await call("", method, input)).status, 401);
        assert.equal((await call("__Host-space-session=fake", method, input)).status, 401);
        for (const source of ["", "https://keylun.top", "https://invalid.example"]) {
            assert.equal((await call(session, method, input, source)).status, 403);
        }
    }
    assert.equal((await call(session, "POST", input, origin, "text/plain")).status, 415);
    for (const patch of [{ id: "app" }, { title: " " }, { title: "a".repeat(181) }, { due: "2027-02-29" },
        { due: "2028-18-15" }, { note: "a".repeat(4001) }, { done: 1 }, { important: null }, { version: false }]) {
        assert.equal((await call(session, "POST", { ...input, ...patch })).status, 400);
    }
    assert.deepEqual(await list(other), []);
    const created = await (await call(session, "POST", input)).json();
    assert.equal(created.title, "<test>");
    assert.equal(created.note, input.note);
    assert(created.version && created.important && !created.done);
    assert.deepEqual(await list(other), [created]);
    assert.equal((await call(other, "POST", input)).status, 409);
    const changes = await Promise.all([
        call(session, "POST", { ...created, note: "first" }),
        call(other, "POST", { ...created, note: "second" }),
    ]);
    assert.deepEqual(changes.map(r => r.status).sort(), [200, 409]);
    const edited = await changes.find(r => r.ok).json();
    assert.deepEqual(await changes.find(r => r.status === 409).json(), { current: edited });
    assert.equal(edited.created, created.created);
    assert.notEqual(edited.version, created.version);
    assert.equal((await call(session, "DELETE", created)).status, 409);
    assert.deepEqual(await list(session), [edited]);
    const done = await (await call(session, "POST", { ...edited, done: true, important: false, due: "" })).json();
    assert.equal(done.done, true);
    assert.deepEqual(await list(other), [done]);
    assert.equal((await call(other, "DELETE", done)).status, 204);
    assert.deepEqual(await list(session), []);
    const stale = await call(session, "POST", done);
    assert.equal(stale.status, 409);
    assert.deepEqual(await stale.json(), { current: null });
    const restored = await (await call(session, "POST", { ...done, version: null })).json();
    assert.notEqual(restored.version, done.version);
    assert.equal((await call(other, "DELETE", done)).status, 409);
    assert.equal((await call(other, "DELETE", restored)).status, 204);
    console.log("Tasks passed session, origin, validation, two-device edits, deletion and restore checks.");
}
