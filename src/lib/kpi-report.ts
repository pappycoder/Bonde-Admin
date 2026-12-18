export type KpiPreset = "today" | "7d" | "30d" | "month" | "custom";
export interface KpiRange {
  preset: KpiPreset;
  from?: string;
  to?: string;
}
export interface KpiMetric {
  label: string;
  value: string | number | null;
  unit: "count" | "NGN" | "percent";
  availability: "available" | "unavailable";
  reason: string | null;
}
export interface KpiReport {
  range: {
    preset: string;
    from: string;
    to: string;
    timezone: string;
    snapshotAt: string;
  };
  generatedAt: string;
  coverage: {
    trackedSince: string;
    historyComplete: boolean;
    aiCostsComplete: boolean;
    operatingCostsComplete: boolean;
  };
  visibility: { showAiUsage: boolean; showFinancialEfficiency: boolean };
  metrics: Record<string, KpiMetric>;
  series: { label: string; transactions: number; volume: string }[];
}
export function kpiSections(report: KpiReport) {
  return [
    {
      title: "Overview",
      keys: ["totalUsers", "activeUsers", "premiumSubscribers", "mrr"],
    },
    { title: "Subscriptions", keys: ["newUsers", "conversion", "churn"] },
    {
      title: "Transactions",
      keys: [
        "successfulTransactions",
        "failedTransactions",
        "transactionValue",
        "pendingTransactions",
        "cancelledTransactions",
        "reversedTransactions",
      ],
    },
    ...(report.visibility.showAiUsage
      ? [{ title: "AI Usage", keys: ["aiTasks", "creditsConsumed", "aiCost"] }]
      : []),
    ...(report.visibility.showFinancialEfficiency
      ? [{ title: "Financial Efficiency", keys: ["averageCost"] }]
      : []),
  ];
}
export function kpiExport(report: KpiReport) {
  return {
    title: "BONDE KPI report",
    headers: ["Section", "Metric", "Value", "Unit", "Availability", "Notes"],
    rows: kpiSections(report).flatMap((section) =>
      section.keys.map((key) => {
        const m = report.metrics[key];
        return [
          section.title,
          m.label,
          m.value ?? "Unavailable",
          m.unit,
          m.availability,
          m.reason ?? "",
        ];
      }),
    ),
    scope: `${report.range.from} to ${report.range.to} · ${report.range.timezone} · Snapshots as of range end`,
  };
}
