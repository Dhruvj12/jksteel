"use client";

// Charts use the theme palette from bars.tsx: navy, light blue, black, grey.
// Single-series bars use one hue; text always uses text inks, never the series colour.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { SERIES } from "./bars";
export { SERIES };

const fmt = (kg: number) => (Math.abs(kg) >= 10000 ? `${(kg / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} MT` : `${kg.toLocaleString("en-IN", { maximumFractionDigits: 0 })} kg`);

/** Monthly inward vs outward — two series, legend + hover tooltip, single y-axis. */
export function FlowChart({ data }: { data: { month: string; inward: number; outward: number }[] }) {
  const empty = data.every((d) => d.inward === 0 && d.outward === 0);
  return (
    <div>
      <div className="mb-2 flex gap-4 text-[12.5px] text-ink-2">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: SERIES[0] }} />Inward</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: SERIES[1] }} />Outward</span>
      </div>
      {empty ? (
        <p className="py-10 text-center text-sm text-muted">No inward or outward movement recorded yet.</p>
      ) : (
        <div className="h-[210px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#eeeeee" />
              <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: "#e0e0e0" }} tick={{ fontSize: 12, fill: "#111111" }} />
              <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 11.5, fill: "#111111" }} tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)} MT` : `${v}`)} />
              <Tooltip
                cursor={{ fill: "rgba(179,212,252,0.35)" }}
                contentStyle={{ borderRadius: 12, border: "2px solid #053874", fontSize: 12.5, fontWeight: 600, boxShadow: "0 3px 0 0 rgba(5,56,116,.55)" }}
                formatter={(v: number, name: string) => [fmt(v), name === "inward" ? "Inward" : "Outward"]}
              />
              <Bar dataKey="inward" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="outward" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
