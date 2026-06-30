import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a Date to YYYY-MM-DD in *local* time (avoids UTC shift). */
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Get the Monday of the week for a given date, with an optional week offset.
 * Handles Sunday correctly (Sunday belongs to the *previous* week's Monday).
 */
export function getMonday(date: Date = new Date(), weekOffset: number = 0): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  // Sunday (0) → go back 6 days; otherwise go back (day - 1) days
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff + weekOffset * 7);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Snap any date string (YYYY-MM-DD) to its Monday.
 * Useful to normalize coach-entered dates that might not be a Monday.
 */
export function snapToMonday(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return toLocalDateString(getMonday(d));
}
