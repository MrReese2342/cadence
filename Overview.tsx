import { Check } from "lucide-react";
import { tr, fmt, displayTracker } from "./i18n";
import { defaultIcon, icons, templates, type Tracker } from "./model";

export function iconSource(art: string) {
  return art === "steps" ? "/emoji/steps.svg" : "/emoji/" + art + ".png";
}

// Resolve the old automatic slot before editing, even for translated presets.
export function trackerIcon(t: Tracker) {
  if (t.icon !== 7) return t.icon;
  const preset =
    templates.find((p) => p.id === t.id) ??
    templates.find(
      (p) => p.name === t.name || displayTracker(p).name === t.name,
    );
  return preset && Number(preset.id) >= 7 ? preset.icon : defaultIcon;
}

export function trackerArt(t: Tracker) {
  return icons[trackerIcon(t)]?.[0] ?? icons[defaultIcon][0];
}

export function Liquid({
  value,
  tracker: t,
}: {
  value: number;
  tracker: Pick<Tracker, "name" | "unit" | "goal" | "weekly">;
}) {
  const ratio = Math.min(1, value / t.goal);
  return (
    <span
      className="liquid"
      role="progressbar"
      aria-label={t.name + " — " + tr(t.weekly ? "Weekly goal" : "Daily goal")}
      aria-valuenow={Math.floor(100 * ratio)}
      aria-valuetext={fmt(value) + " / " + fmt(t.goal) + " " + t.unit}
    >
      <span className="fill-level" style={{ width: ratio * 100 + "%" }}>
        <svg viewBox="0 0 160 14" preserveAspectRatio="none" aria-hidden="true">
          <path
            className="ripple"
            d="M0 4 Q10 0 20 4 T40 4 T60 4 T80 4 T100 4 T120 4 T140 4 T160 4 V14 H0 Z"
          />
          <path
            className="ripple front"
            d="M0 5 Q10 10 20 5 T40 5 T60 5 T80 5 T100 5 T120 5 T140 5 T160 5 V14 H0 Z"
          />
        </svg>
      </span>
    </span>
  );
}

export function GoalHeading({
  cards,
  weekly,
}: {
  cards: { tracker: Tracker; value: number }[];
  weekly: boolean;
}) {
  const goals = cards.filter(({ tracker: t }) => t.goal > 0);
  const done = goals.filter(({ tracker: t, value }) => value >= t.goal).length;
  return (
    <div className="goal-heading">
      <h2 id={weekly ? "weekly" : "daily"}>
        {tr(weekly ? "Weekly goals" : "Daily goals")}
      </h2>
      {goals.length > 0 && (
        <span>
          {done === goals.length ? (
            <>
              <Check size={16} />
              {tr("All goals reached!")}
            </>
          ) : (
            tr("{{done}} of {{total}} reached", { done, total: goals.length })
          )}
        </span>
      )}
    </div>
  );
}
