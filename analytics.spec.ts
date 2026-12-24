import { test, expect } from "@playwright/test";
import { templates, shift, type Entry } from "./model";
import { compare, streaks, summarize } from "./analytics";
const [steps, reading, runs] = templates;
const today = "2026-03-09";
function log(offset: number, value: number, tracker = "0"): Entry {
  return {
    id: crypto.randomUUID(),
    date: shift(today, offset),
    tracker,
    value,
  };
}
test("Split logs, grace period, missed goals and historical cutoff", () => {
  const entries = [
    log(-2, 10000),
    log(-1, 5000),
    log(-1, 5000),
    log(0, 20),
    log(1, 10000),
  ];
  expect(streaks(steps, entries, today, today)).toEqual({
    current: 2,
    best: 2,
    held: true,
  });
  expect(streaks(steps, entries, today, shift(today, 1)).current).toBe(0);
  expect(streaks({ ...steps, goal: 0 }, entries, today, today).current).toBe(3);
  expect(streaks(steps, [], today, today).current).toBe(0);
});
test("Monday starts a fresh week", () => {
  const entries = [
    log(-8, 3, "2"),
    log(-7, 1, "2"),
    log(-1, 2, "2"),
    log(0, 1, "2"),
  ];
  expect(streaks(runs, entries, today, today).current).toBe(2);
  expect(summarize(runs, entries, today, 2).total).toBe(4);
});
test("Averages exclude gaps and compare adjacent windows", () => {
  const entries = [-7, -6, -5, -3, -2, -1].map((n) => log(n, n <= -5 ? 2 : 3));
  expect(summarize(steps, entries, today, 4).change).toBe(50);
  expect(summarize(steps, [], today, 4).change).toBeNull();
});
test("Group averages use matched complete periods", () => {
  const entries = Array.from({ length: 7 }, (_, i) => [
    log(-i - 1, i + 1),
    log(-i - 1, 8 - i, "1"),
  ]).flat();
  entries.push(log(0, 99), log(0, 99, "1"), log(-8, 10));
  expect(compare(steps, reading, entries, today, 14, today).groups).toEqual({
    threshold: 4,
    low: { size: 3, average: 7 },
    high: { size: 4, average: 3.5 },
  });
  expect(
    compare(steps, reading, entries.slice(2), today, 14, today).groups,
  ).toBeNull();
  expect(
    compare(
      steps,
      reading,
      entries.map((e) => ({ ...e, value: 2 })),
      today,
      14,
      today,
    ).groups,
  ).toBeNull();
});
test("Mixed schedules align by full weeks", () => {
  const entries = Array.from({ length: 7 }, (_, i) => [
    log(-7 * i - 1, i + 1),
    log(-7 * i - 7, i + 1),
    log(-7 * i - 2, i + 1, "2"),
  ]).flat();
  const result = compare(steps, runs, entries, today, 7, today);
  expect(result.groups?.high.average).toBe(5.5);
  expect(result.pairs.at(-1)).toMatchObject({ x: 2, y: 1 });
});
