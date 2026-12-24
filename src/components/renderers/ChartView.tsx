import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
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
} from 'recharts';

import { parseAndRepairJson } from '../../engine/repair';

interface SeriesItem {
  key: string;
  name?: string;
}

interface ChartSpec {
  kind: 'bar' | 'line' | 'area' | 'pie';
  xKey: string;
  unit?: string;
  series: SeriesItem[];
  data: Record<string, string | number>[];
}

const COLORS = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f472b6', '#fb923c'];

function parseChartSpec(raw: string): { spec: ChartSpec; repaired: boolean } | null {
  const repairedResult = parseAndRepairJson(raw);
  if (!repairedResult) return null;
  const parsed = repairedResult.value as Record<string, unknown>;
  if (!parsed || !Array.isArray(parsed.data) || parsed.data.length === 0) return null;
  const firstRow = parsed.data[0] as Record<string, unknown>;
  const kindRaw = typeof parsed.kind === 'string' ? parsed.kind : 'bar';
  const kind = (['bar', 'line', 'area', 'pie'].includes(kindRaw) ? kindRaw : 'bar') as ChartSpec['kind'];
  const xKey = typeof parsed.xKey === 'string' ? parsed.xKey : Object.keys(firstRow)[0];
  let series: SeriesItem[] = [];
  if (Array.isArray(parsed.series) && parsed.series.length > 0) {
    series = parsed.series.map((s: string | SeriesItem) =>
      typeof s === 'string' ? { key: s, name: s } : { key: s.key, name: s.name || s.key },
    );
  } else {
    const numericKey = Object.keys(firstRow).find((k) => k !== xKey);
    if (numericKey) series = [{ key: numericKey, name: numericKey }];
  }
  return {
    spec: {
      kind,
      xKey,
      unit: typeof parsed.unit === 'string' ? parsed.unit : '',
      series,
      data: parsed.data as Record<string, string | number>[],
    },
    repaired: repairedResult.repaired,
  };
}

interface ChartViewProps {
  content: string;
  streaming: boolean;
}

export function ChartView({ content, streaming }: ChartViewProps) {
  const [showJson, setShowJson] = useState(false);
  const parsed = useMemo(() => parseChartSpec(content), [content]);
  const spec = parsed?.spec ?? null;
  const wasRepaired = parsed?.repaired ?? false;

  if (!spec) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          {streaming ? (
            <>
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
              Streaming chart data…
            </>
          ) : (
            <span className="text-amber-300">Waiting for valid chart JSON…</span>
          )}
        </div>
        <pre className="text-[11px] leading-relaxed bg-slate-950/80 border border-slate-800 rounded-lg p-3 overflow-x-auto text-slate-400 max-h-48">
          {content}
        </pre>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span className="uppercase tracking-wider flex items-center gap-2">
          <span>
            {spec.kind} chart {spec.unit ? `(${spec.unit})` : ''}
          </span>
          {wasRepaired && !streaming && (
            <span className="normal-case tracking-normal px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
              auto-repaired
            </span>
          )}
        </span>
        <button
          onClick={() => setShowJson((v) => !v)}
          className="px-2 py-0.5 rounded border border-slate-700 hover:bg-slate-800 text-slate-300 transition"
        >
          {showJson ? 'Show Chart' : 'View JSON'}
        </button>
      </div>

      {showJson ? (
        <pre className="text-[11px] leading-relaxed bg-slate-950/80 border border-slate-800 rounded-lg p-3 overflow-x-auto text-slate-300 max-h-64">
          {JSON.stringify(spec, null, 2)}
        </pre>
      ) : (
        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            {spec.kind === 'bar' ? (
              <BarChart data={spec.data} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey={spec.xKey} stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {spec.series.map((s, i) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.name}
                    fill={COLORS[i % COLORS.length]}
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            ) : spec.kind === 'line' ? (
              <LineChart data={spec.data} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey={spec.xKey} stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {spec.series.map((s, i) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.name}
                    stroke={COLORS[i % COLORS.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            ) : spec.kind === 'area' ? (
              <AreaChart data={spec.data} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey={spec.xKey} stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {spec.series.map((s, i) => (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.name}
                    stroke={COLORS[i % COLORS.length]}
                    fill={COLORS[i % COLORS.length]}
                    fillOpacity={0.22}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            ) : (
              <PieChart>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Pie
                  data={spec.data}
                  dataKey={spec.series[0]?.key}
                  nameKey={spec.xKey}
                  cx="50%"
                  cy="50%"
                  outerRadius={82}
                  innerRadius={40}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {spec.data.map((_entry, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
