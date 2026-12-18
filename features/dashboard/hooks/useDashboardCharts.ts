"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
  fetchDashboardBreakdownsAction,
  fetchDashboardDailyAction,
} from "../actions";
import type { DashboardBreakdownsData, DashboardDailyData } from "../queries";

/*
 * Query keys nest under ["dashboard", "charts"] so existing
 * `invalidateQueries({ queryKey: ["dashboard", "charts"] })` calls (after
 * logging, deleting, etc.) refresh both slices via prefix matching.
 */

/** Per-category breakdowns: cheap aggregation, shared by several cards. */
export function useDashboardBreakdowns(): UseQueryResult<DashboardBreakdownsData> {
  return useQuery({
    queryKey: ["dashboard", "charts", "breakdowns"],
    queryFn: fetchDashboardBreakdownsAction,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Per-day detail for the heatmap: heavy, only mounted when scrolled into view. */
export function useDashboardDaily(): UseQueryResult<DashboardDailyData> {
  return useQuery({
    queryKey: ["dashboard", "charts", "daily"],
    queryFn: fetchDashboardDailyAction,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}
