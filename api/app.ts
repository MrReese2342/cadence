import express, { type ErrorRequestHandler, type Response } from "express";
import { DatabaseError, type Pool } from "pg";
import { ZodError } from "zod";
import { trackingStore } from "./store.js";
import { browserAuth } from "./auth.js";
import {
  entryBody,
  entryFilters,
  identifier,
  quickAddBody,
  trackerBody,
} from "./validation.js";

type AccountResponse = Response<
  unknown,
  { store: ReturnType<typeof trackingStore> }
>;

function sendRow(res: Response, row: unknown, status = 200) {
  if (!row) return res.status(404).json({ error: "Record not found" });
  if (status === 204) return res.status(204).end();
  return res.status(status).json(row);
}

const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    res.status(400).json({
      error: "Invalid request",
      issues: error.issues.map(({ path, message }) => ({
        field: path.join("."),
        message,
      })),
    });
  } else if (error instanceof DatabaseError && error.code === "23503") {
    // Missing and other-account trackers have the same public response.
    res.status(404).json({ error: "Tracker not found" });
  } else if (error?.status === 413) {
    res.status(413).json({ error: "Request body too large" });
  } else if (error?.status === 415) {
    res.status(415).json({ error: "Unsupported content type" });
  } else if (error?.status === 400) {
    res.status(400).json({ error: "Malformed request" });
  } else {
    console.error(
      "API request failed",
      error instanceof DatabaseError ? error.code : "unexpected error",
    );
    res.status(500).json({ error: "Request failed" });
  }
};

// Keep app creation separate from opening the port so tests can run a real
// HTTP server on an ephemeral port with their own database and sessions.
export type Access =
  { origin: string } | { tutorialTokens: ReadonlyMap<string, string> };

export function createApp(pool: Pool, access: Access) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });

  app.use(
    "/api",
    (req, res, next) => {
      if (["POST", "PUT"].includes(req.method) && !req.is("application/json")) {
        res.status(415).json({ error: "Send an application/json body" });
        return;
      }
      next();
    },
    express.json({ limit: "16kb" }),
  );
  if ("origin" in access) {
    app.use("/api", browserAuth(pool, access.origin));
  } else {
    // The standalone command-line tutorial uses throwaway accounts only.
    app.use("/api", (req, res, next) => {
      const bearer = /^Bearer ([^\s]+)$/i.exec(req.get("authorization") ?? "");
      const account = bearer && access.tutorialTokens.get(bearer[1]);
      if (!account) {
        res
          .set("WWW-Authenticate", "Bearer")
          .status(401)
          .json({ error: "Authentication required" });
        return;
      }
      res.locals.store = trackingStore(pool, account);
      next();
    });
  }

  app.get("/api/quick-add", async (_req, res: AccountResponse) => {
    res.json(await res.locals.store.quickTrackers());
  });
  app.put("/api/quick-add", async (req, res: AccountResponse) => {
    const { id, unit, value } = quickAddBody.parse(req.body);
    sendRow(res, await res.locals.store.setQuickAdd(id, unit, value));
  });
  app.get("/api/trackers", async (_req, res: AccountResponse) => {
    res.json(await res.locals.store.trackers());
  });
  app.get("/api/trackers/:id", async (req, res: AccountResponse) => {
    const { id } = identifier.parse(req.params);
    sendRow(res, await res.locals.store.tracker(id));
  });
  app.post("/api/trackers", async (req, res: AccountResponse) => {
    const { first, ...tracker } = await res.locals.store.createTracker(
      trackerBody.parse(req.body),
    );
    if (first) res.set("X-Cadence-First-Tracker", "1");
    res
      .location("/api/trackers/" + tracker.id)
      .status(201)
      .json(tracker);
  });
  app.put("/api/trackers/:id", async (req, res: AccountResponse) => {
    const { id } = identifier.parse(req.params);
    sendRow(
      res,
      await res.locals.store.replaceTracker(id, trackerBody.parse(req.body)),
    );
  });
  app.delete("/api/trackers/:id", async (req, res: AccountResponse) => {
    const { id } = identifier.parse(req.params);
    sendRow(res, await res.locals.store.deleteTracker(id), 204);
  });

  app.get("/api/entries", async (req, res: AccountResponse) => {
    const filters = entryFilters.parse(req.query);
    res.json(await res.locals.store.entries(filters));
  });
  app.get("/api/entries/:id", async (req, res: AccountResponse) => {
    const { id } = identifier.parse(req.params);
    sendRow(res, await res.locals.store.entry(id));
  });
  app.post("/api/entries", async (req, res: AccountResponse) => {
    const entry = await res.locals.store.createEntry(entryBody.parse(req.body));
    res
      .location("/api/entries/" + entry.id)
      .status(201)
      .json(entry);
  });
  app.put("/api/entries/:id", async (req, res: AccountResponse) => {
    const { id } = identifier.parse(req.params);
    sendRow(
      res,
      await res.locals.store.replaceEntry(id, entryBody.parse(req.body)),
    );
  });
  app.delete("/api/entries/:id", async (req, res: AccountResponse) => {
    const { id } = identifier.parse(req.params);
    sendRow(res, await res.locals.store.deleteEntry(id), 204);
  });
  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });
  app.use(errors);
  return app;
}
