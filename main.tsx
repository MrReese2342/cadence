import { CoffeeInvite, CoffeeLink } from "./Coffee";
import { InstallCadence } from "./InstallCadence";
import { useTranslation } from "react-i18next";
import { tr, fmt, locale, displayTracker, LanguagePicker } from "./i18n";
import { Insights } from "./Insights";
import {
  GoalHeading,
  Liquid,
  trackerIcon,
  iconSource,
  trackerArt,
} from "./Overview";
import { DecimalInput, decimal } from "./DecimalInput";
import { feedback, SoundToggle } from "./Feedback";
import { Welcome, Guide, tips } from "./Welcome";
import {
  connected as usesAccounts,
  useWorkspace,
  type Change,
} from "./useWorkspace";
import { AuthGate, AccountControls, type Account } from "./Auth";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  type CSSProperties,
  type ComponentProps,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Plus,
  Share2,
  ChevronLeft,
  ChevronRight,
  Settings2,
  CalendarDays,
  LayoutGrid,
  ChartNoAxesCombined,
  History,
  X,
  Trash2,
  Pencil,
  Check,
  ChartSpline,
  ChartColumn,
  Database,
  RefreshCw,
  UserRound,
} from "lucide-react";
import {
  starterTrackers,
  templates,
  colors,
  icons,
  defaultIcon,
  key,
  date,
  shift,
  series,
  valid,
  type Tracker,
  type Entry,
} from "./model";
import "@fontsource-variable/manrope";
import "./style.css";
import "./light.css";
import { Landing } from "./Landing";
import { ThemeProvider, ThemeToggle } from "./Theme";
const colorNames = [
  "Mint",
  "Lavender",
  "Peach",
  "Sky blue",
  "Gold",
  "Pink",
  "Aqua",
  "Lime",
  "Coral",
];
const pages = ["Dashboard", "Insights", "History"];
const WeeklyCard = lazy(() => import("./WeeklyCard"));
const today = () => key(new Date());
const short = (day: string) =>
  date(day).toLocaleDateString(locale(), { month: "short", day: "numeric" });
