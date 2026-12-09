/** Shared status constants, labels and badge classes. Client-safe (pure data). */

import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export const ORDER_STATUSES = [
  "placed",
  "preparing",
  "ready",
  "served",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const KOT_FLOW = ["placed", "preparing", "ready", "served"] as const;
export type KotStatus = (typeof KOT_FLOW)[number];

export const RESERVATION_STATUSES = [
  "confirmed",
  "seated",
  "completed",
  "cancelled",
  "no_show",
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const TABLE_STATUSES = [
  "available",
  "occupied",
  "reserved",
  "cleaning",
] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const TASK_STATUSES = ["open", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export const STAFF_ROLES = [
  "owner",
  "manager",
  "chef",
  "cook",
  "server",
  "host",
] as const;

export const label = (s: string): string =>
  s
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

type Tone = "neutral" | "amber" | "green" | "red" | "sky" | "stone";

const TONE_CLASS: Record<Tone, string> = {
  neutral: "bg-stone-100 text-stone-700 ring-stone-200",
  amber: "bg-amber-100 text-amber-800 ring-amber-200",
  green: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  red: "bg-red-100 text-red-700 ring-red-200",
  sky: "bg-stone-200 text-stone-800 ring-stone-300",
  stone: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

const STATUS_TONE: Record<string, Tone> = {
  // orders / KOT
  placed: "amber",
  preparing: "amber",
  ready: "green",
  served: "neutral",
  completed: "green",
  cancelled: "red",
  // reservations
  confirmed: "amber",
  seated: "sky",
  no_show: "red",
  // tables
  available: "green",
  occupied: "amber",
  reserved: "sky",
  cleaning: "neutral",
  // tasks
  open: "amber",
  in_progress: "sky",
  done: "green",
  // payment
  unpaid: "red",
  paid: "green",
};

export function badgeClass(status: string): string {
  return TONE_CLASS[STATUS_TONE[status] ?? "neutral"];
}

const PRIORITY_TONE: Record<string, Tone> = {
  low: "neutral",
  normal: "neutral",
  high: "amber",
  urgent: "red",
};

export function priorityClass(priority: string): string {
  return TONE_CLASS[PRIORITY_TONE[priority] ?? "neutral"];
}

export function nextKotStatus(status: string): KotStatus | null {
  const idx = KOT_FLOW.indexOf(status as KotStatus);
  if (idx === -1 || idx === KOT_FLOW.length - 1) return null;
  return KOT_FLOW[idx + 1];
}

export const KOT_ACTION_LABEL: Record<KotStatus, string> = {
  placed: "Start preparing",
  preparing: "Mark ready",
  ready: "Mark served",
  served: "Served",
};
