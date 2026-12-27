import { useState, useRef, useLayoutEffect, type CSSProperties } from "react";
import { ArrowRight, ArrowLeft, Check, X } from "lucide-react";
import { starterTrackers, templates, type Tracker } from "./model";
import { tr, displayTracker, LanguagePicker, locale } from "./i18n";
import { feedback, SoundToggle } from "./Feedback";
import logo from "./cadence.svg";
import "./welcome.css";
import { ThemeToggle } from "./Theme";

const interests = [
  { label: "Movement", art: "running_shoe", ids: ["0", "18"] },
  { label: "Rest", art: "crescent_moon", ids: ["13"] },
  { label: "Food & drink", art: "avocado", ids: ["3", "19"] },
  { label: "Learning", art: "books", ids: ["1", "11"] },
  { label: "Wellbeing", art: "lotus", ids: ["10", "20"] },
  { label: "Home", art: "house", ids: ["21"] },
  { label: "Relationships", art: "two_hearts", ids: ["22"] },
  { label: "Money", art: "money_bag", ids: ["14"] },
  { label: "Outdoors", art: "compass", ids: ["15"] },
  { label: "Creativity", art: "artist_palette", ids: ["9"] },
  { label: "Music", art: "headphone", ids: ["12"] },
  { label: "Focus", art: "telescope", ids: ["17"] },
];
const titles = [
  "What are you into?",
  "What would help you most?",
  "Set up your trackers",
];
const hints = [
  "Pick as many interests as you like.",
  "Choose a starting point. You can adjust each goal next.",
  "Choose what to count and how often. Leave a goal blank to track without a target.",
];
const plans = [
  ["Start small", "Ease in with lighter goals.", "seedling"],
  ["Build a routine", "Try a suggested daily or weekly goal.", "calendar"],
  ["Just observe", "Record what happens without a target.", "telescope"],
];
const unitOptions: Record<string, string[]> = {
  steps: ["km", "miles"],
  pages: ["chapters", "minutes"],
  runs: ["km", "miles", "minutes"],
  L: ["mL", "glasses"],
  g: ["mg"],
  mg: ["g"],
  episodes: ["minutes", "hours"],
  sessions: ["hours", "minutes"],
  meals: ["days"],
  minutes: ["hours", "sessions"],
  hours: ["minutes"],
  EUR: ["USD", "GBP", "MAD"],
};
function unitName(unit: string) {
  const names: Record<string, string> = {
    L: "liters",
    mL: "milliliters",
    g: "grams",
    mg: "milligrams",
    km: "kilometers",
    EUR: "euros",
  };
  return tr(names[unit] ?? unit);
}
function Art({ name }: { name: string }) {
  return (
    <img
      className="setup-art"
      alt=""
      draggable={false}
      src={"/emoji/" + name + ".png"}
    />
  );
}
function delay(i: number) {
  return { "--order": Math.min(i, 8) } as CSSProperties;
}

