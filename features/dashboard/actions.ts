"use server";

import {
  fetchDashboardBreakdowns as fetchBreakdownsServer,
  fetchDashboardDaily as fetchDailyServer,
} from "./queries";
import type { DashboardBreakdownsData, DashboardDailyData } from "./queries";

/**
 * Server actions behind the dashboard's lazy slices, called through React
 * Query so they don't block first paint. Split so cards that only need
 * category totals (SoftCaps, CategoryBreakdown) never trigger the heavy
 * row-level per-day reconstruction the heatmap needs.
 */
export async function fetchDashboardBreakdownsAction(): Promise<DashboardBreakdownsData> {
  return fetchBreakdownsServer();
}

export async function fetchDashboardDailyAction(): Promise<DashboardDailyData> {
  return fetchDailyServer();
}
