"use client";
import { useState } from "react";
import { BarChart3, RefreshCw } from "lucide-react";
import { ExportMenu } from "@/components/data/export-menu";
import { ErrorState, LoadingState } from "@/components/data/state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Stagger } from "@/components/motion/stagger";
import { StatCard } from "./stat-card";
import { TransactionsChart } from "./transactions-chart";
import { VolumeChart } from "./volume-chart";
import { ActivityFeedPanel } from "./activity-feed-panel";
import { TransactionsTablePanel } from "./transactions-table-panel";
import { useKpis } from "@/lib/api/kpis";
import {
  kpiExport,
  kpiSections,
  type KpiMetric,
  type KpiPreset,
  type KpiRange,
} from "@/lib/kpi-report";
import { formatMoney } from "@/lib/format";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
function value(m: KpiMetric) {
  if (m.availability === "unavailable" || m.value === null)
    return "Unavailable";
  if (m.unit === "NGN") return formatMoney(String(m.value));
  if (m.unit === "percent") return `${Number(m.value).toFixed(1)}%`;
  return Number(m.value).toLocaleString();
}
export function KpiDashboard({ analytics = false }: { analytics?: boolean }) {
  const [range, setRange] = useState<KpiRange>({ preset: "30d" });
  const [custom, setCustom] = useState({ from: today(), to: today() });
  const { data, error, loading, refresh } = useKpis(range);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={analytics ? "Analytics" : "Dashboard"}
        description="Customer growth, paid subscriptions and completed purchases."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={range.preset}
            onValueChange={(preset) =>
              setRange({
                preset: preset as KpiPreset,
                ...(preset === "custom" ? custom : {}),
              })
            }
          >
            <SelectTrigger className="w-44" aria-label="Reporting period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                ["today", "Today"],
                ["7d", "Last 7 Days"],
                ["30d", "Last 30 Days"],
                ["month", "This Month"],
                ["custom", "Custom Date Range"],
              ].map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            aria-label="Refresh report"
          >
            <RefreshCw className="size-4" />
          </Button>
          {data && <ExportMenu disabled={!!error} report={kpiExport(data)} />}
        </div>
      </PageHeader>
      {range.preset === "custom" && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setRange({ preset: "custom", ...custom });
          }}
        >
          <label className="space-y-1 text-sm">
            From
            <Input
              aria-label="Start date"
              type="date"
              required
              max={custom.to}
              value={custom.from}
              onChange={(e) => setCustom({ ...custom, from: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            Through
            <Input
              aria-label="End date"
              type="date"
              required
              min={custom.from}
              max={today()}
              value={custom.to}
              onChange={(e) => setCustom({ ...custom, to: e.target.value })}
            />
          </label>
          <Button type="submit" variant="outline">
            Apply dates
          </Button>
        </form>
      )}
      {error && (
        <ErrorState
          message={
            data ? `Refresh failed. The report below is stale: ${error}` : error
          }
          onRetry={refresh}
        />
      )}
      {loading && !data ? (
        <LoadingState label="Loading KPI report…" />
      ) : (
        data && (
          <>
            <div
              className="space-y-1 text-xs text-muted-foreground"
              role="status"
            >
              <p>
                {new Date(data.range.from).toLocaleString("en-NG", {
                  timeZone: "Africa/Lagos",
                })}{" "}
                —{" "}
                {new Date(data.range.to).toLocaleString("en-NG", {
                  timeZone: "Africa/Lagos",
                })}{" "}
                · Africa/Lagos
              </p>
              <p>
                Updated{" "}
                {new Date(data.generatedAt).toLocaleTimeString("en-NG", {
                  timeZone: "Africa/Lagos",
                })}{" "}
                · Refreshes every minute · User and subscriber totals are
                snapshots at range end.
              </p>
              {!data.coverage.historyComplete && (
                <p>
                  Reliable activity and transaction history starts{" "}
                  {new Date(data.coverage.trackedSince).toLocaleString(
                    "en-NG",
                    { timeZone: "Africa/Lagos" },
                  )}
                  . Select a later custom range to view complete reporting.
                </p>
              )}
            </div>
            {kpiSections(data).map((section) => (
              <section
                key={section.title}
                aria-label={section.title}
                className="space-y-3"
              >
                <h2 className="text-lg font-semibold">{section.title}</h2>
                <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {section.keys.map((key) => {
                    const m = data.metrics[key];
                    return (
                      <StatCard
                        key={key}
                        title={m.label}
                        value={value(m)}
                        icon={<BarChart3 className="size-4" />}
                        sublabel={
                          m.reason ??
                          (["totalUsers", "premiumSubscribers", "mrr"].includes(
                            key,
                          )
                            ? "As of selected range end"
                            : "Selected reporting period")
                        }
                      />
                    );
                  })}
                </Stagger>
              </section>
            ))}
            {data.series.length > 0 && (
              <div className="grid gap-4 lg:grid-cols-2">
                <TransactionsChart
                  data={data.series}
                  title="Successful purchases"
                  description="Completed customer purchases by Lagos calendar day"
                />
                <VolumeChart
                  data={data.series}
                  title="Purchase value"
                  description="Successful purchase value after verified refunds, in NGN"
                />
              </div>
            )}
          </>
        )
      )}
      {!analytics && (
        <>
          <ActivityFeedPanel />
          <TransactionsTablePanel pageSize={8} showViewAll />
        </>
      )}
    </div>
  );
}
