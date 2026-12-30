import { createHash, randomBytes, randomUUID } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { hash, verify } from "@node-rs/argon2";
import { parse } from "cookie";
import { Router, type Request } from "express";
import { DatabaseError, type Pool, type PoolClient } from "pg";
import { z } from "zod";
import { initial, templates } from "../model.js";
import { withAccount } from "./database.js";
import { trackingStore } from "./store.js";
import { trackerBody } from "./validation.js";
import { notifications } from "./notifications.js";

const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(256),
});
const signup = credentials.extend({
  personalize: z.boolean().optional(),
  password: credentials.shape.password.refine(
    (s) => Array.from(s).length >= 12 && !!s.trim(),
    "Use at least 12 characters.",
  ),
});
const changePassword = z.strictObject({
  currentPassword: credentials.shape.password,
  password: signup.shape.password,
});

// Argon2id generates a unique salt for each password. High-entropy random
// secrets only need a digest for lookup, never store the cookie itself.
const passwordHash = (password: string) =>
  hash(password, {
    algorithm: 2,
    memoryCost: 32768,
    timeCost: 3,
    parallelism: 1,
  });
const secret = () => randomBytes(32).toString("base64url");
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const lifetime = 7 * 24 * 60 * 60 * 1000;

// Atomic updates share limits across workers and restarts. Store a digest
// of the rate-limit key instead of another copy of an email or IP address.
async function allowed(pool: Pool, key: string, limit: number) {
  const { rows } = await pool.query(
    `INSERT INTO cadence.auth_limits AS bucket VALUES ($1,1,now()+interval '10 minutes')
     ON CONFLICT (bucket) DO UPDATE SET
       attempts = CASE WHEN bucket.resets_at <= now() THEN 1 ELSE bucket.attempts+1 END,
       resets_at = CASE WHEN bucket.resets_at <= now() THEN excluded.resets_at ELSE bucket.resets_at END
     RETURNING attempts`,
    [digest(key)],
  );
  return rows[0].attempts <= limit;
}

async function seed(
  db: PoolClient,
  id: string,
  trackers = initial(false).trackers,
) {
  for (const t of trackers) {
    await db.query(
      `INSERT INTO cadence.trackers (account_id,id,name,unit,goal,weekly,bar,color,icon)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (account_id,id) DO NOTHING`,
      [id, t.id, t.name, t.unit, t.goal, t.weekly, t.bar, t.color, t.icon],
    );
  }
}

export const secureSessionCookie = "__Host-cadence";
const popupOrigins = new Set([
  "chrome-extension://amgebkgekkmnbaglhhndgiiemppfefjc", // Chrome Web Store
  "chrome-extension://hiicdalegadfnmkhokckadadpokhgnif", // Unpacked development build
]);

