"use client";

import { T, useLanguage } from "@/app/components/Language";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
} from "recharts";

type TrendData = {
  week: string;
  total: number;
  resolved: number;
};

export default function TrendChart({ data }: { data: TrendData[] }) {
  const t = useLanguage();
  return (
    <div className="weekly">
      {/* Title */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-900">
          <T text={"New cases and cleanups · 8 weeks"} />
        </h2>

        <p className="text-sm text-gray-500">
          <T
            text={
              "Monday weeks in Mumbai. New verified cases and currently solved cases by closure week. This week is partial."
            }
          />
        </p>
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />

          <XAxis
            dataKey="week"
            tickFormatter={(s: string) =>
              s.slice(5).split("-").reverse().join("/")
            }
            tick={{ fontSize: 12 }}
            stroke="#546581"
          />

          <YAxis
            width={32}
            tick={{ fontSize: 12 }}
            stroke="#546581"
            allowDecimals={false}
          />

          <Tooltip />

          <Legend />

          {/* New incidents */}
          <Line
            type="linear"
            dataKey="total"
            name={t("New incidents")}
            stroke="#1e3a8a"
            strokeWidth={3}
            dot={{ r: 4 }}
            activeDot={{ r: 7 }}
          />

          {/* Confirmed resolutions */}
          <Line
            type="linear"
            dataKey="resolved"
            name={t("Solved")}
            stroke="#10b981"
            strokeWidth={3}
            dot={{ r: 4 }}
            activeDot={{ r: 7 }}
          />
        </LineChart>
      </ResponsiveContainer>
      <details>
        <summary>
          <T text={"Weekly figures"} />
        </summary>
        <table>
          <thead>
            <tr>
              <th>
                <T text={"Week starting"} />
              </th>
              <th>
                <T text={"New"} />
              </th>
              <th>
                <T text={"Solved"} />
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((w) => (
              <tr key={w.week}>
                <td>{w.week}</td>
                <td>{w.total}</td>
                <td>{w.resolved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
