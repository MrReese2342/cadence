import { Router } from "express";
import type { Pool } from "pg";
import * as push from "web-push";
import { z } from "zod";
import { sources, type Source } from "../traffic.js";

function audience(ua: string, accept: string) {
  const device = /ipad|tablet|android(?!.*mobile)/i.test(ua)
    ? "Tablette"
    : /mobile|iphone|ipod/i.test(ua)
      ? "Mobile"
      : /windows|macintosh|linux|cros/i.test(ua)
        ? "Ordinateur"
        : "Autre";
  const browser = /edg(e|a|ios)?\//i.test(ua)
    ? "Edge"
    : /firefox|fxios/i.test(ua)
      ? "Firefox"
      : /opr\//i.test(ua)
        ? "Opera"
        : /samsungbrowser/i.test(ua)
          ? "Samsung Internet"
          : /chrome|crios/i.test(ua)
            ? "Chrome"
            : /safari/i.test(ua)
              ? "Safari"
              : "Autre";
  const languages: Record<string, string> = {
    fr: "Français",
    en: "Anglais",
    ar: "Arabe",
    es: "Espagnol",
    de: "Allemand",
    it: "Italien",
    pt: "Portugais",
    nl: "Néerlandais",
  };
  const language =
    languages[accept.trim().slice(0, 2).toLowerCase()] ?? "Autre";
  return { device, browser, language };
}

const providers = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];
const device = z.strictObject({
  endpoint: z
    .url()
    .max(1200)
    .refine((raw) => {
      const u = new URL(raw);
      return (
        u.protocol === "https:" &&
        providers.includes(u.hostname) &&
        !u.port &&
        !u.username &&
        !u.password &&
        !u.hash &&
        u.pathname.length > 1
      );
    }),
  keys: z.strictObject({
    auth: z.base64url().length(22),
    p256dh: z.base64url().length(87),
  }),
  visits: z.boolean(),
  registrations: z.boolean(),
  milestones: z.boolean(),
});
const today = "(now() AT TIME ZONE 'Europe/Paris')::date";
const active = ` FROM cadence.push_devices d JOIN cadence.sessions s USING(ref)
 JOIN cadence.notification_owner o USING(account_id) WHERE s.expires_at>now() `;
type Destination = Pick<z.infer<typeof device>, "keys" | "endpoint"> & {
  ref: string;
  public_key: string;
  private_key: string;
};

