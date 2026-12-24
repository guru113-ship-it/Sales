import { useEffect, useState } from "react";

export type Week = {
  week: number;
  start: string;
  end: string;
  actual: number | null;
  expected: number | null;
  gap: number | null;
  percent: number | null;
  status: "normal" | "high" | "low" | "incomplete";
  matched: number;
  possible: number;
};
type Score = { n: number; mae: number | null; wape: number | null };
export type Dataset = {
  status: string;
  id: string;
  store: string;
  category: string;
  synthetic: boolean;
  selected: string;
  trained_at: string;
  version: string;
  reviews: Record<string, boolean>;
  metrics: {
    threshold: number;
    validation_weeks: number;
    test: { start: string; end: string; candidate: Score; seasonal: Score };
  };
  weeks: Week[];
};
export type Product = { item: string | null; title: string; gap: number };
export type Breakdown = { count: number; rows: Product[] };
export type Day = {
  day: string;
  d: string;
  source_id: string;
  week: number;
  events: string[];
  units: number | null;
  expected: number | null;
  gap: number | null;
  price: number | null;
  previous_week: number | null;
  previous_price: number | null;
};
export type Evidence = { rows: Day[]; price_change: number | null };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const request = () =>
    fetch("/api/" + path, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  const response = await request().catch(async (error) => {
    // Retry one interrupted read. Never replay an account or review change.
    if (body || signal?.aborted || !(error instanceof TypeError)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 350));
    return request();
  });
  if (
    response.status === 401 &&
    !["login", "session"].includes(path) &&
    !signal?.aborted
  )
    window.dispatchEvent(new Event("expired"));
  if (!response.ok)
    throw new ApiError(
      response.status,
      (await response.json().catch(() => null))?.detail ||
        "Could not load data. Please try again.",
    );
  return response.json();
}
export function useData<T>(url: string) {
  const [result, set] = useState<{ url: string; data?: T; error?: string }>({
    url: "",
  });
  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api<T>(url, undefined, signal)
      .then((data) => {
        if (!signal.aborted) set({ url, data });
      })
      .catch((e) => {
        if (!signal.aborted)
          set({
            url,
            error:
              e instanceof ApiError
                ? e.message
                : "Unable to reach the server. Check your connection.",
          });
      });
    return () => controller.abort();
  }, [url, revision]);
  return {
    ...(url === result.url ? result : {}),
    retry: () => {
      set({ url: "" });
      reload((x) => x + 1);
    },
  };
}
export const number = (value: number | null, digits = 0) =>
  value === null
    ? "—"
    : value.toLocaleString("en-US", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      });
export const signed = (value: number | null, digits = 0) =>
  value === null
    ? "—"
    : Math.abs(value) < 0.5 * 10 ** -digits
      ? number(0, digits)
      : (value > 0 ? "+" : "") + number(value, digits);
export const date = (day: string, year = false) =>
  new Date(day + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  });
export const range = (week: Week) =>
  date(week.start, week.start.slice(0, 4) !== week.end.slice(0, 4)) +
  " – " +
  date(week.end, true);
export const money = (price: number | null) =>
  price === null
    ? "Missing"
    : "$" +
      price.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      });
