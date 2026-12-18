"use client";

import { createContext, useCallback, useContext } from "react";
import type { createDashboardPreview } from "../../lib/dashboard-preview";
import { saveResult, type ResultSummary } from "../../lib/recent-views";

export const DashboardPreview = createContext<ReturnType<typeof createDashboardPreview> | null>(null);
export const HistoryScope = createContext("");

export function useRecordResult() {
  const scope = useContext(HistoryScope);
  return useCallback((summary: ResultSummary) => saveResult(scope, summary), [scope]);
}
