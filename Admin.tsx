import { useEffect, useState } from "react";
import { Bell, ArrowLeft, Users, Eye, UserPlus } from "lucide-react";
import logo from "./cadence.svg";
import "./admin.css";
import { Traffic } from "./Audience";
import type { TrafficRow } from "./traffic";

const categories = {
  visits: "Visites de l’accueil",
  registrations: "Créations de compte",
  milestones: "Paliers d’inscriptions",
};
type Settings = Record<keyof typeof categories, boolean>;
type Day = { day: string; views: number; registrations: number };
type Report = {
  traffic: TrafficRow[];
  publicKey: string;
  total: number;
  days: Day[];
  device: Settings | null;
};
const supported =
  "Notification" in window &&
  "PushManager" in window &&
  "serviceWorker" in navigator;

async function request(
  session: string,
  path = "",
  method = "GET",
  data?: object,
) {
  const response = await fetch("/api/admin" + path, {
    method,
    headers: {
      "X-Cadence-Client": "dashboard",
      "X-Cadence-Session": session,
      "Content-Type": "application/json",
    },
    body: method === "POST" ? JSON.stringify(data ?? {}) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401)
    window.dispatchEvent(
      new CustomEvent("cadence-expired", { detail: session }),
    );
  if (!response.ok) throw Error(String(response.status));
  if (response.status !== 204) return (await response.json()) as Report;
}
async function subscribe(key: string) {
  if (
    Notification.permission !== "granted" &&
    (await Notification.requestPermission()) !== "granted"
  )
    throw Error("permission");
  await navigator.serviceWorker.register("/notifications.js", {
    scope: "/admin",
  });
  // The active worker must be ready before the push subscription is created.
  const registration = await navigator.serviceWorker.ready;
  const manager = registration.pushManager;
  const previous = await manager.getSubscription();
  const bytes = Uint8Array.from(
    atob(key.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
  if (previous) {
    const oldKey = new Uint8Array(
      previous.options.applicationServerKey ?? new ArrayBuffer(0),
    );
    if (bytes.every((v, i) => v === oldKey[i])) return previous;
    await previous.unsubscribe();
  }
  return manager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: bytes,
  });
}
export function Admin({ session }: { session: string }) {
  const [report, setReport] = useState<Report>();
  const [settings, setSettings] = useState<Settings>({
    visits: true,
    registrations: true,
    milestones: true,
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true,
      initial = true;
    async function refresh() {
      if (document.hidden) return;
      try {
        const data = await request(session);
        if (alive && data) {
          setReport(data);
          setError("");
          if (initial && data.device) setSettings(data.device);
          initial = false;
        }
      } catch (e) {
        if (alive) {
          setReport(undefined);
          setError(
            e instanceof Error && e.message === "403"
              ? "Accès réservé à l’administrateur."
              : "Impossible de charger les statistiques.",
          );
        }
      }
    }
    void refresh();
    const interval = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [session]);
  async function act(action: "save" | "stop" | "test") {
    if (!report) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "stop") {
        await request(session, "/device", "DELETE");
        setReport({ ...report, device: null });
        if (supported) {
          const worker =
            await navigator.serviceWorker.getRegistration("/admin");
          await (await worker?.pushManager.getSubscription())?.unsubscribe();
        }
        setMessage("Alertes désactivées sur cet appareil.");
      } else if (action === "save") {
        const sub = await subscribe(report.publicKey);
        await request(session, "/device", "POST", {
          ...settings,
          endpoint: sub.endpoint,
          keys: sub.toJSON().keys,
        });
        setReport({ ...report, device: settings });
        setMessage(
          "Préférences enregistrées. Envoyez un test pour vérifier la réception.",
        );
      } else {
        await request(session, "/test", "POST");
        setMessage("Test envoyé au service de notification.");
      }
    } catch (e) {
      setMessage(
        e instanceof Error && e.message === "permission"
          ? "Autorisez les notifications dans les réglages du site."
          : "Échec de l’opération. Vérifiez les permissions et réactivez les alertes.",
      );
      if (action === "test")
        setReport(await request(session).catch(() => report));
    } finally {
      setBusy(false);
    }
  }
  const today = report?.days.at(-1);
  return (
    <main className="admin-view" lang="fr">
      <div className="admin-bar">
        <strong>
          <img width="34" src={logo} alt="" />
          Cadence
        </strong>
        <a href="/app">
          <ArrowLeft size={16} />
          Mon espace
        </a>
      </div>
      <h1>Activité du site</h1>
      {!report || !today ? (
        <p role="status">{error || "Chargement…"}</p>
      ) : (
        <>
          <p>
            Aujourd’hui, heure de Paris. Actualisation toutes les 30 secondes.
          </p>
          <div className="admin-metrics">
            {(
              [
                [Eye, "Vues de l’accueil", today.views],
                [UserPlus, "Inscriptions", today.registrations],
                [Users, "Comptes au total", report.total],
              ] as const
            ).map(([Icon, label, num]) => (
              <div key={label as string}>
                <Icon size={20} />
                {String(label)}
                <b>{String(num)}</b>
              </div>
            ))}
          </div>
          <Traffic rows={report.traffic ?? []} today={today.day} />
          <div className="admin-columns">
            <section>
              <h2>Les 7 derniers jours</h2>
              <table>
                <thead>
                  <tr>
                    <th>Jour</th>
                    <th>Vues</th>
                    <th>Inscriptions</th>
                  </tr>
                </thead>
                <tbody>
                  {report.days.map((d) => (
                    <tr key={d.day}>
                      <td>
                        {new Date(d.day + "T12:00:00").toLocaleDateString(
                          "fr-FR",
                          { weekday: "short", day: "numeric" },
                        )}
                      </td>
                      <td>{d.views}</td>
                      <td>{d.registrations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                Une vue correspond à une ouverture de l’accueil pendant au moins
                1,5 seconde sans connexion à un compte. Une personne peut
                générer plusieurs vues.
              </p>
            </section>
            <section>
              <h2>
                <Bell size={22} /> Notifications
              </h2>
              <p>
                {report.device
                  ? "Actives pour cette session."
                  : "Choisissez les alertes à recevoir sur cet appareil."}{" "}
                Une alerte de visite par minute maximum.
              </p>
              <fieldset disabled={busy || !supported}>
                {(Object.keys(categories) as (keyof Settings)[]).map((k) => (
                  <label key={k}>
                    {categories[k]}
                    <input
                      type="checkbox"
                      checked={settings[k]}
                      onChange={(e) =>
                        setSettings({ ...settings, [k]: e.target.checked })
                      }
                    />
                  </label>
                ))}
                <button
                  className="primary"
                  disabled={!Object.values(settings).some(Boolean)}
                  onClick={() => act("save")}
                >
                  {report.device ? "Enregistrer" : "Activer les notifications"}
                </button>
              </fieldset>
              {report.device && (
                <div className="admin-bar">
                  <button disabled={busy} onClick={() => act("test")}>
                    Envoyer un test
                  </button>
                  <button disabled={busy} onClick={() => act("stop")}>
                    Désactiver
                  </button>
                </div>
              )}
              <p role="status">
                {!supported
                  ? "Ce navigateur ne prend pas en charge les notifications Web Push."
                  : message}
              </p>
              <p>
                Les alertes s’arrêtent à la déconnexion ou à l’expiration de la
                session.
              </p>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
