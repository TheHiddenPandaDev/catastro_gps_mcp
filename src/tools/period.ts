import { z } from "zod";
import type { WeatherPeriod } from "../types/index.js";
import { errorResult, type ToolError } from "./shared.js";

type PeriodInput = { date?: string; from?: string; to?: string };

type FoundPeriod = { period: WeatherPeriod; error?: undefined } | { period?: undefined; error: ToolError };

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function periodShape(condition = "") {
  const day = (describe: string) => z.string().regex(DAY_PATTERN).optional().describe(`${condition}${describe}`);
  return {
    date: day("One day, YYYY-MM-DD. Pass it, or 'from' and 'to'"),
    from: day("First day of a period of up to 31 days, YYYY-MM-DD"),
    to: day("Last day of the period, YYYY-MM-DD"),
  };
}

export function periodFrom({ date, from, to }: PeriodInput): FoundPeriod {
  if (date && !from && !to) return { period: { date } };
  if (!date && from && to) return { period: { from, to } };
  return { error: errorResult("MCP_006", "Pass 'date' for one day, or both 'from' and 'to' for a period.") };
}
