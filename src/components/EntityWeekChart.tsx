"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Point = { week: string; count: number; avgScore: number | null };

export function EntityWeekChart({ data }: { data: Point[] }) {
  if (data.length === 0) {
    return (
      <div className="border border-border p-6 font-mono text-xs text-muted-foreground">
        &gt; Not enough weekly data yet — run ingestion and POST /entities/assign.
      </div>
    );
  }
  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border" />
          <XAxis dataKey="week" tick={{ fontSize: 10, fontFamily: "monospace" }} stroke="currentColor" className="text-muted-foreground" />
          <YAxis
            tick={{ fontSize: 10, fontFamily: "monospace" }}
            stroke="currentColor"
            className="text-muted-foreground"
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{
              fontFamily: "monospace",
              fontSize: 11,
              backgroundColor: "var(--color-card)",
              border: "1px solid var(--color-border)",
            }}
          />
          <Line type="monotone" dataKey="count" name="Signals" stroke="var(--color-primary)" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
