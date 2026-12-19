"use client";
import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/currency";
import type { ChartSpec } from "@/modules/ai/tools";

const COLORS = ["#0f766e", "#d97706", "#2563eb", "#dc2626", "#7c3aed", "#65a30d", "#0891b2", "#be185d"];

export function AiChart({ spec, baseCurrency }: { spec: ChartSpec; baseCurrency?: string }) {
  const locale = useLocale() === "en" ? "en" : "ro";
  const t = useTranslations("objectives");
  const currency = baseCurrency ?? "RON";

  const formatValue = (value: number | string) => {
    const n = Number(value);
    if (spec.unit === "currency") return formatMoney(n, currency, locale);
    if (spec.unit === "percent") return `${n.toFixed(1)}%`;
    return new Intl.NumberFormat(locale === "ro" ? "ro-RO" : "en-GB").format(n);
  };

  if (spec.labels.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">—</p>;
  }

  if (spec.type === "pie") {
    const first = spec.series[0];
    const pieData = spec.labels.map((label, i) => ({ name: label, value: first?.data[i] ?? 0 }));
    return (
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={pieData} dataKey="value" nameKey="name" outerRadius="75%" label>
              {pieData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(value) => formatValue(Number(value))} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const rows = spec.labels.map((label, i) => {
    const row: Record<string, string | number> = { label };
    for (const s of spec.series) row[s.name] = s.data[i] ?? 0;
    return row;
  });

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {spec.type === "line" ? (
          <LineChart data={rows} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatValue(Number(v))} />
            <Tooltip formatter={(value) => formatValue(Number(value))} />
            <Legend />
            {spec.series.map((s, i) => (
              <Line
                key={s.name}
                type="monotone"
                dataKey={s.name}
                stroke={COLORS[i % COLORS.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart data={rows} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatValue(Number(v))} />
            <Tooltip formatter={(value) => formatValue(Number(value))} />
            <Legend />
            {spec.series.map((s, i) => (
              <Bar key={s.name} dataKey={s.name} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
      <span className="sr-only">{t("reports.title")}</span>
    </div>
  );
}
