import assert from "node:assert/strict";
import test from "node:test";
import { totalsThrough, valid } from "../model.ts";
import { listen } from "./listen.ts";
import { inSandbox } from "./sandbox.mjs";

const magnesium = {
  name: "Magnesium",
  unit: "mg",
  goal: 0,
  weekly: false,
  bar: true,
  color: "#73edc4",
  icon: 6,
};
const day = "2024-02-29";

await test("Cadence HTTP API with PostgreSQL", async (t) => {
  await inSandbox(async (pool, sessions) => {
    const [alice, bob] = sessions.keys();
    const server = await listen(pool, sessions, 0);
    const base = `http://127.0.0.1:${server.address().port}/api`;
    async function request(
      path,
      { method = "GET", token = alice, body, status = 200, first } = {},
    ) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(token && { Authorization: "Bearer " + token }),
          "Content-Type": "application/json",
        },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
      if (first !== undefined)
        assert.equal(
          response.headers.get("X-Cadence-First-Tracker"),
          first ? "1" : null,
        );
      const raw = await response.text();
      assert.equal(
        response.status,
        status,
        method + " " + path + " returned " + raw,
      );
      if (status === 204) return assert.equal(raw, "");
      assert.match(response.headers.get("content-type"), /application\/json/);
      const result = JSON.parse(raw);
      if (status === 201)
        assert.equal(
          response.headers.get("location"),
          "/api" + path + "/" + result.id,
        );
      return result;
    }

    try {
      await t.test(
        "Health is public, personal routes require a known token",
        async () => {
          assert.deepEqual(await request("/health", { token: null }), {
            status: "ok",
          });
          await request("/trackers", { token: null, status: 401 });
          await request("/entries", { token: "unknown", status: 401 });
          await request("/unknown", { status: 404 });
        },
      );

      await t.test(
        "Tracker and entry lifecycle preserves amounts, dates and split logs",
        async () => {
          const tracker = await request("/trackers", {
            method: "POST",
            first: true,
            body: magnesium,
            status: 201,
          });
          const path = "/trackers/" + tracker.id;
          assert.deepEqual(await request(path), {
            ...magnesium,
            id: tracker.id,
          });
          const body = { ...magnesium, name: "Sam's magnesium", goal: 150.25 };
          assert.deepEqual(await request(path, { method: "PUT", body }), {
            ...body,
            id: tracker.id,
          });
          const log = { tracker: tracker.id, date: day, value: 30.25 };
          const first = await request("/entries", {
            method: "POST",
            body: log,
            status: 201,
          });
          const second = await request("/entries", {
            method: "POST",
            body: log,
            status: 201,
          });
          assert.notEqual(first.id, second.id);
          const entryPath = "/entries/" + first.id;
          assert.deepEqual(await request(entryPath), { ...log, id: first.id });
          await request(entryPath, {
            method: "PUT",
            body: { ...log, value: 50 },
          });
          const entries = await request(
            `/entries?tracker=${tracker.id}&from=${day}&to=${day}`,
          );
          assert.equal(entries.length, 2);
          assert.equal(totalsThrough(tracker, entries, day).get(day), 80.25);
          assert.equal(
            valid({ trackers: await request("/trackers"), entries }),
            true,
          );
          assert.deepEqual(await request("/entries?from=2024-03-01"), []);
          assert.deepEqual(await request("/entries?to=2024-02-28"), []);
          assert.deepEqual(await request("/entries?tracker=0"), []);
          await request(entryPath, { method: "DELETE", status: 204 });
          await request(entryPath, { status: 404 });
          assert.deepEqual(await request("/entries"), [second]);
          await request(path, { method: "DELETE", status: 204 });
          await request(path, { status: 404 });
          assert.deepEqual(await request("/entries"), []);
        },
      );

      await t.test(
        "Malformed JSON and invalid fields never write data",
        async () => {
          const plainText = await fetch(base + "/entries", {
            method: "POST",
            headers: { Authorization: "Bearer " + alice },
            body: "not JSON",
          });
          assert.equal(plainText.status, 415);
          await plainText.text();
          for (const body of [
            "{",
            { ...magnesium, name: " " },
            { ...magnesium, goal: -1 },
            { ...magnesium, icon: 34 },
            { ...magnesium, color: "red" },
            { ...magnesium, account_id: sessions.get(bob) },
          ]) {
            await request("/trackers", { method: "POST", body, status: 400 });
          }
          await request("/trackers", {
            method: "POST",
            body: "x".repeat(17000),
            status: 413,
          });
          for (const invalid of [
            { value: 0 },
            { value: "5" },
            { date: "2025-02-29" },
            { id: "fake" },
          ]) {
            const result = await request("/entries", {
              method: "POST",
              body: { tracker: "0", date: day, value: 1, ...invalid },
              status: 400,
            });
            assert.ok(result.issues.length);
          }
          await request("/entries?from=2025-01-03&to=2025-01-01", {
            status: 400,
          });
          assert.equal((await request("/trackers")).length, 6);
          assert.deepEqual(await request("/entries"), []);
        },
      );

      await t.test(
        "Deleting a tracker does not reset the first creation milestone",
        async () => {
          const another = await request("/trackers", {
            method: "POST",
            body: magnesium,
            status: 201,
            first: false,
          });
          await request("/trackers/" + another.id, {
            method: "DELETE",
            status: 204,
          });
        },
      );

      await t.test(
        "A failed write rolls back and the next account can reuse the connection",
        async () => {
          const tracker = await request("/trackers", {
            token: bob,
            method: "POST",
            first: true,
            body: magnesium,
            status: 201,
          });
          const path = "/trackers/" + tracker.id;
          await request(path, { status: 404 });
          await request(path, { method: "PUT", body: magnesium, status: 404 });
          await request(path, { method: "DELETE", status: 404 });
          const body = { tracker: tracker.id, date: day, value: 9 };
          await request("/entries", { method: "POST", body, status: 404 });
          const entry = await request("/entries", {
            token: bob,
            method: "POST",
            body,
            status: 201,
          });
          const entryPath = "/entries/" + entry.id;
          await request(entryPath, { status: 404 });
          await request(entryPath, {
            method: "PUT",
            body: { ...body, tracker: "0" },
            status: 404,
          });
          await request(entryPath, { method: "DELETE", status: 404 });
          assert.deepEqual(await request("/entries", { token: bob }), [entry]);
          const state = await pool.query(
            "SELECT NULLIF(current_setting('cadence.account_id', true),'') AS id",
          );
          assert.equal(state.rows[0].id, null);
        },
      );

      await t.test(
        "Concurrent requests with the same tracker ID stay separate",
        async () => {
          const steps = async (token, value) =>
            request("/entries", {
              token,
              method: "POST",
              body: { tracker: "0", date: day, value },
              status: 201,
            });
          const [a, b] = await Promise.all([
            steps(alice, 6000),
            steps(bob, 2500),
          ]);
          assert.deepEqual(await request("/entries?tracker=0"), [a]);
          assert.deepEqual(
            await request("/entries?tracker=0", { token: bob }),
            [b],
          );
          await request("/trackers/0", { method: "DELETE", status: 204 });
          assert.deepEqual(
            await request("/entries?tracker=0", { token: bob }),
            [b],
          );
        },
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
