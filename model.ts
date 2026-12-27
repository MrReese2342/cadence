export const colors = [
  "#73edc4",
  "#b49aff",
  "#ff996f",
  "#71bcff",
  "#f4ce69",
  "#fa91be",
  "#69d9ed",
  "#b1e878",
  "#ff858d",
];
// Icon indexes are persisted in PostgreSQL and exported backups. Append only.
export const icons = [
  ["steps", "Steps"],
  ["books", "Reading"],
  ["running_shoe", "Running"],
  ["droplet", "Water"],
  ["cut_of_meat", "Protein"],
  ["television", "TV shows"],
  ["pill", "Supplements"],
  ["chart_increasing", "Activity"], // 7 was automatic
  ["flexed_biceps", "Strength"],
  ["bicycle", "Cycling"],
  ["soccer_ball", "Football"],
  ["hot_beverage", "Coffee"],
  ["toothbrush", "Dental care"],
  ["brain", "Learning"],
  ["musical_note", "Music"],
  ["stopwatch", "Timer"],
  ["camera", "Photography"],
  ["carrot", "Vegetables"],
  ["chart_increasing", "Activity"],
  ["laptop", "Coding"],
  ["video_game", "Gaming"],
  ["artist_palette", "Drawing"],
  ["lotus", "Meditation"],
  ["graduation_cap", "Study"],
  ["headphone", "Music practice"],
  ["crescent_moon", "Sleep"],
  ["money_bag", "Savings"],
  ["compass", "Time outside"],
  ["potted_plant", "Plant care"],
  ["telescope", "Deep work"],
  ["cooking", "Home cooking"],
  ["notebook", "Journaling"],
  ["broom", "Tidying up"],
  ["two_hearts", "Time with loved ones"],
] as const;
export const defaultIcon = 18;
const templateIcons = [
  0, 1, 2, 3, 4, 5, 6, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 8, 30, 31,
  32, 33,
];
export type Tracker = {
  id: string;
  name: string;
  unit: string;
  goal: number;
  weekly: boolean;
  bar: boolean;
  color: string;
  icon: number;
};
export type Entry = {
  id: string;
  tracker: string;
  date: string;
  value: number;
};
export type Data = { trackers: Tracker[]; entries: Entry[] };
export const templates: Tracker[] = [
  ["Steps", "steps", 10000, false, false],
  ["Reading", "pages", 30, false, true],
  ["Running", "runs", 3, true, false],
  ["Water", "L", 2.5, false, true],
  ["Protein", "g", 120, false, false],
  ["TV shows", "episodes", 5, true, true],
  ["Magnesium", "mg", 0, false, true],
  ["Coding", "minutes", 30, false, true],
  ["Gaming", "sessions", 0, true, true],
  ["Drawing", "minutes", 15, false, false],
  ["Meditation", "minutes", 5, false, false],
  ["Study", "minutes", 30, false, true],
  ["Music practice", "minutes", 20, false, false],
  ["Sleep", "hours", 0, false, true],
  ["Savings", "EUR", 0, true, true],
  ["Time outside", "minutes", 20, false, false],
  ["Plant care", "sessions", 2, true, true],
  ["Deep work", "minutes", 45, false, true],
  ["Exercise", "sessions", 3, true, false],
  ["Home cooking", "meals", 5, true, true],
  ["Journaling", "minutes", 5, false, false],
  ["Tidying up", "minutes", 10, false, true],
  ["Time with loved ones", "hours", 0, true, false],
].map(([name, unit, goal, weekly, bar], icon) => ({
  name: String(name),
  unit: String(unit),
  goal: Number(goal),
  weekly: !!weekly,
  bar: !!bar,
  id: String(icon),
  icon: templateIcons[icon] ?? defaultIcon,
  color: colors[icon % 6],
}));
// Template positions are persisted as IDs. Curate the first experience separately.
export const starterTrackers = [0, 1, 18, 3, 13, 19, 10, 15, 22].map(
  (id) => templates[id],
);
export const key = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const date = (s: string) => new Date(s + "T12:00:00");
export function shift(s: string, n: number) {
  const d = date(s);
  d.setDate(d.getDate() + n);
  return key(d);
}
export const monday = (s: string) => shift(s, -((date(s).getDay() + 6) % 7));
export function initial(demo: boolean): Data {
  const trackers = starterTrackers.slice(0, 6),
    entries: Entry[] = [];
  if (demo)
    trackers.forEach((t, i) => {
      const today = key(new Date());
      for (let j = 0; j < 210; j++) {
        const day = shift(today, -j);
        const r = ((Math.sin(j * 37 + i * 53) * 10000) % 1) / 2 + 0.5;
        const value =
          j === 0
            ? [7842, 24, 2, 1.8, 7.5, 3][i]
            : t.weekly
              ? day >= monday(today)
                ? 0
                : r < (i === 2 ? 0.44 : 0.68)
                  ? 1
                  : 0
              : t.name === "Sleep"
                ? Math.round((6 + r * 3) * 10) / 10
                : Math.round(t.goal * (0.18 + r * 1.05) * (i === 3 ? 10 : 1)) /
                  (i === 3 ? 10 : 1);
        if (value)
          entries.push({
            id: t.id + "-" + day,
            tracker: t.id,
            date: day,
            value,
          });
      }
    });
  return { trackers, entries };
}
export function totalsThrough(t: Tracker, entries: Entry[], end: string) {
  const totals = new Map<string, number>();
  for (const e of entries)
    if (e.tracker === t.id && e.date <= end) {
      const k = t.weekly ? monday(e.date) : e.date;
      totals.set(k, (totals.get(k) || 0) + e.value);
    }
  return totals;
}
export function series(
  t: Tracker,
  entries: Entry[],
  end: string,
  count: number,
) {
  const totals = totalsThrough(t, entries, end);
  return Array.from({ length: count }, (_, i) => {
    const day = shift(
      t.weekly ? monday(end) : end,
      (i - count + 1) * (t.weekly ? 7 : 1),
    );
    return { day, value: totals.get(day) || 0 };
  });
}
export function valid(d: Data) {
  return (
    Array.isArray(d?.trackers) &&
    Array.isArray(d.entries) &&
    d.trackers.every(
      (t) =>
        typeof t.id === "string" &&
        typeof t.name === "string" &&
        typeof t.unit === "string" &&
        colors.includes(t.color) &&
        Number.isInteger(t.icon) &&
        t.icon >= 0 &&
        t.icon < icons.length &&
        typeof t.weekly === "boolean" &&
        typeof t.bar === "boolean" &&
        Number.isFinite(t.goal) &&
        t.goal >= 0,
    ) &&
    new Set(d.trackers.map((t) => t.id)).size === d.trackers.length &&
    d.entries.every(
      (e) =>
        typeof e.id === "string" &&
        d.trackers.some((t) => t.id === e.tracker) &&
        Number.isFinite(e.value) &&
        e.value > 0 &&
        typeof e.date === "string" &&
        key(date(e.date)) === e.date,
    )
  );
}
