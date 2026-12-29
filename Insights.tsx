import { fmt, locale, tr, period as unit } from "./i18n";
import { useState, type ReactNode } from "react";
import { Flame, Trophy, Target, ChartNoAxesCombined } from "lucide-react";
import { compare, streaks, summarize } from "./analytics";
import { series, date, type Tracker, type Entry } from "./model";
import "./insights.css";

// Round only for display. Keep the underlying measurements for comparisons.
const displayAverage = (value: number, unit: string, digits: number) =>
  /^(pas|steps?)$/i.test(unit.trim())
    ? Math.round(value)
    : Number(value.toFixed(digits));

type Props = {
  t: Tracker;
  entries: Entry[];
  end: string;
  today: string;
  count: number;
};
const label = (s: string) =>
  date(s).toLocaleDateString(locale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function Insights(
  props: Props & { trackers: Tracker[]; children: ReactNode },
) {
  const { t, entries, end, today, count, trackers, children } = props;
  const streak = streaks(t, entries, end, today);
  const summary = summarize(t, entries, end, count);
  const { change, logged, previous, mean } = summary;
  const periods = unit(t.weekly, count);
  const others = trackers.filter((other) => other.id !== t.id);
  return (
    <div className="insights">
      <div className="stats">
        <div>
          <span>
            <Flame />
            {tr("Current streak")}
          </span>
          <strong>
            {streak.current} {unit(t.weekly, streak.current)}
          </strong>
          <small>
            {!streak.current
              ? tr("No active streak")
              : streak.held
                ? tr("Still in progress")
                : t.goal
                  ? tr("Goal met")
                  : tr("Activity logged")}
          </small>
        </div>
        <div>
          <span>
            <Trophy />
            {tr("Best streak")}
          </span>
          <strong>
            {streak.best} {unit(t.weekly, streak.best)}
          </strong>
          <small>{tr("Through {{date}}", { date: label(end) })}</small>
        </div>
        <div>
          <span>
            <Target />
            {t.goal ? tr("Goal reached") : tr("Activity logged")}
          </span>
          <strong>
            {summary.hits} / {count}
          </strong>
          <small>
            {tr(t.weekly ? "Last {{count}} weeks" : "Last {{count}} days", {
              count,
            })}
          </small>
        </div>
        <div>
          <span>
            <ChartNoAxesCombined />
            {tr("Average")}
          </span>
          <strong>
            {logged ? fmt(displayAverage(mean, t.unit, 4)) + " " + t.unit : "—"}
          </strong>
          <small>
            {tr("{{count}} logged {{unit}}", {
              count: logged,
              unit: unit(t.weekly, logged),
            })}
          </small>
        </div>
      </div>
      <div className="takeaway">
        {!logged ? (
          tr("Add an entry for {{name}} to start seeing patterns.", {
            name: t.name,
          })
        ) : change === null ? (
          tr(
            "Log at least three {{units}} in each of two consecutive {{count}}-{{unit}} windows to compare averages.",
            { units: periods, count, unit: unit(t.weekly, 1) },
          )
        ) : (
          <>
            {tr("Your average for {{name}}", { name: t.name })}{" "}
            <b>
              {Math.abs(change) < 0.05
                ? tr("held steady")
                : tr(
                    change > 0
                      ? "was {{amount}}% higher"
                      : "was {{amount}}% lower",
                    { amount: fmt(+Math.abs(change).toFixed(1)) },
                  )}
            </b>{" "}
            {tr(
              "compared with the previous {{count}} {{units}}. You logged {{logged}} {{units}} this time and {{previous}} before.",
              { count, units: periods, logged, previous: previous.logged },
            )}
          </>
        )}{" "}
      </div>
      {children}
      <div className="panels">
        <Calendar key={t.id + end} {...props} />
        {others.length ? (
          <Relationship {...props} others={others} />
        ) : (
          <div>
            <h2>{tr("Compare trackers")}</h2>
            <p>{tr("Create a second tracker to compare activity.")}</p>
          </div>
        )}
      </div>
      <p className="foot">
        {tr(
          "Streaks use your current goal, or any logged amount without a goal. An unfinished period keeps the preceding streak alive. Averages skip missing logs and include the selected period so far.",
        )}
      </p>
    </div>
  );
}

function Calendar({ t, entries, end }: Props) {
  const [focus, setFocus] = useState(end);
  const weekly = t.weekly;
  const weekday = (date(end).getDay() + 6) % 7;
  const points = series(t, entries, end, weekly ? 52 : 14 * 7 + weekday + 1);
  const max = t.goal || Math.max(...points.map((p) => p.value), 0.0001);
  const detail = (p: (typeof points)[number]) =>
    (weekly ? tr("Week of {{date}}", { date: label(p.day) }) : label(p.day)) +
    ", " +
    (p.value ? fmt(p.value) + " " + t.unit : tr("No log"));
  const active =
    points.find((p) => p.day === focus) ?? points[points.length - 1];
  return (
    <div>
      <h2>{tr("Activity map")}</h2>
      <p>
        {weekly
          ? tr("52 weeks, one column at a time")
          : tr("15 weeks from Monday to Sunday")}
      </p>
      <div className={"calendar " + (weekly ? "weekly" : "daily")}>
        {!weekly && (
          <div className="weekdays">
            {Array.from({ length: 7 }, (_, i) =>
              new Date(2024, 0, 1 + i).toLocaleDateString(locale(), {
                weekday: "narrow",
              }),
            ).map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
        )}
        <div className="cells">
          {points.map((p) => (
            <button
              type="button"
              aria-label={detail(p)}
              key={p.day}
              className={p === active ? "chosen" : ""}
              onFocus={() => setFocus(p.day)}
              onMouseEnter={() => setFocus(p.day)}
              onClick={() => setFocus(p.day)}
              style={{
                background: p.value
                  ? "color-mix(in srgb,var(--accent) " +
                    (20 + 80 * Math.min(1, p.value / max)) +
                    "%,var(--cell-base,#17181d))"
                  : "var(--cell-empty,#303139)",
              }}
            />
          ))}
        </div>
      </div>
      <div className="legend">
        {tr("No log")}{" "}
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <i key={n} style={{ opacity: n || 0.12 }} />
        ))}
        {t.goal ? tr("Goal met") : tr("Peak")}
      </div>
      <output>{detail(active)}</output>
    </div>
  );
}