type Props = {
  existing: Tracker[];
  busy: boolean;
  error: string;
  exit: () => void;
  apply: (choices: Tracker[], tour: boolean) => void;
};
type Edit = {
  goal?: string;
  unit?: string;
  custom?: boolean;
  weekly?: boolean;
  removed?: boolean;
};
export function Welcome({ existing, busy, error, exit, apply }: Props) {
  const [step, go] = useState(0);
  const [picks, pick] = useState<string[]>([]);
  const [plan, choose] = useState(1);
  const [edits, setEdits] = useState<Record<string, Edit>>({});

  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  const available = templates.filter(
    (t) =>
      !existing.some(
        (row) =>
          row.id === t.id ||
          row.name.toLowerCase() === t.name.toLowerCase() ||
          row.name.toLowerCase() === displayTracker(t).name.toLowerCase(),
      ),
  );
  const suggestions = available.filter((t) =>
    interests.some(
      (item) => picks.includes(item.label) && item.ids.includes(t.id),
    ),
  );
  const fresh = !existing.length;
  const update = (id: string, patch: Edit) =>
    setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  function goal(t: Tracker) {
    const edit = edits[t.id];
    if (edit?.goal !== undefined) return edit.goal;
    return String(
      (plan === 0 ? Math.ceil(t.goal / 2) : plan === 1 ? t.goal : 0) || "",
    );
  }
  const selected = suggestions
    .filter((t) => !edits[t.id]?.removed)
    .map((t) => ({
      ...t,
      goal: Number(goal(t)),
      unit: edits[t.id]?.unit?.trim() ?? t.unit,
      weekly: edits[t.id]?.weekly ?? t.weekly,
    }));
  const list = new Intl.ListFormat(locale(), {
    style: "short",
    type: "conjunction",
  });
  function skip() {
    if (fresh) apply(starterTrackers, false);
    else exit();
  }
  return (
    <main className="welcome">
      <svg
        className="welcome-waves"
        aria-hidden="true"
        viewBox="0 0 1400 800"
        preserveAspectRatio="none"
      >
        {Array.from({ length: 18 }, (_, i) => (
          <path
            key={i}
            d={`M-50 ${260 + i * 10} C200 ${130 + i * 19} 400 920 760 ${620 + i * 5} S1180 ${130 + i * 17} 1460 ${210 + i * 9}`}
          />
        ))}
      </svg>
      <div className="welcome-bar row">
        <strong>
          <img src={logo} width="34" alt="" />
          Cadence
        </strong>
        <div className="actions">
          <ThemeToggle />
          <SoundToggle />
          <LanguagePicker />
        </div>
      </div>
      <div
        className={"setup step-" + step}
        onClickCapture={(e) => {
          const button = (e.target as Element).closest("button");
          if (button)
            feedback(
              button.type === "submit"
                ? "next"
                : button.getAttribute("aria-pressed") === "true"
                  ? "release"
                  : "pick",
            );
        }}
      >
        <div className="setup-top row">
          <span>{tr("Step {{n}} of 3", { n: step + 1 })}</span>
          <button disabled={busy} onClick={skip}>
            {tr(fresh ? "Skip and use defaults" : "Cancel")}
          </button>
        </div>
        <div className="progress-strips" aria-hidden="true">
          {titles.map((title, i) => (
            <span className={i <= step ? "lit" : ""} key={title} />
          ))}
        </div>
        <div className="setup-stage" key={step}>
          <h1 tabIndex={-1} ref={heading}>
            {tr(titles[step])}
          </h1>
          <p>{tr(hints[step])}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || !suggestions.length) return;
              if (step < 2) go(step + 1);
              else if (selected.length && selected.every((t) => t.unit))
                apply(selected, true);
            }}
          >
            {step === 0 && (
              <div className="interest-grid">
                {interests.map(({ label, ids, art }, i) => {
                  const on = picks.includes(label),
                    items = available.filter((t) => ids.includes(t.id));
                  return (
                    <button
                      type="button"
                      className="interest"
                      disabled={!items.length}
                      aria-pressed={on}
                      key={label}
                      style={delay(i)}
                      onClick={() =>
                        pick(
                          on
                            ? picks.filter((x) => x !== label)
                            : [...picks, label],
                        )
                      }
                    >
                      <Art name={art} />
                      <span>
                        <b>{tr(label)}</b>
                        <small>
                          {items.length
                            ? list.format(
                                items.map((t) => displayTracker(t).name),
                              )
                            : tr("Already on your dashboard")}
                        </small>
                      </span>
                      {on && <Check size={16} />}
                    </button>
                  );
                })}
              </div>
            )}
            {step === 1 && (
              <div className="review">
                {plans.map(([title, hint, art], i) => (
                  <button
                    type="button"
                    className="plan"
                    style={delay(i)}
                    key={title}
                    aria-pressed={plan === i}
                    onClick={() => {
                      if (i !== plan) {
                        choose(i);
                        setEdits(
                          Object.fromEntries(
                            Object.entries(edits).map(([id, e]) => [
                              id,
                              {
                                ...e,
                                goal:
                                  e.unit !== undefined || e.weekly !== undefined
                                    ? ""
                                    : undefined,
                              },
                            ]),
                          ),
                        );
                      }
                    }}
                  >
                    <Art name={art} />
                    <span>
                      <b>{tr(title)}</b>
                      <small>{tr(hint)}</small>
                    </span>
                    <span className="plan-check">
                      {plan === i && <Check size={15} />}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {step === 2 && (
              <div className="review">
                {suggestions.map((t, i) => {
                  const { name } = displayTracker(t),
                    edit = edits[t.id] ?? {},
                    disabled = busy || !!edit.removed;
                  const units = [t.unit, ...(unitOptions[t.unit] ?? [])];
                  const unit = edit.unit ?? t.unit;
                  return (
                    <div key={t.id} className="review-row" style={delay(i)}>
                      <label className="keep">
                        <input
                          disabled={busy}
                          type="checkbox"
                          checked={!edit.removed}
                          onChange={() =>
                            update(t.id, { removed: !edit.removed })
                          }
                        />
                        <b>{name}</b>
                      </label>
                      <label>
                        {tr("Goal")}
                        <input
                          type="number"
                          disabled={disabled}
                          min="0"
                          max="1000000000"
                          step="any"
                          aria-label={tr("Goal for {{name}}", { name })}
                          placeholder={tr("No goal")}
                          value={goal(t)}
                          onChange={(e) =>
                            update(t.id, { goal: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        {tr("Unit")}
                        <select
                          aria-label={tr("Unit for {{name}}", { name })}
                          disabled={disabled}
                          value={edit.custom ? "custom" : unit}
                          onChange={(e) => {
                            const v = e.target.value;
                            update(t.id, {
                              custom: v === "custom",
                              unit: v === "custom" ? "" : v,
                              goal: "",
                            });
                          }}
                        >
                          {units.map((u) => (
                            <option key={u} value={u}>
                              {unitName(u)}
                            </option>
                          ))}
                          <option value="custom">{tr("Custom unit")}</option>
                        </select>
                      </label>
                      <label>
                        {tr("Frequency")}
                        <select
                          disabled={disabled}
                          aria-label={tr("Frequency for {{name}}", { name })}
                          value={Number(edit.weekly ?? t.weekly)}
                          onChange={(e) =>
                            update(t.id, { weekly: e.target.value === "1" })
                          }
                        >
                          <option value="0">{tr("Per day")}</option>
                          <option value="1">{tr("Per week")}</option>
                        </select>
                      </label>
                      {edit.custom && (
                        <label className="custom-unit">
                          {tr("Custom unit for {{name}}", { name })}
                          <input
                            required
                            pattern=".*\S.*"
                            disabled={disabled}
                            value={unit}
                            maxLength={18}
                            onChange={(e) =>
                              update(t.id, { unit: e.target.value })
                            }
                          />
                        </label>
                      )}
                      {edit.unit !== undefined &&
                        !disabled &&
                        !goal(t) &&
                        plan !== 2 && (
                          <small className="unit-note" role="status">
                            {tr(
                              "New unit selected. Enter a matching goal or leave it blank.",
                            )}
                          </small>
                        )}
                    </div>
                  );
                })}
              </div>
            )}
            {error && <p role="alert">{tr(error)}</p>}
            <div className="setup-footer row">
              {step > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => go(step - 1)}
                >
                  <ArrowLeft size={16} />
                  {tr("Back")}
                </button>
              ) : (
                <button type="button" disabled={busy} onClick={exit}>
                  {tr(fresh ? "Choose my own" : "Back to dashboard")}
                </button>
              )}
              <button
                className="primary"
                type="submit"
                disabled={
                  busy ||
                  !suggestions.length ||
                  (step === 2 && !selected.length)
                }
              >
                {tr(
                  busy
                    ? "Saving changes…"
                    : step === 2
                      ? "Add trackers"
                      : "Next",
                )}
                <ArrowRight size={17} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

export const tips = [
  [
    "waving_hand",
    "Log an activity",
    "Tap + to add an amount. We’ll total your entries for you.",
    "article[data-current=true] .add",
    0,
  ],
  [
    "chart_increasing",
    "Explore your progress",
    "Select the tracker name to see your graph, streaks and comparisons.",
    "article[data-current=true] .name",
    0,
  ],
  [
    "telescope",
    "Zoom out",
    "Switch between 7 and 90 days or weeks to spot longer trends.",
    "[data-range]",
    1,
  ],
  [
    "calendar",
    "Look back",
    "Pick a date to see your totals as they were that day. Use the arrows to move one day at a time.",
    ".switch",
    1,
  ],
  [
    "books",
    "Correct an entry",
    "Open a past entry here to change its amount or date. Your graphs update automatically.",
    "section h2",
    2,
  ],
  [
    "potted_plant",
    "Adjust your goals",
    "Use the three dots to change the goal, color or chart for a tracker.",
    "article[data-current=true] .edit",
    0,
  ],
  [
    "rocket",
    "Make it yours",
    "Choose New tracker to add any activity. You can edit past entries in History.",
    ".top .primary",
    0,
  ],
] as const;
export function Guide({
  step,
  back,
  advance,
  close,
}: {
  step: number;
  back: () => void;
  advance: () => void;
  close: () => void;
}) {
  const [art, title, hint, selector] = tips[step];
  const card = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = card.current!;
    const anchor = el.parentElement!.querySelector<HTMLElement>(selector);
    if (!anchor) return;
    anchor.classList.add("tour-target");
    function position() {
      const rect = anchor!.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const x = Math.max(
        12,
        Math.min(center - el.offsetWidth / 2, innerWidth - el.offsetWidth - 12),
      );
      const above =
        rect.bottom + el.offsetHeight + 24 > innerHeight &&
        rect.top > el.offsetHeight + 24;
      el.dataset.above = String(above);
      el.style.left = x + "px";
      el.style.top =
        (above ? rect.top - el.offsetHeight - 14 : rect.bottom + 14) + "px";
      el.style.setProperty(
        "--pointer",
        Math.min(el.offsetWidth - 23, Math.max(23, center - x)) + "px",
      );
    }
    position();
    const rect = el.getBoundingClientRect();
    if (
      rect.bottom > innerHeight ||
      rect.top < 0 ||
      anchor.getBoundingClientRect().top < 0 ||
      anchor.getBoundingClientRect().bottom > innerHeight
    )
      anchor.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    const observer = new ResizeObserver(position);
    observer.observe(el);
    observer.observe(anchor);
    window.addEventListener("scroll", position, { passive: true });
    window.addEventListener("resize", position);
    return () => {
      anchor.classList.remove("tour-target");
      observer.disconnect();
      window.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
    };
  }, [selector]);
  return (
    <aside ref={card} className="guide" aria-live="polite">
      <div className="tour-meter">
        <div style={{ width: ((step + 1) / tips.length) * 100 + "%" }} />
      </div>
      <div key={step} className="guide-content">
        <Art name={art} />
        <div>
          <b>{tr(title)}</b>
          <p>{tr(hint)}</p>
        </div>
        <button onClick={close} aria-label={tr("Close")}>
          <X size={16} />
        </button>
        <div className="row">
          <small
            aria-label={tr("Step {{n}} of {{count}}", {
              n: step + 1,
              count: tips.length,
            })}
          >
            {step + 1} / {tips.length}
          </small>
          <button onClick={back} disabled={!step} aria-label={tr("Back")}>
            <ArrowLeft size={16} />
          </button>
          <button onClick={advance}>
            {tr(step === tips.length - 1 ? "Finish" : "Next")}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}