export function notifications(pool: Pool, origin: string) {
  const subject = origin.startsWith("https://")
    ? origin
    : "https://webcadence.app";
  async function deliver(row: Destination, title: string, body: string) {
    try {
      await push.sendNotification(
        { endpoint: row.endpoint, keys: row.keys },
        JSON.stringify({ title, body }),
        {
          vapidDetails: {
            subject,
            publicKey: row.public_key,
            privateKey: row.private_key,
          },
          TTL: 300,
          timeout: 6000,
        },
      );
      return true;
    } catch (e) {
      if (e instanceof push.WebPushError && [404, 410].includes(e.statusCode))
        await pool.query(
          "DELETE FROM cadence.push_devices WHERE ref=$1 AND endpoint=$2",
          [row.ref, row.endpoint],
        );
      return false;
    }
  }
  async function announce(type: "visit" | "registration") {
    const { rows } = await pool.query(
      "SELECT d.*, o.public_key,o.private_key" + active,
    );
    if (!rows.length) return;
    if (type === "visit") {
      await Promise.all(
        rows
          .filter((d) => d.visits)
          .map((d) =>
            deliver(
              d,
              "Cadence · Nouvelle visite",
              "Quelqu’un a ouvert la page d’accueil.",
            ),
          ),
      );
      return;
    }
    const total = (
      await pool.query("SELECT count(*)::int AS n FROM cadence.credentials")
    ).rows[0].n;
    const milestone =
      [10, 25, 50, 100, 250, 500].includes(total) || total % 1000 === 0;
    await Promise.all(
      rows.map((d) => {
        if (milestone && d.milestones)
          return deliver(
            d,
            "Cadence · Nouveau palier",
            total + " comptes inscrits !",
          );
        if (d.registrations)
          return deliver(
            d,
            "Cadence · Nouvelle inscription",
            "Un compte vient d’être créé.",
          );
      }),
    );
  }
  // Notification delivery is best effort, never part of the signup transaction.
  function notify(type: "visit" | "registration") {
    void announce(type).catch(() =>
      console.error("Cadence notification unavailable."),
    );
  }
  async function visit(tag: unknown, ua: string, accept: string) {
    const source =
      typeof tag === "string" && Object.hasOwn(sources, tag)
        ? (tag as Source)
        : "direct";
    const { device, browser, language } = audience(ua, accept);
    // Coalesce alerts across workers while retaining the number of page opens.
    const result = await pool.query(
      `WITH counted AS (INSERT INTO cadence.visit_days AS v(day,views,last_alert)
   SELECT ${today},1,now() WHERE EXISTS(SELECT 1 FROM cadence.notification_owner)
   ON CONFLICT(day) DO UPDATE SET views=v.views+1,
   last_alert=CASE WHEN v.last_alert < now()-interval '1 minute' THEN now() ELSE v.last_alert END
   RETURNING day,last_alert=now() AS alert,views),
   breakdown AS (
     INSERT INTO cadence.traffic AS t(day,source,metric,label)
     SELECT day,$1,metric,label FROM counted CROSS JOIN
      (VALUES ('device',$2::text), ('browser',$3::text), ('language',$4::text),
       ('hour',to_char(now() AT TIME ZONE 'Europe/Paris','HH24'))) AS dims(metric,label)
     ON CONFLICT(day,source,metric,label) DO UPDATE SET views=t.views+1
   ) SELECT alert,views FROM counted`,
      [source, device, browser, language],
    );
    if (result.rows[0]?.alert) notify("visit");
    if (result.rows[0]?.views === 1)
      await pool.query(
        "DELETE FROM cadence.visit_days WHERE day < " + today + "-29",
      );
  }
  const router = Router();
  router.use(async (_req, res, next) => {
    const { rows } = await pool.query(
      "SELECT public_key FROM cadence.notification_owner WHERE account_id=$1",
      [res.locals.identity.account_id],
    );
    if (!rows.length) return res.sendStatus(403);
    res.locals.publicKey = rows[0].public_key;
    next();
  });
  router.get("/", async (_req, res) => {
    const ref = res.locals.identity.ref;
    const stats =
      await pool.query(`WITH days AS (SELECT ${today}-i AS day FROM generate_series(0,6) AS i)
   SELECT to_char(day,'YYYY-MM-DD') AS day, coalesce(views,0) AS views,
   (SELECT count(*)::int FROM cadence.credentials WHERE joined_at >= day::timestamp AT TIME ZONE 'Europe/Paris'
   AND joined_at < (day+1)::timestamp AT TIME ZONE 'Europe/Paris') AS registrations
   FROM days LEFT JOIN cadence.visit_days USING(day) ORDER BY day`);
    const count = await pool.query(
      "SELECT count(*)::int AS total FROM cadence.credentials",
    );
    const traffic =
      await pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day,source,metric,label,views
      FROM cadence.traffic WHERE day BETWEEN ${today}-29 AND ${today}`);
    const current = await pool.query(
      "SELECT visits,registrations,milestones FROM cadence.push_devices WHERE ref=$1",
      [ref],
    );
    res.json({
      publicKey: res.locals.publicKey,
      days: stats.rows,
      traffic: traffic.rows,
      total: count.rows[0].total,
      device: current.rows[0] ?? null,
    });
  });
  router.post("/device", async (req, res) => {
    const data = device.parse(req.body);
    const ref = res.locals.identity.ref;
    await pool.query(
      `INSERT INTO cadence.push_devices(ref,endpoint,keys,visits,registrations,milestones)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(ref) DO UPDATE SET
    endpoint=excluded.endpoint,keys=excluded.keys,visits=excluded.visits,registrations=excluded.registrations,milestones=excluded.milestones`,
      [
        ref,
        data.endpoint,
        data.keys,
        data.visits,
        data.registrations,
        data.milestones,
      ],
    );
    res.sendStatus(204);
  });
  router.delete("/device", async (_req, res) => {
    await pool.query("DELETE FROM cadence.push_devices WHERE ref=$1", [
      res.locals.identity.ref,
    ]);
    res.sendStatus(204);
  });
  router.post("/test", async (_req, res) => {
    const { rows } = await pool.query(
      "SELECT d.*, o.public_key,o.private_key" + active + " AND d.ref=$1",
      [res.locals.identity.ref],
    );
    if (!rows.length) return res.sendStatus(404);
    const ok = await deliver(
      rows[0],
      "Cadence · Test",
      "Les notifications sont activées sur cet appareil.",
    );
    res.sendStatus(ok ? 204 : 502);
  });
  return { router, visit, notify };
}
