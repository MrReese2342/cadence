import { useEffect, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Plus,
  RefreshCw,
  Sun,
  X,
} from "lucide-react";
import { series, type Tracker } from "../model";
import { displayTracker, fmt, locale, tr, LanguagePicker } from "../i18n";
import { decimal, DecimalInput } from "../DecimalInput";
import { iconSource, Liquid, trackerArt } from "../Overview";
import logo from "../cadence.svg";
import type { Snapshot, Reply } from "./worker";
import "@fontsource-variable/manrope";
import "./popup.css";

function suggestion(t: Tracker) {
  switch (t.unit.trim().toLowerCase()) {
    case "l":
    case "litres":
    case "liters":
      return 0.25;
    case "ml":
      return 250;
    case "pages":
      return 5;
    case "min":
    case "minutes":
      return 10;
    case "steps":
    case "pas":
      return 1000;
    default:
      return 1;
  }
}
type QuickTracker = Snapshot["trackers"][number];
function AmountEditor({
  tracker,
  busy,
  onLog,
  onSave,
}: {
  tracker: QuickTracker;
  busy: boolean;
  onLog: (value: number) => void;
  onSave: (value: number | null) => void;
}) {
  const fr = locale() === "fr";
  const [shortcut, setShortcut] = useState(false);
  const [amount, setAmount] = useState("");
  const label = displayTracker(tracker);
  const value = decimal(amount);
  const invalid =
    shortcut &&
    amount !== "" &&
    (value < 0.0001 ||
      value > Number.MAX_SAFE_INTEGER ||
      Number(value.toFixed(4)) !== value);
  return (
    <div
      className="editor"
      ref={(el) => {
        if (el) el.scrollIntoView({ block: "nearest" });
      }}
    >
      <div className="modes">
        <button
          disabled={busy}
          aria-pressed={!shortcut}
          onClick={() => {
            setShortcut(false);
            setAmount("");
          }}
        >
          {fr ? "Saisie unique" : "Log once"}
        </button>
        <button
          disabled={busy}
          aria-pressed={shortcut}
          onClick={() => {
            setShortcut(true);
            setAmount(
              String(tracker.quickAdd ?? suggestion(tracker)).replace(
                ".",
                fr ? "," : ".",
              ),
            );
          }}
        >
          {fr ? "Raccourci" : "Set shortcut"}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (busy || invalid) return;
          if (shortcut) onSave(value);
          else onLog(value);
        }}
      >
        <DecimalInput
          key={String(shortcut)}
          required
          autoFocus
          onFocus={(e) => e.target.select()}
          aria-label={label.name}
          placeholder="0"
          value={amount}
          onChange={setAmount}
          disabled={busy}
        />
        <span>{label.unit}</span>
        <button disabled={busy || invalid}>
          {shortcut ? (fr ? "Enregistrer" : "Save") : fr ? "Ajouter" : "Add"}
        </button>
      </form>
      {shortcut && (
        <>
          <small>
            {invalid
              ? fr
                ? "Montant positif, 4 décimales maximum."
                : "Use a positive amount with up to 4 decimals."
              : fr
                ? "Modifie le bouton sans ajouter de valeur."
                : "Changes the button without logging an entry."}
          </small>
          {tracker.quickAdd !== null && (
            <button
              className="reset"
              disabled={busy}
              onClick={() => onSave(null)}
            >
              {fr ? "Rétablir" : "Reset to"} +{fmt(suggestion(tracker))}{" "}
              {label.unit}
            </button>
          )}
        </>
      )}
    </div>
  );
}
function Popup() {
  useTranslation();
  const fr = locale() === "fr";
  const [state, setState] = useState<
    Snapshot | "loading" | "error" | "login" | "expired"
  >("loading");
  const [edit, setEdit] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  async function open() {
    setState("loading");
    setEdit("");
    setSaved("");
    const data: Reply = await chrome.runtime
      .sendMessage({ type: "open" })
      .catch(() => "error");
    setState(
      typeof data === "string" ? data : data && "ref" in data ? data : "error",
    );
  }
  useEffect(() => {
    void open();
  }, []);
  useEffect(() => {
    if (saved) {
      const timer = setTimeout(() => setSaved(""), 2000);
      return () => clearTimeout(timer);
    }
  }, [saved]);
  async function add(t: Tracker, value: number) {
    if (typeof state === "string" || busy || !(value > 0)) return;
    setBusy(true);
    const response: Reply = await chrome.runtime
      .sendMessage({
        type: "add",
        ref: state.ref,
        entry: { tracker: t.id, value, date: state.day },
      })
      .catch(() => "error");
    if (typeof response === "string")
      setState(response === "error" ? "expired" : response);
    else if (response && "tracker" in response) {
      setState({ ...state, entries: [response, ...state.entries] });
      setSaved(t.id);
      setEdit("");
    } else setState("expired");
    setBusy(false);
  }
  async function customize(t: Tracker, value: number | null) {
    if (typeof state === "string" || busy) return;
    setBusy(true);
    const reply: Reply = await chrome.runtime
      .sendMessage({
        type: "shortcut",
        ref: state.ref,
        preference: { id: t.id, unit: t.unit, value },
      })
      .catch(() => "error");
    if (
      reply &&
      typeof reply === "object" &&
      "quickAdd" in reply &&
      reply.id === t.id
    ) {
      setState({
        ...state,
        trackers: state.trackers.map((row) =>
          row.id === t.id ? { ...row, quickAdd: reply.quickAdd } : row,
        ),
      });
      setSaved("");
      setEdit("");
    } else setState(reply === "login" ? "login" : "expired");
    setBusy(false);
  }
  const refresh = fr ? "Actualiser" : "Refresh";
  return (
    <>
      <header>
        <img src={logo} width="29" alt="" />
        Cadence
        <LanguagePicker />
        <button
          disabled={busy || state === "loading"}
          aria-label={refresh}
          title={refresh}
          onClick={open}
        >
          <RefreshCw size={16} />
        </button>
      </header>
      <main>
        {typeof state === "string" ? (
          <div className="notice" role="status">
            {state === "loading"
              ? fr
                ? "Synchronisation…"
                : "Syncing…"
              : state === "login"
                ? tr("Sign in to your Cadence account.")
                : state === "expired"
                  ? fr
                    ? "Saisie non confirmée. Actualisez pour vérifier avant de réessayer."
                    : "Save unconfirmed. Refresh and check before retrying."
                  : fr
                    ? "Connexion à Cadence impossible. Réessayez dans un instant."
                    : "Cannot reach Cadence. Try again shortly."}
          </div>
        ) : !state.trackers.length ? (
          <div className="notice">
            {fr
              ? "Créez votre premier suivi sur Cadence."
              : "Create your first tracker on Cadence."}
          </div>
        ) : (
          [false, true].map((weekly) => {
            const cards = state.trackers
              .filter((t) => t.weekly === weekly)
              .map((t) => ({
                t,
                value: series(t, state.entries, state.day, 1)[0].value,
              }));
            if (!cards.length) return null;
            const goals = cards.filter(({ t }) => t.goal > 0);
            const percent = goals.length
              ? Math.floor(
                  (goals.reduce(
                    (sum, { t, value }) => sum + Math.min(1, value / t.goal),
                    0,
                  ) *
                    100) /
                    goals.length,
                )
              : 0;
            const name = tr(weekly ? "Weekly goals" : "Daily goals");
            return (
              <section key={name} className={weekly ? "weekly" : "daily"}>
                <div className="summary">
                  <h2>
                    {weekly ? (
                      <CalendarDays size={18} aria-hidden />
                    ) : (
                      <Sun size={18} aria-hidden />
                    )}
                    {name}
                  </h2>
                  {goals.length > 0 && (
                    <span
                      className="overall"
                      role="progressbar"
                      aria-label={name}
                      aria-valuenow={percent}
                    >
                      {percent}
                      {fr ? " %" : "%"}
                      <svg
                        aria-hidden="true"
                        width="25"
                        height="25"
                        viewBox="0 0 28 28"
                      >
                        <circle cx="14" cy="14" r="11" opacity=".16" />
                        <circle
                          cx="14"
                          cy="14"
                          r="11"
                          pathLength="100"
                          strokeDasharray="100"
                          strokeDashoffset={100 - percent}
                          strokeLinecap={percent ? "round" : "butt"}
                        />
                      </svg>
                    </span>
                  )}
                </div>
                {cards.map(({ t, value }) => {
                  const label = displayTracker(t),
                    step = t.quickAdd ?? suggestion(t);
                  const editing = edit === t.id;
                  const done = t.goal > 0 && value >= t.goal;
                  return (
                    <article
                      key={t.id}
                      style={{ "--accent": t.color } as CSSProperties}
                    >
                      <div className="row">
                        <img
                          src={iconSource(trackerArt(t))}
                          alt=""
                          width="34"
                        />
                        <div className="info">
                          <strong>
                            {label.name} {done && <Check size={14} />}
                          </strong>
                          <small>
                            {fmt(value)}
                            {t.goal > 0 && " / " + fmt(t.goal)} {label.unit}
                          </small>
                          {t.goal > 0 && (
                            <Liquid value={value} tracker={label} />
                          )}
                        </div>
                        <button
                          className="quick"
                          disabled={busy || saved === t.id}
                          aria-label={
                            label.name + " +" + fmt(step) + " " + label.unit
                          }
                          onClick={() => add(t, step)}
                        >
                          {saved === t.id ? (
                            <Check size={17} />
                          ) : (
                            "+" + fmt(step)
                          )}
                        </button>
                        <button
                          aria-expanded={editing}
                          title={
                            fr
                              ? "Ajouter ou modifier le raccourci"
                              : "Log once or set shortcut"
                          }
                          aria-label={
                            tr("Add entry") +
                            (fr ? " / Raccourci" : " / Set shortcut") +
                            " · " +
                            label.name
                          }
                          disabled={busy}
                          onClick={() => {
                            setEdit(editing ? "" : t.id);
                          }}
                        >
                          {editing ? <X size={17} /> : <Plus size={18} />}
                        </button>
                      </div>
                      {editing && (
                        <AmountEditor
                          tracker={t}
                          busy={busy}
                          onLog={(value) => add(t, value)}
                          onSave={(value) => customize(t, value)}
                        />
                      )}
                    </article>
                  );
                })}
              </section>
            );
          })
        )}
      </main>
      <footer>
        <a
          href={
            import.meta.env.CADENCE_SITE +
            (state === "login" ? "/login" : "/app")
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          {state === "login"
            ? tr("Sign in")
            : fr
              ? "Ouvrir Cadence"
              : "Open Cadence"}{" "}
          <ArrowUpRight size={17} />
        </a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Popup />);
