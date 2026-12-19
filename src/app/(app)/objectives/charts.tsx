"use client";
import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/currency";

export interface ObjectiveChartRow {
  name: string;
  amountPct: number;
  supportersPct: number;
}

export function ObjectivesChart({ data, year }: { data: ObjectiveChartRow[]; year: number }) {
  const t = useTranslations("objectives");
  if (data.length === 0) return null;
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(value) => `${Number(value).toFixed(1)}%`} />
          <Legend />
          <Bar
            dataKey="amountPct"
            name={t("chart.amountPct")}
            fill="var(--primary)"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="supportersPct"
            name={t("chart.supportersPct")}
            fill="#d97706"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
      <span className="sr-only">{t("chart.progressTitle", { year })}</span>
    </div>
  );
}

export interface MonthlyChartRow {
  month: number;
  total: number;
}

export function MonthlyDonationsChart({
  data,
  currency,
}: {
  data: MonthlyChartRow[];
  currency: string;
}) {
  const t = useTranslations("objectives");
  const locale = useLocale() === "en" ? "en" : "ro";
  const chartData = data.map((d) => ({
    ...d,
    label: t(`reports.months.m${d.month}` as "reports.months.m1"),
  }));
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={50} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => String(Math.round(Number(v)))} />
          <Tooltip formatter={(value) => formatMoney(Number(value), currency, locale)} />
          <Line
            type="monotone"
            dataKey="total"
            name={t("chart.amount")}
            stroke="var(--primary)"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
