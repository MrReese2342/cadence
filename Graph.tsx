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
import { fmt, series, type Entry, type Tracker } from "./model";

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
