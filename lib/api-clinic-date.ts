import { isValidIsoDate, londonIsoToday } from "./clinic-date";

/** Clinic day from API body; falls back to server "today" in London. */
export function clinicDateFromBody(body: { clinicDate?: string } | null | undefined): string {
  const raw = body?.clinicDate?.trim();
  if (raw && isValidIsoDate(raw)) return raw;
  return londonIsoToday();
}