function Relationship({
  t,
  others,
  entries,
  end,
  count,
  today,
}: Props & { others: Tracker[] }) {
  const [id, choose] = useState("");
  const other = others.find((o) => o.id === id) || others[0];
  const { pairs, groups, weekly, until } = compare(
    t,
    other,
    entries,
    end,
    count,
    today,
  );
  const period = unit(weekly, 1),
    units = unit(weekly, 2);
  const round = (n: number) => displayAverage(n, other.unit, 2);
  const difference = groups
    ? round(round(groups.high.average) - round(groups.low.average))
    : 0;
  return (
    <div className="comparison">
      <div className="row wrap">
        <h2>{tr("Compare with")}</h2>
        <select
          aria-label={tr("Comparison tracker")}
          value={other.id}
          onChange={(e) => choose(e.target.value)}
        >
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>
      <div aria-live="polite">
        {groups ? (
          <>
            <p className="finding">
              {tr(
                "On {{units}} with higher {{name}} totals, your {{other}} average was",
                { units, name: t.name, other: other.name },
              )}{" "}
              <b>
                {difference === 0
                  ? tr("about the same")
                  : tr(
                      difference > 0 ? "{{amount}} higher" : "{{amount}} lower",
                      { amount: fmt(Math.abs(difference)) + " " + other.unit },
                    )}
              </b>
              .
            </p>
            {[groups.high, groups.low].map((group, i) => (
              <div className="bucket" key={i}>
                <div className="row wrap">
                  <span>
                    {tr(i ? "Below" : "At least")} {fmt(groups.threshold)}{" "}
                    {t.unit}{" "}
                    <small>
                      ({group.size} {unit(weekly, group.size)})
                    </small>
                  </span>
                  <b>
                    {fmt(round(group.average))} {other.unit} / {period}
                  </b>
                </div>
                <div className="track">
                  <div
                    style={{
                      width:
                        (100 * group.average) /
                          Math.max(groups.high.average, groups.low.average) +
                        "%",
                      background:
                        "color-mix(in srgb," +
                        other.color +
                        " var(--chart-strength,100%),#111825)",
                      opacity: i ? 0.6 : 1,
                    }}
                  />
                </div>
              </div>
            ))}
          </>
        ) : (
          <p>
            {pairs.length < 7
              ? tr(
                  "Log both trackers for at least 7 complete {{units}} to compare averages. Try a longer range.",
                  { units },
                )
              : tr(
                  "Your {{name}} totals are too similar to form two groups of at least three {{units}}. Try a longer range.",
                  { name: t.name, units },
                )}
          </p>
        )}
        <p className="foot">
          {tr(
            "Both logged in {{pairs}} of {{count}} complete {{units}} through {{date}}.",
            { pairs: pairs.length, count, units, date: label(until) },
          )}{" "}
          {weekly && tr("Both totals are weekly.")}{" "}
          {tr("Missing logs are skipped.")}
        </p>
      </div>
    </div>
  );
}
