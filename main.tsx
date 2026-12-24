import { Insights } from "./Insights";
import { useState, useEffect, useRef, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import {
  Footprints,
  BookOpen,
  PersonStanding,
  Droplets,
  Beef,
  TvMinimal,
  Pill,
  Activity,
  Plus,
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
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import {
  templates,
  colors,
  key,
  date,
  shift,
  series,
  initial,
  valid,
  fmt,
  type Data,
  type Tracker,
  type Entry,
} from "./model";
import "@fontsource-variable/manrope";
import "./style.css";
const icons = [
  Footprints,
  BookOpen,
  PersonStanding,
  Droplets,
  Beef,
  TvMinimal,
  Pill,
  Activity,
];
const pages = ["Dashboard", "Insights", "History"];
const today = () => key(new Date());
const short = (day: string) =>
  date(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const tint = (t: Tracker) => ({ "--accent": t.color }) as CSSProperties;
function Graph({
  t,
  entries,
  end,
  count,
  large = false,
}: {
  t: Tracker;
  entries: Entry[];
  end: string;
  count: number;
  large?: boolean;
}) {
  const points = series(t, entries, end, count),
    id = (large ? "big" : "small") + t.id;
  const Chart = t.bar ? BarChart : AreaChart;
  return (
    <div style={{ height: large ? 260 : 70, minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <Chart
          data={points}
          margin={{
            top: 8,
            right: large ? 16 : 6,
            left: large ? 0 : 3,
            bottom: 3,
          }}
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor={t.color} stopOpacity=".36" />
              <stop offset="100%" stopColor={t.color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="day"
            hide={!large}
            tickFormatter={short}
            tickLine={false}
            axisLine={false}
            minTickGap={25}
          />
          <YAxis
            hide={!large}
            width={48}
            axisLine={false}
            tickLine={false}
            domain={[0, large ? "auto" : (n: number) => Math.max(1, n)]}
          />
          {large && <CartesianGrid vertical={false} stroke="#ffffff13" />}
          {large && t.goal > 0 && (
            <ReferenceLine
              y={t.goal}
              stroke={t.color}
              strokeDasharray="5 6"
              ifOverflow="extendDomain"
            />
          )}
          {large && (
            <Tooltip
              cursor={{ fill: "#ffffff10" }}
              contentStyle={{
                background: "#202127",
                border: 0,
                borderRadius: 12,
              }}
              labelFormatter={(v) =>
                (t.weekly ? "Week of " : "") + short(String(v))
              }
              formatter={(v) => [fmt(Number(v)), t.unit]}
            />
          )}
          {t.bar ? (
            <Bar
              dataKey="value"
              fill={t.color}
              radius={[4, 4, 2, 2]}
              maxBarSize={large ? 42 : 14}
              isAnimationActive={false}
            />
          ) : (
            <Area
              dataKey="value"
              type="monotone"
              strokeWidth={2.6}
              stroke={t.color}
              fill={"url(#" + id + ")"}
              isAnimationActive={false}
              dot={(p) => (
                <circle
                  key={p.index}
                  cx={p.cx}
                  cy={p.cy}
                  r={p.index === count - 1 ? 4 : 0}
                  fill={t.color}
                />
              )}
            />
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}
function App() {
  const [demo, setDemo] = useState(localStorage.mode !== "personal");
  const storage = demo ? "cadence-demo" : "cadence-personal";
  const [data, set] = useState<Data>(
    () => JSON.parse(localStorage.getItem(storage) || "null") ?? initial(demo),
  );
  const { trackers, entries } = data;
  const [day, D] = useState(today),
    [page, P] = useState(0),
    [selected, S] = useState("0"),
    [range, R] = useState(14);
  const [modal, M] = useState(""),
    [draft, T] = useState(templates[0]),
    [entry, E] = useState<Entry>({ id: "", tracker: "", date: day, value: 0 });
  const dialog = useRef<HTMLDialogElement>(null);
  const active = trackers.find((t) => t.id === selected) || trackers[0];
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);

  function save(next: Data) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      set(next);
      M("");
    } catch {
      alert("Storage full. Export a backup before continuing.");
    }
  }
  function edit(t: Tracker) {
    T(t);
    M("Edit tracker");
  }
  function log(t: Tracker, e?: Entry) {
    T(t);
    E(e || { id: "", tracker: t.id, date: day, value: 0 });
    M(e ? "Edit entry" : "Add entry");
  }
  const blank = {
    ...templates[0],
    name: "",
    unit: "",
    goal: 0,
    icon: 7,
    id: "",
  };
  function suggest(name: string) {
    const match = templates.find(
      (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
    );
    T(match ? { ...match, id: "", name } : { ...draft, name });
  }
  const mode = (
    <button
      className="mode"
      onClick={() => {
        localStorage.mode = demo ? "personal" : "demo";
        setDemo(!demo);
        location.reload();
      }}
    >
      {demo ? "Demo · Start tracking" : "View demo"}
    </button>
  );
  const chart = active && (
    <section style={tint(active)}>
      <div className="row wrap">
        <h2>Activity trends</h2>
        <div className="actions">
          <select
            aria-label="Trend tracker"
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
            aria-label="Range"
            value={range}
            onChange={(e) => R(+e.target.value)}
          >
            {[7, 14, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} {active.weekly ? "weeks" : "days"}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p>
        {active.unit}{" "}
        {active.goal > 0 && " · Dashed line shows goal of " + fmt(active.goal)}{" "}
        {active.weekly && " · Weeks start Monday"}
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
              stroke="#73edc4"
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
                  onClick={() => P(i)}
                >
                  <Icon size={17} />
                  {name}
                </button>
              );
            })}
          </nav>
          <div className="actions">
            {mode}
            <button title="Settings" onClick={() => M("Settings")}>
              <Settings2 size={20} />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="row wrap top">
          <h1>{["Overview", "Insights", "History"][page]}</h1>
          <div className="actions">
            <div className="switch">
              <button title="Previous day" onClick={() => D(shift(day, -1))}>
                <ChevronLeft />
              </button>
              <label>
                <CalendarDays size={17} />
                {day === today() ? "Today, " : ""}
                {short(day)}
                {day.slice(0, 4) !== today().slice(0, 4) &&
                  ", " + day.slice(0, 4)}
                <input
                  aria-label="Dashboard date"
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
                title="Next day"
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
                M("New tracker");
              }}
            >
              <Plus size={19} />
              New tracker
            </button>
          </div>
        </div>
        {!page && (
          <div className="grid">
            {trackers.map((t) => {
              const Icon = icons[t.icon],
                value = series(t, entries, day, 1)[0].value;
              return (
                <article key={t.id} style={tint(t)}>
                  <div className="row">
                    <button
                      className="name"
                      onClick={() => {
                        S(t.id);
                        P(1);
                      }}
                    >
                      <i>
                        <Icon size={22} />
                      </i>
                      {t.name}
                    </button>
                    <button
                      className="edit"
                      title={"Edit " + t.name}
                      onClick={() => edit(t)}
                    >
                      •••
                    </button>
                  </div>
                  <div className="value">
                    {fmt(value)}{" "}
                    <span>
                      {t.goal > 0 && "/ " + fmt(t.goal)} {t.unit}
                    </span>
                  </div>
                  <Graph t={t} entries={entries} end={day} count={14} />
                  <div className="row bottom">
                    <span>
                      {t.goal > 0 && (
                        <b>{Math.round((value / t.goal) * 100)}% </b>
                      )}
                      {t.weekly ? "Weekly" : "Daily"}{" "}
                      {t.goal ? "goal" : "total"}
                    </span>
                    <button
                      className="add"
                      title={"Log " + t.name}
                      onClick={() => log(t)}
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {!active && <p>Create a tracker to get started.</p>}
        {page !== 2 ? (
          chart
        ) : (
          <section>
            <h2>Entries through {short(day)}</h2>
            {!entries.some((e) => e.date <= day) && <p>No entries yet.</p>}
            {entries
              .filter((e) => e.date <= day)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => {
                const t = trackers.find((t) => t.id === e.tracker)!;
                return (
                  <div className="row line" key={e.id} style={tint(t)}>
                    <span>
                      {e.date} · {t.name}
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
      </main>
      <dialog ref={dialog} onCancel={() => M("")}>
        <div className="row">
          <h2>{modal}</h2>
          <button title="Close" onClick={() => M("")}>
            <X />
          </button>
        </div>
        {demo && <p>Demo data · Changes stay in the demo.</p>}

        {modal.endsWith("tracker") && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.name.trim() || !draft.unit.trim())
                return alert("Enter a name and unit.");
              save({
                ...data,
                trackers: draft.id
                  ? trackers.map((t) => (t.id === draft.id ? draft : t))
                  : [...trackers, { ...draft, id: crypto.randomUUID() }],
              });
            }}
          >
            {!draft.id && (
              <div className="choices">
                {templates.map((t) => (
                  <button
                    type="button"
                    key={t.name}
                    onClick={() => suggest(t.name)}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}
            <label>
              Name
              <input
                required
                maxLength={36}
                placeholder="e.g. Magnesium"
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
                Unit
                <input
                  required
                  maxLength={18}
                  placeholder="mg"
                  value={draft.unit}
                  onChange={(e) => T({ ...draft, unit: e.target.value })}
                />
              </label>
              <label>
                Goal (optional)
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draft.goal || ""}
                  onChange={(e) => T({ ...draft, goal: +e.target.value })}
                />
              </label>
            </div>
            <div className="row">
              <label>
                Sum entries
                <select
                  value={+draft.weekly}
                  onChange={(e) => T({ ...draft, weekly: !!+e.target.value })}
                >
                  <option value="0">Daily</option>
                  <option value="1">Weekly</option>
                </select>
              </label>
              <label>
                Chart
                <select
                  value={+draft.bar}
                  onChange={(e) => T({ ...draft, bar: !!+e.target.value })}
                >
                  <option value="0">Area</option>
                  <option value="1">Bars</option>
                </select>
              </label>
            </div>
            <div className="choices">
              {icons.map((Icon, i) => (
                <button
                  type="button"
                  title={templates[i]?.name || "Activity"}
                  style={{ color: i === draft.icon ? draft.color : "" }}
                  key={i}
                  onClick={() => T({ ...draft, icon: i })}
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
            <div className="choices">
              {colors.map((color) => (
                <button
                  type="button"
                  aria-label={color}
                  key={color}
                  style={{
                    background: color,
                    color: "black",
                    width: 32,
                    height: 32,
                  }}
                  onClick={() => T({ ...draft, color })}
                >
                  {draft.color === color && <Check size={17} />}
                </button>
              ))}
            </div>
            <button className="primary">
              {draft.id ? "Save changes" : "Create tracker"}
            </button>
            {draft.id && (
              <button
                type="button"
                className="danger"
                onClick={() =>
                  confirm("Delete this tracker and all its entries?") &&
                  save({
                    trackers: trackers.filter((t) => t.id !== draft.id),
                    entries: entries.filter((e) => e.tracker !== draft.id),
                  })
                }
              >
                Delete tracker
              </button>
            )}
          </form>
        )}
        {modal.endsWith("entry") && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save({
                ...data,
                entries: entry.id
                  ? entries.map((v) => (v.id === entry.id ? entry : v))
                  : [{ ...entry, id: crypto.randomUUID() }, ...entries],
              });
            }}
          >
            <label>
              {draft.name} ({draft.unit})
              <input
                autoFocus
                required
                type="number"
                min=".0001"
                step="any"
                placeholder="Amount to add"
                value={entry.value || ""}
                onChange={(e) => E({ ...entry, value: +e.target.value })}
              />
            </label>
            <label>
              Date
              <input
                required
                type="date"
                max={today()}
                value={entry.date}
                onChange={(e) => E({ ...entry, date: e.target.value })}
              />
            </label>
            <button className="primary">Save entry</button>
            {entry.id && (
              <button
                type="button"
                className="danger"
                onClick={() =>
                  confirm("Delete entry?") &&
                  save({
                    ...data,
                    entries: entries.filter((e) => e.id !== entry.id),
                  })
                }
              >
                Delete entry
              </button>
            )}
          </form>
        )}
        {modal === "Settings" && (
          <div className="settings">
            <p>
              Saved only in this browser on this device. Export regularly to
              keep a copy. Changing units does not convert past amounts.
            </p>
            {mode}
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
              Export backup
            </button>
            <label>
              Restore backup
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
                        "Replace all current " +
                          (demo ? "demo" : "personal") +
                          " data with this backup?",
                      )
                    )
                      save(next);
                  } catch {
                    alert("Invalid backup");
                  }
                }}
              />
            </label>
          </div>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