const tint = (t: Tracker) => ({ "--tracker": t.color }) as CSSProperties;
// Load the charting library only when the dashboard actually renders a graph.
const Chart = lazy(() => import("./Graph"));
function Graph(props: Omit<ComponentProps<typeof Chart>, "short">) {
  return (
    <Suspense
      fallback={
        <div
          style={{ height: props.large ? 260 : 70 }}
          aria-label={tr("Loading chart")}
        />
      }
    >
      <Chart {...props} short={short} />
    </Suspense>
  );
}
function App({ account }: { account?: Account }) {
  useTranslation();
  const workspace = useWorkspace(account?.ref);
  const [setup, setSetup] = useState(!!account?.firstVisit);
  const [tip, setTip] = useState<number | null>(null);
  const { data, connected, temporary, demo, storage, error, saving } =
    workspace;
  const [day, D] = useState(today),
    [page, P] = useState(0),
    [selected, S] = useState("0"),
    [range, R] = useState(14);
  const [modal, M] = useState(""),
    [draft, T] = useState(templates[0]),
    [entry, E] = useState<Entry>({ id: "", tracker: "", date: day, value: 0 });
  const [amount, setAmount] = useState("");
  const [goalText, setGoalText] = useState("");
  const [moreIcons, setMoreIcons] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);

  if (!data) {
    return (
      <main className="shell connection">
        <Database size={30} />
        <h1>Cadence</h1>
        {error ? (
          <>
            <p role="alert">{tr(error)}</p>
            <button className="primary" onClick={workspace.retry}>
              <RefreshCw size={17} />
              {tr("Try again")}
            </button>
            {account && <AccountControls account={account} />}
          </>
        ) : (
          <p role="status">{tr("Loading trackers and entries…")}</p>
        )}
      </main>
    );
  }
  const { entries } = data;
  const trackers = data.trackers.map(displayTracker);
  const presets = templates.map(displayTracker);
  const suggestions = [
    ...starterTrackers,
    ...[20, 21, 11, 14, 9, 12].map((id) => templates[id]),
  ]
    .map(displayTracker)
    .filter(
      (p) =>
        !trackers.some(
          (t) => t.id === p.id || t.name.toLowerCase() === p.name.toLowerCase(),
        ),
    )
    .slice(0, 8);
  const moreIdeas = presets.filter(
    (t) => !suggestions.some((starter) => starter.id === t.id),
  );
  const active = trackers.find((t) => t.id === selected) || trackers[0];
  const cards =
    page === 0
      ? trackers.map((tracker) => ({
          tracker,
          value: series(tracker, entries, day, 1)[0].value,
        }))
      : [];
  const currentTip = active ? tip : tips.length - 1;
  function showTip(n: number) {
    feedback("next");
    if (!tips[n]) {
      setTip(null);
      return;
    }
    P(tips[n][4]);
    setTip(n);
  }
  if (setup)
    return (
      <Welcome
        existing={data.trackers}
        busy={saving}
        error={error}
        exit={() => {
          workspace.clearError();
          setSetup(false);
        }}
        apply={async (choices, tour) => {
          if (await workspace.save({ type: "starters", trackers: choices })) {
            setSetup(false);
            P(0);
            S(choices[0].id);
            setTip(tour ? 0 : null);
          }
        }}
      />
    );
  function closeDialog() {
    workspace.clearError();
    M("");
  }
  async function save(change: Change) {
    if (await workspace.save(change)) {
      if (workspace.firstTracker) workspace.dismissFirstTracker();
      feedback("saved");
      if (tip === 0 && change.type === "saveEntry") {
        S(change.entry.tracker);
        setTip(1);
      }
      closeDialog();
    }
  }
  function edit(t: Tracker) {
    const icon = trackerIcon(t);
    T({ ...t, icon });
    setMoreIcons(icon > defaultIcon);
    setGoalText(String(t.goal || ""));
    M("Edit tracker");
  }
  function log(t: Tracker, e?: Entry) {
    T(t);
    setAmount(e ? String(e.value) : "");
    E(e || { id: "", tracker: t.id, date: day, value: 0 });
    M(e ? "Edit entry" : "Add entry");
  }
  const blank = {
    ...templates[0],
    name: "",
    unit: "",
    goal: 0,
    icon: defaultIcon,
    id: "",
  };
  function presetChoices(items: Tracker[]) {
    return (
      <div className="choices">
        {items.map((t) => (
          <button type="button" key={t.id} onClick={() => suggest(t.name)}>
            <img
              width="19"
              height="19"
              alt=""
              src={iconSource(trackerArt(t))}
            />
            {t.name}
          </button>
        ))}
      </div>
    );
  }
  function suggest(name: string) {
    const match = presets.find(
      (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
    );
    if (match) {
      setGoalText(String(match.goal || ""));
      if (match.icon > defaultIcon) setMoreIcons(true);
    }
    T(match ? { ...match, id: "", name } : { ...draft, name });
  }
  const mode = connected ? (
    <button className="mode connected" onClick={() => M("Settings")}>
      {temporary ? <Database size={15} /> : <UserRound size={15} />}
      {temporary ? tr("Temporary API") : tr("Account")}
    </button>
  ) : (
    <button
      className="mode"
      onClick={() => {
        localStorage.mode = demo ? "personal" : "demo";
        location.reload();
      }}
    >
      {demo ? tr("Start tracking") : tr("View demo")}
    </button>
  );
  const chart = active && (
    <section style={tint(active)}>
      <div className="row wrap">
        <h2>{tr("Activity trends")}</h2>
        <div className="actions">
          <select
            aria-label={tr("Trend tracker")}
            value={active.id}
            onChange={(e) => S(e.target.value)}
          >
            {trackers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            data-range=""
            aria-label={tr("Range")}
            value={range}
            onChange={(e) => R(+e.target.value)}
          >
            {[7, 14, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} {active.weekly ? tr("weeks") : tr("days")}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p>
        {tr("Measured in {{unit}}", { unit: active.unit })}
        {active.goal > 0 &&
          ". " +
            tr("Dashed line shows goal of {{goal}}", {
              goal: fmt(active.goal),
            })}
        {active.weekly && ". " + tr("Weeks start Monday")}
      </p>
      {page === 1 ? (
        <Insights
          t={active}
          entries={entries}
          trackers={trackers}
          end={day}
          count={range}
          today={today()}
        >
          <Graph large t={active} entries={entries} end={day} count={range} />
        </Insights>
      ) : (
        <Graph large t={active} entries={entries} end={day} count={range} />
      )}
    </section>
  );
  return (
    <>
      <header>
        <div className="shell row">
          <strong>
            <svg
              width="35"
              height="32"
              viewBox="0 0 35 32"
              stroke="var(--accent)"
              strokeWidth="5"
              strokeLinecap="round"
            >
              <path d="M4 15v4m7-10v16M18 4v24m7-18v12m7-9v5" />
            </svg>
            Cadence
          </strong>
          <nav>
            {pages.map((name, i) => {
              const Icon = [LayoutGrid, ChartNoAxesCombined, History][i];
              return (
                <button
                  key={i}
                  className={page === i ? "on" : ""}
                  onClick={() => {
                    P(i);
                    feedback("pick");
                    if (tip !== null && i !== page)
                      setTip(active ? [0, 2, 4][i] : null);
                  }}
                >
                  <Icon size={17} />
                  {tr(name)}
                </button>
              );
            })}
          </nav>
          <div className="actions">
            {mode}
            <button title={tr("Settings")} onClick={() => M("Settings")}>
              <Settings2 size={20} />
            </button>
          </div>
        </div>
      </header>
      <main className="shell" data-guide={tip}>
        {tip !== null && currentTip !== null && !modal && (
          <Guide
            step={currentTip}
            back={() => showTip(currentTip - 1)}
            advance={() => showTip(currentTip + 1)}
            close={() => setTip(null)}
          />
        )}
        <div className="row wrap top">
          <div className="week-heading">
            <h1>{tr(["Overview", "Insights", "History"][page])}</h1>
            {!page && !!trackers.length && (
              <button
                className="week-open"
                onClick={() => {
                  setTip(null);
                  M("Share week");
                }}
              >
                <Share2 size={17} />
                {tr("Share week")}
              </button>
            )}
          </div>
          <div className="actions">
            <div className="switch">
              <button
                title={tr("Previous day")}
                onClick={() => D(shift(day, -1))}
              >
                <ChevronLeft />
              </button>
              <label>
                <CalendarDays size={17} />
                {day === today() ? tr("Today") + ", " : ""}
                {short(day)}
                {day.slice(0, 4) !== today().slice(0, 4) &&
                  ", " + day.slice(0, 4)}
                <input
                  aria-label={tr("Dashboard date")}
                  type="date"
                  value={day}
                  max={today()}
                  onChange={(e) =>
                    e.target.value &&
                    D(e.target.value > today() ? today() : e.target.value)
                  }
                />
              </label>
              <button
                title={tr("Next day")}
                disabled={day >= today()}
                onClick={() => D(shift(day, 1))}
              >
                <ChevronRight />
              </button>
            </div>
            <button
              className="primary"
              onClick={() => {
                T(blank);
                setGoalText("");
                setMoreIcons(false);
                setTip(null);
                M("New tracker");
              }}
            >
              <Plus size={19} />
              {tr("New tracker")}
            </button>
          </div>
        </div>
        {workspace.firstTracker && !modal && tip === null && (
          <CoffeeInvite close={workspace.dismissFirstTracker} />
        )}
        {!page &&
          [false, true].map((weekly) => {
            const group = cards.filter(
              ({ tracker }) => tracker.weekly === weekly,
            );
            if (!group.length) return null;
            const period = weekly ? "weekly" : "daily";
            return (
              <div
                key={period}
                className="goal-group"
                role="region"
                aria-labelledby={period}
              >
                <GoalHeading cards={group} weekly={weekly} />
                <div className="grid">
                  {group.map(({ tracker: t, value }, index) => {
                    return (
                      <article
                        data-current={active?.id === t.id}
                        key={t.id}
                        style={{
                          ...tint(t),
                          animationDelay: Math.min(index, 8) * 40 + "ms",
                        }}
                      >
                        <div className="row">
                          <button
                            className="name"
                            onClick={() => {
                              S(t.id);
                              if (tip !== null) setTip(2);
                              P(1);
                            }}
                          >
                            <img
                              alt=""
                              className="tracker-art"
                              src={iconSource(trackerArt(t))}
                            />
                            {t.name}
                          </button>
                          <button
                            className="edit"
                            title={tr("Edit {{name}}", { name: t.name })}
                            onClick={() => edit(t)}
                          >
                            •••
                          </button>
                        </div>
                        <div className="value" key={value}>
                          {fmt(value)}{" "}
                          <span>
                            {t.goal > 0 && "/ " + fmt(t.goal)} {t.unit}
                          </span>
                        </div>
                        <Graph t={t} entries={entries} end={day} count={14} />
                        <div className="row bottom">
                          <div className="goal-progress">
                            <span className="progress-caption">
                              {t.goal > 0 && (
                                <b>{Math.floor((value / t.goal) * 100)}% </b>
                              )}
                              {tr(
                                t.weekly
                                  ? t.goal
                                    ? "Weekly goal"
                                    : "Weekly total"
                                  : t.goal
                                    ? "Daily goal"
                                    : "Daily total",
                              )}
                            </span>
                            {t.goal > 0 && <Liquid value={value} tracker={t} />}
                          </div>
                          <button
                            className="add"
                            title={tr("Log {{name}}", { name: t.name })}
                            onClick={() => {
                              feedback("pick");
                              log(t);
                            }}
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        {!active && (
          <>
            <p>{tr("Create a tracker to get started.")}</p>
            <button className="primary" onClick={() => setSetup(true)}>
              {tr("Personalize dashboard")}
            </button>
          </>
        )}
        {page !== 2 ? (
          chart
        ) : (
          <section>
            <h2>{tr("Entries through {{date}}", { date: short(day) })}</h2>
            {!entries.some((e) => e.date <= day) && (
              <p>{tr("No entries yet.")}</p>
            )}
            {entries
              .filter((e) => e.date <= day)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => {
                const t = trackers.find((t) => t.id === e.tracker)!;
                return (
                  <div className="row line" key={e.id} style={tint(t)}>
                    <span>
                      {t.name}{" "}
                      <time dateTime={e.date}>
                        {date(e.date).toLocaleDateString(locale())}
                      </time>
                    </span>
                    <button onClick={() => log(t, e)}>
                      <b>
                        {fmt(e.value)} {t.unit}
                      </b>
                      <Pencil size={15} />
                    </button>
                  </div>
                );
              })}
          </section>
        )}
        {!workspace.firstTracker && <div className="coffee-footer"><CoffeeLink /></div>}
      </main>
      <dialog
        className={modal === "Share week" ? "week-dialog" : undefined}
        ref={dialog}
        aria-labelledby="modal-title"
        onCancel={(event) => {
          if (saving) event.preventDefault();
          else closeDialog();
        }}
      >
        <div className="row">
          <h2 id="modal-title">{modal && tr(modal)}</h2>
          <button title={tr("Close")} disabled={saving} onClick={closeDialog}>
            <X />
          </button>
        </div>
        {demo && <p>{tr("Demo data. Changes stay in the demo.")}</p>}
        {temporary && modal !== "Settings" && (
          <p>{tr("Temporary data. Cleared when the server stops.")}</p>
        )}
        {error && <p role="alert">{tr(error)}</p>}
        {saving && <p role="status">{tr("Saving changes…")}</p>}

        {modal === "Share week" && (
          <Suspense fallback={<p>{tr("Preparing card…")}</p>}>
            <WeeklyCard
              day={day}
              today={today()}
              trackers={trackers}
              entries={entries}
            />
          </Suspense>
        )}
        {modal.endsWith("tracker") && (
          <form
            inert={saving}
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.name.trim() || !draft.unit.trim())
                return alert(tr("Enter a name and unit."));
              const original = data.trackers.find((row) => row.id === draft.id);
              const display = original && displayTracker(original);
              // Preserve stored labels when only the goal or appearance changed.
              const tracker =
                original && display
                  ? {
                      ...draft,
                      name:
                        draft.name === display.name
                          ? original.name
                          : draft.name,
                      unit:
                        draft.unit === display.unit &&
                        draft.name === display.name
                          ? original.unit
                          : draft.unit,
                    }
                  : draft;
              save({
                type: "saveTracker",
                tracker: { ...tracker, goal: decimal(goalText) },
              });
            }}
          >
            {!draft.id && (
              <div>
                {presetChoices(suggestions)}
                <details className="more-ideas">
                  <summary>{tr("More ideas")}</summary>
                  {presetChoices(moreIdeas)}
                </details>
              </div>
            )}
            <label>
              {tr("Name")}
              <input
                required
                maxLength={36}
                placeholder={tr("e.g. Stretching")}
                value={draft.name}
                onChange={(e) =>
                  draft.id
                    ? T({ ...draft, name: e.target.value })
                    : suggest(e.target.value)
                }
              />
            </label>
            <div className="row">
              <label>
                {tr("Unit")}
                <input
                  required
                  maxLength={18}
                  placeholder={tr("minutes")}
                  value={draft.unit}
                  onChange={(e) => T({ ...draft, unit: e.target.value })}
                />
              </label>
              <label>
                {tr("Goal (optional)")}
                <DecimalInput value={goalText} onChange={setGoalText} />
              </label>
            </div>
            <div className="row">
              <label>
                {tr("Sum entries")}
                <select
                  value={+draft.weekly}
                  onChange={(e) => T({ ...draft, weekly: !!+e.target.value })}
                >
                  <option value="0">{tr("Daily")}</option>
                  <option value="1">{tr("Weekly")}</option>
                </select>
              </label>
              <label>
                {tr("Chart")}
                <select
                  value={+draft.bar}
                  onChange={(e) => T({ ...draft, bar: !!+e.target.value })}
                >
                  <option value="0">{tr("Area")}</option>
                  <option value="1">{tr("Bars")}</option>
                </select>
              </label>
            </div>
            <div>
              <div className="row picker-title">
                <span>{tr("Icon")}</span>
                <button
                  type="button"
                  aria-expanded={moreIcons}
                  aria-controls="tracker-icons"
                  onClick={() => setMoreIcons(!moreIcons)}
                >
                  {tr(moreIcons ? "Show fewer" : "More icons")}
                </button>
              </div>
              <div
                className="choices tracker-icons"
                id="tracker-icons"
                role="group"
                aria-label={tr("Icon")}
              >
                {icons.map(([art, label], i) => {
                  if (
                    i === 7 ||
                    (!moreIcons && i > defaultIcon && draft.icon !== i)
                  )
                    return null;
                  return (
                    <button
                      type="button"
                      title={tr(label)}
                      aria-label={tr("Use {{name}} icon", { name: tr(label) })}
                      aria-pressed={i === draft.icon}
                      key={art}
                      style={{ "--selection": draft.color } as CSSProperties}
                      onClick={() => T({ ...draft, icon: i })}
                    >
                      <img
                        width="26"
                        height="26"
                        alt=""
                        src={iconSource(art)}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
            <div
              className="choices tracker-colors"
              role="group"
              aria-label={tr("Color")}
            >
              {colors.map((color, i) => (
                <button
                  type="button"
                  title={tr(colorNames[i])}
                  aria-label={tr(colorNames[i])}
                  aria-pressed={draft.color === color}
                  key={color}
                  style={{ background: color, color: "black" }}
                  onClick={() => T({ ...draft, color })}
                >
                  {draft.color === color && <Check size={17} />}
                </button>
              ))}
            </div>
            <button className="primary" disabled={saving}>
              {draft.id ? tr("Save changes") : tr("Create tracker")}
            </button>
            {draft.id && (
              <button
                type="button"
                className="danger"
                onClick={() =>
                  confirm(tr("Delete this tracker and all its entries?")) &&
                  save({ type: "deleteTracker", id: draft.id })
                }
              >
                {tr("Delete tracker")}
              </button>
            )}
          </form>
        )}
        {modal.endsWith("entry") && (
          <form
            inert={saving}
            onSubmit={(e) => {
              e.preventDefault();
              save({
                type: "saveEntry",
                entry: { ...entry, value: decimal(amount) },
              });
            }}
          >
            <label>
              {draft.name} ({draft.unit})
              <DecimalInput
                autoFocus
                required
                placeholder={tr("Amount to add")}
                value={amount}
                onChange={setAmount}
              />
            </label>
            {!entry.id && /^(l|ml)$/i.test(draft.unit.trim()) && (
              <div
                className="choices quick-amounts"
                role="group"
                aria-label={tr("Quick amounts")}
              >
                {[250, 330, 500, 750].map((ml) => {
                  const value =
                    draft.unit.trim().toLowerCase() === "l" ? ml / 1000 : ml;
                  return (
                    <button
                      key={ml}
                      type="button"
                      aria-pressed={decimal(amount) === value}
                      onClick={() => setAmount(fmt(value))}
                    >
                      {ml} mL
                    </button>
                  );
                })}
              </div>
            )}
            <label>
              {tr("Date")}
              <input
                required
                type="date"
                max={today()}
                value={entry.date}
                onChange={(e) => E({ ...entry, date: e.target.value })}
              />
            </label>
            <button className="primary" disabled={saving}>
              {tr("Save entry")}
            </button>
            {entry.id && (
              <button
                type="button"
                className="danger"
                onClick={() =>
                  confirm(tr("Delete entry?")) &&
                  save({ type: "deleteEntry", id: entry.id })
                }
              >
                {tr("Delete entry")}
              </button>
            )}
          </form>
        )}
        {modal === "Settings" && (
          <div className="settings">
            <LanguagePicker />
            <ThemeToggle label />
            <SoundToggle label />
            <InstallCadence />
            <button
              onClick={() => {
                closeDialog();
                setSetup(true);
              }}
            >
              {tr("Personalize dashboard")}
            </button>
            <button
              onClick={() => {
                closeDialog();
                P(0);
                S(trackers[0]?.id ?? "0");
                setTip(0);
              }}
            >
              {tr("Show walkthrough")}
            </button>
            {account && <AccountControls account={account} />}
            <p>
              {temporary
                ? tr(
                    "This API demo uses a temporary PostgreSQL database. Reloading keeps your changes. Stopping the server clears them.",
                  )
                : connected
                  ? tr("Changes are saved to your Cadence account.")
                  : tr(
                      "Saved only in this browser on this device. Export regularly to keep a copy.",
                    )}{" "}
              {tr("Changing units does not convert past amounts.")}
            </p>
            {!connected && mode}
            <button
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(data)], {
                    type: "application/json",
                  }),
                );
                a.download = storage + "-" + today() + ".json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              {tr("Export backup")}
            </button>
            {connected ? (
              <p>
                {tr(
                  "Backups can be restored in a browser workspace. Your browser records stay separate.",
                )}
              </p>
            ) : (
              <label>
                {tr("Restore backup")}
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const next = JSON.parse(await f.text());
                      if (!valid(next)) throw Error();
                      if (
                        confirm(
                          tr(
                            demo
                              ? "Replace all current demo data with this backup?"
                              : "Replace all current personal data with this backup?",
                          ),
                        )
                      )
                        save({ type: "restore", data: next });
                    } catch {
                      alert(tr("Invalid backup"));
                    }
                  }}
                />
              </label>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    {usesAccounts ? (
      <AuthGate>
        {(account) => <App key={account.ref} account={account} />}
      </AuthGate>
    ) : location.pathname === "/" ? (
      <Landing local />
    ) : (
      <App />
    )}
  </ThemeProvider>,
);
