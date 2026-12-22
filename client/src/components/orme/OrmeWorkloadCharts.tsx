import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Cpu, CalendarClock, PieChart as PieIcon, TrendingUp } from "lucide-react";

export interface WorkcenterChartDatum {
  wcKey: string;
  label: string;
  makineNo: string;
  isUnassigned?: boolean;
  overdue: number;
  soon: number;
  normal: number;
  total: number;
  orderCount: number;
  estHours: number;
}

export interface UrgencyChartDatum {
  bucketKey: string;
  label: string;
  value: number;
  orderCount: number;
  color: string;
}

export interface SplitChartDatum {
  name: string;
  value: number;
  orderCount: number;
  color: string;
}

export interface TopSetDatum {
  id: string;
  label: string;
  shortLabel: string;
  wcKey: string;
  setKey: string;
  setAciklama: string;
  makineNo: string;
  value: number;
  orderCount: number;
  estHours: number;
}

interface OrmeWorkloadChartsProps {
  metricUnit: string;
  metricLabel: string;
  workcenterData: WorkcenterChartDatum[];
  urgencyData: UrgencyChartDatum[];
  splitData: SplitChartDatum[];
  totalValue: number;
  selectedWcKey: string | null;
  activeUrgencyFilter: string;
  onSelectWorkcenter: (wcKey: string) => void;
  onSelectUrgency: (bucketKey: string) => void;
}

const numFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

