import { fmt, tr } from "./i18n";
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
import { series, type Entry, type Tracker } from "./model";

export default function Graph({
  short,
  t,
  entries,
  end,
  count,
  large = false,
}: {
  short: (day: string) => string;
  t: Tracker;
  entries: Entry[];
  end: string;
  count: number;
  large?: boolean;
}) {
  const points = series(t, entries, end, count),
    id = (large ? "big" : "small") + t.id;
  if (!large && !points.some((p) => p.value)) {
    return (
      <div className="empty-trend">
        <span>
          {tr(
            t.weekly
              ? "No entries in the last 14 weeks"
              : "No entries in the last 14 days",
          )}
        </span>
        <div aria-hidden="true">
          {points.map((p) => (
            <span key={p.day} />
          ))}
        </div>
      </div>
    );
  }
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
              <stop stopColor="var(--accent)" stopOpacity=".36" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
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
            tickFormatter={fmt}
            axisLine={false}
            tickLine={false}
            domain={[0, large ? "auto" : (n: number) => Math.max(1, n)]}
          />
          {large && <CartesianGrid vertical={false} stroke="var(--edge)" />}
          {large && t.goal > 0 && (
            <ReferenceLine
              y={t.goal}
              stroke="var(--accent)"
              strokeDasharray="5 6"
              ifOverflow="extendDomain"
            />
          )}
          {large && (
            <Tooltip
              cursor={{ fill: "var(--edge)" }}
              contentStyle={{
                background: "var(--tooltip, #202127)",
                border: 0,
                borderRadius: 12,
              }}
              labelFormatter={(v) =>
                t.weekly
                  ? tr("Week of {{date}}", { date: short(String(v)) })
                  : short(String(v))
              }
              formatter={(v) => [fmt(Number(v)), t.unit]}
            />
          )}
          {t.bar ? (
            <Bar
              dataKey="value"
              fill="var(--accent)"
              radius={[4, 4, 2, 2]}
              maxBarSize={large ? 42 : 14}
              isAnimationActive={false}
            />
          ) : (
            <Area
              dataKey="value"
              type="monotone"
              strokeWidth={2.6}
              stroke="var(--accent)"
              fill={"url(#" + id + ")"}
              isAnimationActive={false}
              dot={(p) => (
                <circle
                  key={p.index}
                  cx={p.cx}
                  cy={p.cy}
                  r={p.index === count - 1 ? 4 : 0}
                  fill="var(--accent)"
                />
              )}
            />
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}
