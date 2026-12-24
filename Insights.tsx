import { useState, type ReactNode } from "react";
import { Flame, Trophy, Target, ChartNoAxesCombined } from "lucide-react";
import { compare, streaks, summarize } from "./analytics";
import { fmt, series, date, type Tracker, type Entry } from "./model";
import "./insights.css";

type Props = {
  t: Tracker;
  entries: Entry[];
  end: string;
  today: string;
  count: number;
};
const label = (s: string) =>
  date(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const unit = (weekly: boolean, n: number) =>
  (weekly ? "week" : "day") + (n === 1 ? "" : "s");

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
            Current streak
          </span>
          <strong>
            {streak.current} {unit(t.weekly, streak.current)}
          </strong>
          <small>
            {!streak.current
              ? "No active streak"
              : streak.held
                ? "Still in progress"
                : t.goal
                  ? "Goal met"
                  : "Activity logged"}
          </small>
        </div>
        <div>
          <span>
            <Trophy />
            Best streak
          </span>
          <strong>
            {streak.best} {unit(t.weekly, streak.best)}
          </strong>
          <small>Through {label(end)}</small>
        </div>
        <div>
          <span>
            <Target />
            {t.goal ? "Goal reached" : "Activity logged"}
          </span>
          <strong>
            {summary.hits} / {count}
          </strong>
          <small>
            Last {count} {periods}
          </small>
        </div>
        <div>
          <span>
            <ChartNoAxesCombined />
            Average
          </span>
          <strong>{logged ? fmt(+mean.toFixed(4)) + " " + t.unit : "—"}</strong>
          <small>
            {logged} logged {unit(t.weekly, logged)}
          </small>
        </div>
      </div>
      <div className="takeaway">
        {!logged ? (
          "Add an entry for " + t.name + " to start seeing patterns."
        ) : change === null ? (
          "Log at least three " +
          periods +
          " in each of two consecutive " +
          count +
          "-" +
          unit(t.weekly, 1) +
          " windows to compare averages."
        ) : (
          <>
            Your average for <b>{t.name}</b>{" "}
            {Math.abs(change) < 0.05 ? (
              "held steady"
            ) : (
              <>
                was{" "}
                <b>
                  {fmt(+Math.abs(change).toFixed(1))}%{" "}
                  {change > 0 ? "higher" : "lower"}
                </b>
              </>
            )}{" "}
            than in the previous {count} {periods}. You logged {logged}{" "}
            {periods} this time and {previous.logged} before.
          </>
        )}
      </div>
      {children}
      <div className="panels">
        <Calendar key={t.id + end} {...props} />
        {others.length ? (
          <Relationship {...props} others={others} />
        ) : (
          <div>
            <h2>Compare trackers</h2>
            <p>Create a second tracker to compare activity.</p>
          </div>
        )}
      </div>
      <p className="foot">
        Streaks use your current goal, or any logged amount without a goal. An
        unfinished period keeps the preceding streak alive. Averages skip
        missing logs and include the selected period so far.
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
    (weekly ? "Week of " : "") +
    label(p.day) +
    " · " +
    (p.value ? fmt(p.value) + " " + t.unit : "No log");
  const active =
    points.find((p) => p.day === focus) ?? points[points.length - 1];
  return (
    <div>
      <h2>Activity map</h2>
      <p>
        {weekly
          ? "52 weeks · Read down each column"
          : "15 weeks · Monday to Sunday"}
      </p>
      <div className={"calendar " + (weekly ? "weekly" : "daily")}>
        {!weekly && (
          <div className="weekdays">
            {"MTWTFSS".split("").map((d, i) => (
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
                    "%,#17181d)"
                  : "#303139",
              }}
            />
          ))}
        </div>
      </div>
      <div className="legend">
        No log{" "}
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <i key={n} style={{ opacity: n || 0.12 }} />
        ))}
        {t.goal ? "Goal met" : "Peak"}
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
  const period = weekly ? "week" : "day";
  const round = (n: number) => Number(n.toFixed(2));
  const difference = groups
    ? round(round(groups.high.average) - round(groups.low.average))
    : 0;
  return (
    <div className="comparison">
      <div className="row wrap">
        <h2>Compare with</h2>
        <select
          aria-label="Comparison tracker"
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
              On {period}s with higher {t.name} totals, your {other.name}{" "}
              average was{" "}
              <b>
                {difference === 0
                  ? "about the same"
                  : fmt(Math.abs(difference)) +
                    " " +
                    other.unit +
                    (difference > 0 ? " higher" : " lower")}
              </b>
              .
            </p>
            {[groups.high, groups.low].map((group, i) => (
              <div className="bucket" key={i}>
                <div className="row wrap">
                  <span>
                    {i ? "Below " : "At least "}
                    {fmt(groups.threshold)} {t.unit}{" "}
                    <small>
                      ({group.size} {period}s)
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
                      background: other.color,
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
              ? "Log both trackers for at least 7 complete " +
                period +
                "s to compare averages. Try a longer range."
              : "Your " +
                t.name +
                " totals are too similar to form two groups of at least three " +
                period +
                "s. Try a longer range."}
          </p>
        )}
        <p className="foot">
          Both logged in {pairs.length} of {count} complete {period}s through{" "}
          {label(until)}. {weekly && "Both totals are weekly. "}Missing logs are
          skipped.
        </p>
      </div>
    </div>
  );
}
