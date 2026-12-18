"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { KpiRange, KpiReport } from "@/lib/kpi-report";

export function useKpis(range: KpiRange) {
  const query = new URLSearchParams({
    preset: range.preset,
    ...(range.preset === "custom"
      ? { from: range.from ?? "", to: range.to ?? "" }
      : {}),
  }).toString();
  const [state, setState] = useState<{
    query: string;
    data: KpiReport | null;
    error: string | null;
    loading: boolean;
  }>({ query, data: null, error: null, loading: true });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    async function load() {
      const request = ++sequence;
      try {
        const data = await api.get<KpiReport>(`/admin/kpis?${query}`, {
          auth: true,
          signal: controller.signal,
        });
        if (!controller.signal.aborted && sequence === request)
          setState({ query, data, error: null, loading: false });
      } catch (error) {
        if (!controller.signal.aborted && sequence === request)
          setState((previous) => ({
            query,
            data: previous.query === query ? previous.data : null,
            error:
              error instanceof Error ? error.message : "Unable to load report",
            loading: false,
          }));
      }
    }
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60000);
    const visible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", visible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", visible);
    };
  }, [query, retry]);
  return {
    ...(state.query === query
      ? state
      : { data: null, error: null, loading: true }),
    refresh: () => setRetry((v) => v + 1),
  };
}
