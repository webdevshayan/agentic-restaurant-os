/** Money + date formatting helpers shared by client and server. */

export function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function money(n: number | null | undefined): string {
  return usd.format(typeof n === "number" && Number.isFinite(n) ? n : 0);
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function dayLabel(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return `${DAY[date.getDay()]} ${MON[date.getMonth()]} ${date.getDate()}`;
}

export function timeLabel(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const h = date.getHours();
  const m = date.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function dateTimeLabel(d: Date | string): string {
  return `${dayLabel(d)}, ${timeLabel(d)}`;
}

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function minutesSince(d: Date | string, now: Date = new Date()): number {
  const date = typeof d === "string" ? new Date(d) : d;
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
}

export function timeAgo(d: Date | string, now: Date = new Date()): string {
  const mins = minutesSince(d, now);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/** 12h slot label like "6:30 PM" from "18:30". */
export function slotLabel(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${ampm}`;
}

export function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60000);
}

/** Builds a Date on a given day from an "HH:mm" slot string. */
export function slotToDate(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const copy = new Date(day);
  copy.setHours(h, m, 0, 0);
  return copy;
}
