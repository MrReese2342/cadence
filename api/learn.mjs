import { listen } from "./listen.ts";
import { inSandbox } from "./sandbox.mjs";

// Make the same HTTP calls a frontend would make. The token stays in memory.
await inSandbox(async (pool, sessions) => {
  const token = sessions.keys().next().value;
  const server = await listen(pool, sessions, 0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function send(method, path, expected, body) {
    console.log("\n" + method, "/api" + path);
    if (body) console.log(JSON.stringify(body));
    const response = await fetch(base + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json();
    console.log(response.status, response.statusText, data ?? "");
    if (response.status !== expected)
      throw new Error("Unexpected HTTP response");
    return data;
  }
  try {
    console.log("\n1. Read the Steps tracker. Its ID is a string.");
    const tracker = await send("GET", "/trackers/0", 200);
    console.log(
      "\n2. Save two separate amounts for the same day. Compare their IDs.",
    );
    const entry = { tracker: tracker.id, date: "2026-03-05", value: 6000 };
    await send("POST", "/entries", 201, entry);
    const later = await send("POST", "/entries", 201, {
      ...entry,
      value: 4000,
    });
    console.log(
      "\n3. Try a string instead of a number. The API should reject it.",
    );
    await send("POST", "/entries", 400, { ...entry, value: "500" });
    console.log("\n4. Fetch the saved entries. How many survived validation?");
    const saved = await send(
      "GET",
      "/entries?tracker=0&from=2026-03-05&to=2026-03-05",
      200,
    );
    console.log(
      "Total steps",
      saved.reduce((total, row) => total + row.value, 0),
    );
    console.log("\n5. Delete one log. A successful 204 has no response body.");
    await send("DELETE", "/entries/" + later.id, 204);
    await send("GET", "/entries?tracker=0", 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
