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
export type Dataset = {
  status: string;
  id: string;
  store: string;
  category: string;
  synthetic: boolean;
  selected: string;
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

export async function api<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    signal,
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401 && !["login", "session"].includes(path))
    window.dispatchEvent(new Event("expired"));
  if (!response.ok)
    throw Error(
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
        if (!signal.aborted) set({ url, error: e.message });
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
  value === null ? "—" : (value > 0 ? "+" : "") + number(value, digits);
export const date = (day: string, year = false) =>
  new Date(day + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  });
export const range = (week: Week) =>
  date(week.start) + " – " + date(week.end, true);
export const money = (price: number | null) =>
  price === null ? "Missing" : "$" + number(price, 2);