export function browserAuth(pool: Pool, origin: string) {
  const router = Router();
  const alerts = notifications(pool, origin);
  const secure = origin.startsWith("https://");
  // Browsers share cookies across ports. Keep local demos and the persistent
  // local dashboard independent, even when both use 127.0.0.1.
  const cookie = (req: Request) =>
    secure ? secureSessionCookie : "cadence-" + req.socket.localPort;
  const flags = { path: "/", httpOnly: true, secure, sameSite: "lax" as const };
  const tokenHash = (req: Request) =>
    digest(parse(req.headers.cookie ?? "")[cookie(req)] ?? "");
  const dummy = passwordHash(secret());

  router.use((req, res, next) => {
    const expected =
      origin === "loopback"
        ? "http://127.0.0.1:" + req.socket.localPort
        : origin;
    // Keep popup writes limited to entries and quick-add preferences.
    if (
      popupOrigins.has(req.get("Origin") ?? "") &&
      req.get("X-Cadence-Client") === "popup" &&
      ((req.method === "POST" && req.path === "/entries") ||
        (req.method === "PUT" && req.path === "/quick-add"))
    )
      return next();
    if (
      req.get("X-Cadence-Client") !== "dashboard" ||
      (req.get("Origin") && req.get("Origin") !== expected) ||
      (!["GET", "HEAD"].includes(req.method) && req.get("Origin") !== expected)
    ) {
      res.status(403).json({ error: "Request origin rejected." });
      return;
    }
    next();
  });

  // Keep the anonymous rate limit separate from persistent sign-in attempts.
  const views = new Map<string, number>();
  const reset = setInterval(() => views.clear(), 600_000);
  reset.unref();
  router.post("/visit", async (req, res) => {
    const key = digest(req.ip ?? "unknown");
    const hits = views.get(key) ?? 0;
    if (
      !parse(req.headers.cookie ?? "")[cookie(req)] &&
      !/bot|crawler|spider|preview|headless/i.test(
        req.get("User-Agent") ?? "",
      ) &&
      hits < 30 &&
      (hits > 0 || views.size < 10000)
    ) {
      views.set(key, hits + 1);
      await alerts.visit(
        req.body?.source,
        req.get("User-Agent") ?? "",
        req.get("Accept-Language") ?? "",
      );
    }
    res.sendStatus(204);
  });

  async function issue(db: PoolClient, account: string, previous: string) {
    const token = secret();
    await db.query(
      "DELETE FROM cadence.sessions WHERE token_hash=$1 OR expires_at <= now()",
      [previous],
    );
    const { rows } = await db.query(
      `INSERT INTO cadence.sessions(token_hash, account_id, expires_at)
       VALUES ($1,$2,now()+interval '168 hours') RETURNING ref, expires_at`,
      [digest(token), account],
    );
    return { token, ref: rows[0].ref, expiresAt: rows[0].expires_at };
  }

  const googleId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
  const google = new OAuth2Client();
  router.post("/auth/google/challenge", (req, res) => {
    if (!googleId) return res.sendStatus(404);
    const challenge = secret();
    res.cookie(cookie(req) + "-google", challenge, {
      ...flags,
      maxAge: 600000,
    });
    res.json({ nonce: digest(challenge) });
  });

  router.post("/auth/google", async (req, res) => {
    if (!googleId) return res.sendStatus(404);
    const { credential, password } = z
      .strictObject({
        credential: z.string().min(1).max(8192),
        personalize: z.boolean().optional(),
        password: credentials.shape.password.optional(),
      })
      .parse(req.body);
    const challenge = parse(req.headers.cookie ?? "")[cookie(req) + "-google"];
    if (!challenge)
      return res
        .status(400)
        .json({ error: "Reload to start Google sign-in again." });
    if (!(await allowed(pool, "google:" + req.ip, 60)))
      return res.status(429).json({ error: "Try again in 10 minutes." });
    // Google's verifier checks signature, issuer, expiration and our client ID.
    const ticket = await google
      .verifyIdToken({ idToken: credential, audience: googleId })
      .catch(() => null);
    const claims = z
      .object({
        sub: z.string().min(1).max(255),
        email: credentials.shape.email,
        email_verified: z.literal(true),
        nonce: z.literal(digest(challenge)),
      })
      .safeParse(ticket?.getPayload());
    if (!claims.success)
      return res
        .status(401)
        .json({ error: "Google sign-in failed. Reload and try again." });
    const { sub, email } = claims.data;
    const {
      rows: [account],
    } = await pool.query(
      "SELECT * FROM cadence.credentials WHERE google_subject=$1 OR email=$2 ORDER BY (google_subject=$1) DESC NULLS LAST LIMIT 1",
      [sub, email],
    );
    // Never merge by email alone. Confirm ownership with the existing password.
    const link = account && account.google_subject !== sub;
    if (link) {
      if (account.google_subject || !account.password_hash)
        return res.status(409).json({
          error: "Use the Google account previously linked to Cadence.",
        });
      if (!password) return res.json({ linkEmail: email });
      if (!(await allowed(pool, "/auth/login:" + email, 10)))
        return res.status(429).json({ error: "Try again in 10 minutes." });
      if (!(await verify(account.password_hash, password)))
        return res.status(401).json({ error: "Incorrect password." });
    }
    const id = account?.account_id ?? randomUUID();
    try {
      const session = await withAccount(pool, id, async (db) => {
        if (!account) {
          await db.query("INSERT INTO cadence.accounts (id) VALUES ($1)", [id]);
          await db.query(
            "INSERT INTO cadence.credentials (account_id,email,google_subject) VALUES ($1,$2,$3)",
            [id, email, sub],
          );
          if (!req.body.personalize) await seed(db, id);
        } else if (link) {
          const linked = await db.query(
            "UPDATE cadence.credentials SET google_subject=$1 WHERE account_id=$2 AND password_hash=$3 AND google_subject IS NULL",
            [sub, id, account.password_hash],
          );
          if (!linked.rowCount) return;
        }
        return issue(db, id, tokenHash(req));
      });
      if (!session)
        return res.status(409).json({ error: "Sign in again to continue." });
      const { token, ref, expiresAt } = session;
      if (!account) alerts.notify("registration");
      res.clearCookie(cookie(req) + "-google", flags);
      res.cookie(cookie(req), token, { ...flags, maxAge: lifetime });
      res.json({
        user: {
          email: account?.email ?? email,
          ref,
          expiresAt,
          hasPassword: !!account?.password_hash,
          firstVisit: !account,
        },
      });
    } catch (error) {
      if (!(error instanceof DatabaseError && error.code === "23505"))
        throw error;
      res.status(409).json({ error: "Account changed. Sign in again." });
    }
  });

  router.post(["/auth/register", "/auth/login"], async (req, res) => {
    const action = req.path.toLowerCase().replace(/\/$/, "");
    const register = action === "/auth/register";
    const { email, password } = (register ? signup : credentials).parse(
      req.body,
    );
    if (
      !(await allowed(pool, "ip:" + req.ip, 60)) ||
      !(await allowed(pool, action + ":" + email, 10))
    ) {
      res
        .set("Retry-After", "600")
        .status(429)
        .json({ error: "Too many attempts. Try again in 10 minutes." });
      return;
    }
    const previous = tokenHash(req);
    let session: Awaited<ReturnType<typeof issue>> | undefined;
    if (register) {
      const id = randomUUID();
      const encoded = await passwordHash(password);

      try {
        session = await withAccount(pool, id, async (db) => {
          await db.query("INSERT INTO cadence.accounts (id) VALUES ($1)", [id]);
          await db.query(
            "INSERT INTO cadence.credentials (account_id,email,password_hash) VALUES ($1,$2,$3)",
            [id, email, encoded],
          );
          if (!req.body.personalize) await seed(db, id);
          return issue(db, id, previous);
        });
      } catch (error) {
        if (!(error instanceof DatabaseError && error.code === "23505"))
          throw error;
        res.status(409).json({
          error:
            "Could not create this account. Try signing in or use a different email.",
        });
        return;
      }
    } else {
      const {
        rows: [account],
      } = await pool.query(
        "SELECT account_id, password_hash FROM cadence.credentials WHERE email=$1",
        [email],
      );
      // Spend the same password-verification work for an unknown email.
      const matches = await verify(
        account?.password_hash ?? (await dummy),
        password,
      );
      if (matches && account) {
        session = await withAccount(pool, account.account_id, async (db) => {
          // A concurrent password change must not revive an old login.
          const current = await db.query(
            "SELECT 1 FROM cadence.credentials WHERE account_id=$1 AND password_hash=$2 FOR UPDATE",
            [account.account_id, account.password_hash],
          );
          if (!current.rowCount) return;
          return issue(db, account.account_id, previous);
        });
      }
      if (!session) {
        res.status(401).json({
          error: "Incorrect email or password.",
        });
        return;
      }
    }
    // Housekeeping must not hide an already committed registration.
    if (register) alerts.notify("registration");
    await pool
      .query(
        "DELETE FROM cadence.auth_limits WHERE resets_at <= now() OR bucket=$1",
        [digest(action + ":" + email)],
      )
      .catch(() => console.error("Could not clean up expired sign-in limits."));
    const { token, ref, expiresAt } = session;
    res.cookie(cookie(req), token, { ...flags, maxAge: lifetime });
    res.status(register ? 201 : 200).json({
      user: {
        email,
        ref,
        expiresAt,
        hasPassword: true,
        firstVisit: register,
      },
    });
  });

  router.use(async (req, res, next) => {
    const {
      rows: [row],
    } = await pool.query(
      `SELECT s.ref, s.account_id, s.expires_at, c.email, c.password_hash IS NOT NULL AS has_password FROM cadence.sessions s
       JOIN cadence.credentials c USING (account_id)
       WHERE s.token_hash=$1 AND s.expires_at > now()`,
      [tokenHash(req)],
    );
    if (req.method === "GET" && req.path === "/auth/session") {
      res.json({
        googleId,
        user: row
          ? {
              email: row.email,
              ref: row.ref,
              expiresAt: row.expires_at,
              hasPassword: row.has_password,
            }
          : null,
      });
      return;
    }
    // The public ref binds this tab to its original session. A stale tab
    // cannot write to a different account after a switch in another tab.
    if (!row || row.ref !== req.get("X-Cadence-Session")) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }
    res.locals.store = trackingStore(pool, row.account_id);
    res.locals.identity = row;
    next();
  });
  router.use("/admin", alerts.router);
  // Keep the catalog name and appearance. Replays never overwrite an edited tracker.
  router.post("/starters", async (req, res) => {
    const choices = z
      .array(
        z.strictObject({
          template: z
            .string()
            .refine((id) => templates.some((t) => t.id === id)),
          goal: z.number().min(0).max(1e9),
          unit: trackerBody.shape.unit.optional(),
          weekly: trackerBody.shape.weekly.optional(),
        }),
      )
      .min(1)
      .max(templates.length)
      .parse(req.body);
    const selected = templates.flatMap((t) => {
      const choice = choices.find((c) => c.template === t.id);
      return choice
        ? [
            {
              ...t,
              goal: choice.goal,
              unit: choice.unit ?? t.unit,
              weekly: choice.weekly ?? t.weekly,
            },
          ]
        : [];
    });
    const id = res.locals.identity.account_id;
    await withAccount(pool, id, (db) => seed(db, id, selected));
    res.sendStatus(204);
  });
  router.post("/auth/password", async (req, res) => {
    const { currentPassword, password } = changePassword.parse(req.body);
    const { account_id: id, email } = res.locals.identity;
    if (!(await allowed(pool, "change:" + id, 10))) {
      res
        .status(429)
        .json({ error: "Too many attempts. Try again in 10 minutes." });
      return;
    }
    const {
      rows: [account],
    } = await pool.query(
      "SELECT password_hash FROM cadence.credentials WHERE account_id=$1",
      [id],
    );
    if (
      !account?.password_hash ||
      !(await verify(account.password_hash, currentPassword))
    ) {
      res.status(400).json({ error: "Incorrect current password." });
      return;
    }
    if (password === currentPassword) {
      res.status(400).json({ error: "Choose a different new password." });
      return;
    }
    const encoded = await passwordHash(password);
    const session = await withAccount(pool, id, async (db) => {
      const result = await db.query(
        "UPDATE cadence.credentials SET password_hash=$1 WHERE account_id=$2 AND password_hash=$3",
        [encoded, id, account.password_hash],
      );
      if (!result.rowCount) return;
      await db.query("DELETE FROM cadence.sessions WHERE account_id=$1", [id]);
      return issue(db, id, tokenHash(req));
    });
    if (!session) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }
    const { token, ref, expiresAt } = session;
    res.cookie(cookie(req), token, { ...flags, maxAge: lifetime });
    res.json({ user: { email, ref, expiresAt, hasPassword: true } });
  });
  router.post("/auth/logout", async (req, res) => {
    await pool.query("DELETE FROM cadence.sessions WHERE token_hash=$1", [
      tokenHash(req),
    ]);
    res.clearCookie(cookie(req), flags).status(204).end();
  });
  return router;
}