function compactTick(val: number): string {
  if (val >= 1000) return `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
  return String(Math.round(val));
}

export function OrmeWorkloadCharts({
  metricUnit,
  metricLabel,
  workcenterData,
  urgencyData,
  splitData,
  totalValue,
  selectedWcKey,
  activeUrgencyFilter,
  onSelectWorkcenter,
  onSelectUrgency,
}: OrmeWorkloadChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 1. EN YOĞUN 10 İŞYERİ & TERMİN RİSKİ (GECİKMİŞ / ACİL / NORMAL) */}
      <section className="lg:col-span-5 rounded-2xl bg-card border border-border shadow-xs p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <h3 className="text-xs font-black uppercase tracking-tight flex items-center gap-1.5">
              <Cpu size={15} className="text-blue-500" />
              En Yoğun 10 İşyeri &amp; Termin Riski
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {metricLabel} bazında darboğaz işyerleri (detay için tıklayın)
            </p>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold text-muted-foreground shrink-0">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-rose-500" />
              Gecikmiş
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-amber-500" />
              0-7 Gün
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-blue-500" />
              Normal
            </span>
          </div>
        </div>

        <div className="h-[260px] w-full [&_svg]:outline-none [&_*]:outline-none">
          {workcenterData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
              Veri yok
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={workcenterData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="currentColor"
                  strokeOpacity={0.08}
                />
                <XAxis
                  type="number"
                  tickFormatter={compactTick}
                  tick={{ fontSize: 10, fill: "currentColor", opacity: 0.65 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={72}
                  interval={0}
                  tick={{ fontSize: 11, fontWeight: 700, fill: "currentColor" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as WorkcenterChartDatum;
                    return (
                      <div className="p-2.5 rounded-xl bg-card border border-border shadow-xl text-xs space-y-1">
                        <div className="font-black text-foreground flex items-center justify-between gap-4">
                          <span className="font-mono">{d.label}</span>
                          <span className="font-mono text-blue-600 dark:text-blue-400">
                            {numFmt.format(d.total)} {metricUnit}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {d.orderCount} sipariş
                          {d.makineNo ? ` · Makine: ${d.makineNo}` : ""}
                          {d.estHours > 0 ? ` · ~${numFmt.format(d.estHours)} saat` : ""}
                        </div>
                        <div className="pt-1 border-t border-border/60 grid grid-cols-3 gap-2 text-[10px]">
                          <span className="text-rose-500 font-bold">
                            Gecikmiş: {numFmt.format(d.overdue)}
                          </span>
                          <span className="text-amber-500 font-bold">
                            0-7 Gün: {numFmt.format(d.soon)}
                          </span>
                          <span className="text-blue-500 font-bold">
                            Normal: {numFmt.format(d.normal)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="overdue"
                  stackId="a"
                  fill="#f43f5e"
                  barSize={15}
                  className="cursor-pointer"
                  onClick={(d: any) => d?.wcKey && onSelectWorkcenter(d.wcKey)}
                />
                <Bar
                  dataKey="soon"
                  stackId="a"
                  fill="#f59e0b"
                  barSize={15}
                  className="cursor-pointer"
                  onClick={(d: any) => d?.wcKey && onSelectWorkcenter(d.wcKey)}
                />
                <Bar
                  dataKey="normal"
                  stackId="a"
                  fill="#3b82f6"
                  radius={[0, 4, 4, 0]}
                  barSize={15}
                  className="cursor-pointer"
                  onClick={(d: any) => d?.wcKey && onSelectWorkcenter(d.wcKey)}
                >
                  {workcenterData.map((entry) => {
                    const isSel = selectedWcKey === entry.wcKey;
                    return (
                      <Cell
                        key={entry.wcKey}
                        fill={
                          isSel
                            ? "#10b981"
                            : entry.isUnassigned
                              ? "#94a3b8"
                              : "#3b82f6"
                        }
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* 2. TERMİN ACİLİYET TAKVİMİ */}
      <section className="lg:col-span-4 rounded-2xl bg-card border border-border shadow-xs p-4 flex flex-col">
        <div className="mb-2">
          <h3 className="text-xs font-black uppercase tracking-tight flex items-center gap-1.5">
            <CalendarClock size={15} className="text-rose-500" />
            Termin Takvimi &amp; Aciliyet Dağılımı
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Planlanan bitiş tarihine göre yük yoğunluğu (tıklayıp süzün)
          </p>
        </div>

        <div className="h-[260px] w-full [&_svg]:outline-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={urgencyData}
              margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="currentColor"
                strokeOpacity={0.08}
              />
              <XAxis
                dataKey="label"
                interval={0}
                tick={{ fontSize: 10, fontWeight: 700, fill: "currentColor" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={compactTick}
                tick={{ fontSize: 10, fill: "currentColor", opacity: 0.65 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as UrgencyChartDatum;
                  return (
                    <div className="p-2.5 rounded-xl bg-card border border-border shadow-xl text-xs space-y-0.5">
                      <div className="font-black text-foreground">{d.label}</div>
                      <div className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        {numFmt.format(d.value)} {metricUnit}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.orderCount} aktif sipariş
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="value"
                radius={[6, 6, 0, 0]}
                barSize={32}
                className="cursor-pointer"
                onClick={(d: any) => d?.bucketKey && onSelectUrgency(d.bucketKey)}
              >
                {urgencyData.map((entry) => (
                  <Cell
                    key={entry.bucketKey}
                    fill={entry.color}
                    fillOpacity={
                      !activeUrgencyFilter || activeUrgencyFilter === entry.bucketKey
                        ? 0.92
                        : 0.3
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 3. BÖLÜM & ATANMA DONUT GRAFİĞİ */}
      <section className="lg:col-span-3 rounded-2xl bg-card border border-border shadow-xs p-4 flex flex-col">
        <div className="mb-1">
          <h3 className="text-xs font-black uppercase tracking-tight flex items-center gap-1.5">
            <PieIcon size={15} className="text-emerald-500" />
            Bölüm &amp; Eşleşme Payı
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Örme / İçi Boş / Atanmamış oranı
          </p>
        </div>

        <div className="h-[155px] w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={splitData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={44}
                outerRadius={68}
                paddingAngle={3}
                stroke="none"
              >
                {splitData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as SplitChartDatum;
                  const pct = totalValue > 0 ? (d.value / totalValue) * 100 : 0;
                  return (
                    <div className="p-2.5 rounded-xl bg-card border border-border shadow-xl text-xs space-y-0.5">
                      <div className="font-black text-foreground">{d.name}</div>
                      <div className="font-mono font-bold">
                        {numFmt.format(d.value)} {metricUnit} (%{numFmt.format(pct)})
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.orderCount} sipariş
                      </div>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase">
              Toplam
            </span>
            <span className="text-xs font-black font-mono tabular-nums">
              {compactTick(totalValue)} {metricUnit}
            </span>
          </div>
        </div>

        <div className="mt-1 space-y-1.5">
          {splitData.map((item) => {
            const pct = totalValue > 0 ? (item.value / totalValue) * 100 : 0;
            return (
              <div
                key={item.name}
                className="flex items-center justify-between text-[11px] gap-2"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-semibold truncate">{item.name}</span>
                </span>
                <span className="font-mono font-bold shrink-0 tabular-nums">
                  %{numFmt.format(pct)}
                  <span className="text-muted-foreground font-normal ml-1">
                    ({item.orderCount})
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

interface TopSetsBarChartProps {
  data: TopSetDatum[];
  metricUnit: string;
  metricLabel: string;
  selectedWcKey?: string | null;
  selectedSetKey?: string;
  onSelectSet: (wcKey: string, setKey: string) => void;
}

export function TopSetsBarChart({
  data,
  metricUnit,
  metricLabel,
  selectedWcKey,
  selectedSetKey,
  onSelectSet,
}: TopSetsBarChartProps) {
  const isSelectedEntry = (entry: TopSetDatum) =>
    Boolean(
      selectedWcKey &&
        entry.wcKey === selectedWcKey &&
        (selectedSetKey === entry.setKey || selectedSetKey === "ALL")
    );

  const selectedEntry = data.find(isSelectedEntry) || null;

  return (
    <section className="rounded-2xl bg-card border border-border shadow-xs p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
            <TrendingUp size={16} className="text-amber-500" />
            En Yüksek İş Yüklü 10 Set ({metricLabel})
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Darboğaz oluşturan işyeri + set kombinasyonları — detaya gitmek için çubuğa tıklayın
          </p>
        </div>

        {selectedEntry && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Seçili: <span className="font-mono">{selectedEntry.wcKey} · S{selectedEntry.setKey}</span>
            {selectedEntry.setAciklama ? ` (${selectedEntry.setAciklama})` : ""}
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          Atanmış set verisi bulunamadı.
        </div>
      ) : (
        <div className="h-[290px] w-full [&_svg]:outline-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="currentColor"
                strokeOpacity={0.08}
              />
              <XAxis
                type="number"
                tickFormatter={compactTick}
                tick={{ fontSize: 10, fill: "currentColor", opacity: 0.65 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortLabel"
                width={195}
                interval={0}
                tick={{ fontSize: 11, fontWeight: 700, fill: "currentColor" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as TopSetDatum;
                  return (
                    <div className="p-3 rounded-xl bg-card border border-border shadow-xl text-xs space-y-1">
                      <div className="font-black text-foreground">
                        {d.wcKey} · Set {d.setKey}
                        {d.setAciklama ? ` (${d.setAciklama})` : ""}
                      </div>
                      <div className="font-mono font-black text-blue-600 dark:text-blue-400">
                        {numFmt.format(d.value)} {metricUnit}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.orderCount} sipariş
                        {d.makineNo ? ` · Makine: ${d.makineNo}` : ""}
                        {d.estHours > 0 ? ` · ~${numFmt.format(d.estHours)} saat` : ""}
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="value"
                radius={[0, 6, 6, 0]}
                barSize={18}
                className="cursor-pointer"
                onClick={(d: any) => d?.wcKey && onSelectSet(d.wcKey, d.setKey)}
              >
                {data.map((entry, idx) => {
                  const isSel = isSelectedEntry(entry);
                  const baseFill = idx < 3 ? "#f59e0b" : "#2563eb";
                  return (
                    <Cell
                      key={entry.id}
                      fill={isSel ? "#10b981" : baseFill}
                      fillOpacity={
                        isSel
                          ? 1
                          : selectedEntry
                            ? 0.4
                            : idx < 3
                              ? 0.92
                              : 0.8
                      }
                      stroke={isSel ? "#047857" : "none"}
                      strokeWidth={isSel ? 1.5 : 0}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
