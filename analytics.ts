import {
  monday,
  shift,
  series,
  totalsThrough,
  type Tracker,
  type Entry,
} from "./model";

export function streaks(
  t: Tracker,
  entries: Entry[],
  end: string,
  today: string,
) {
  const step = t.weekly ? 7 : 1;
  const period = t.weekly ? monday(end) : end;
  const open = period === (t.weekly ? monday(today) : today);
  let best = 0,
    run = 0,
    last = "";
  const totals = totalsThrough(t, entries, end);
  for (const day of [...totals.keys()].sort()) {
    if (totals.get(day)! < t.goal) continue;
    run = last === shift(day, -step) ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  const held = open && last === shift(period, -step);
  return { best, current: last === period || held ? run : 0, held };
}

export function summarize(
  t: Tracker,
  entries: Entry[],
  end: string,
  count: number,
) {
  const points = series(t, entries, end, count * 2);
  function stats(slice: typeof points) {
    const logged = slice.filter((p) => p.value > 0);
    const total = logged.reduce((sum, p) => sum + p.value, 0);
    return {
      total,
      logged: logged.length,
      mean: logged.length ? total / logged.length : 0,
      hits: logged.filter((p) => p.value >= t.goal).length,
    };
  }
  const current = stats(points.slice(count)),
    previous = stats(points.slice(0, count));
  return {
    ...current,
    previous,
    change:
      previous.logged >= 3 && current.logged >= 3
        ? 100 * (current.mean / previous.mean - 1)
        : null,
  };
}

// Both axes use the same calendar buckets, even for mixed schedules.
export function compare(
  a: Tracker,
  b: Tracker,
  entries: Entry[],
  end: string,
  count: number,
  today: string,
) {
  const weekly = a.weekly || b.weekly;
  const cutoff = weekly ? shift(monday(today), -1) : shift(today, -1);
  const through = end < cutoff ? end : cutoff;
  const until = weekly ? shift(monday(shift(through, 1)), -1) : through;
  const xs = series({ ...a, weekly }, entries, until, count);
  const ys = series({ ...b, weekly }, entries, until, count);
  const pairs = xs
    .map(({ day, value }, i) => ({ day, x: value, y: ys[i].value }))
    .filter((p) => p.x > 0 && p.y > 0);
  const n = pairs.length;
  // Keep ties together and balance the groups.
  const sorted = [...pairs].sort((a, b) => a.x - b.x);
  let split = 0;
  for (let i = 3; i <= n - 3; i++) {
    if (
      sorted[i].x !== sorted[i - 1].x &&
      Math.abs(n - 2 * i) < Math.abs(n - 2 * split)
    )
      split = i;
  }
  function group(rows: typeof pairs) {
    return {
      size: rows.length,
      average: rows.reduce((s, p) => s + p.y, 0) / rows.length,
    };
  }
  const groups =
    n >= 7 && split
      ? {
          threshold: sorted[split].x,
          low: group(sorted.slice(0, split)),
          high: group(sorted.slice(split)),
        }
      : null;
  return { weekly, pairs, until, groups };
}
