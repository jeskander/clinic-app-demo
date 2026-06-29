const CLINIC_DATE_KEY = "clinic-app-clinic-date";
const ENCOUNTER_DATES_KEY = "clinic-app-encounter-dates";

/** YYYY-MM-DD in Europe/London for "today". */
export function londonIsoToday(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isValidIsoDate(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso);
}

/** Selected clinic day (Context tab); persists in localStorage. */
export function getClinicDate(): string {
  if (typeof window === "undefined") return londonIsoToday();
  const stored = localStorage.getItem(CLINIC_DATE_KEY);
  if (stored && isValidIsoDate(stored)) return stored;
  return londonIsoToday();
}

export function setClinicDate(iso: string): void {
  if (typeof window === "undefined" || !isValidIsoDate(iso)) return;
  localStorage.setItem(CLINIC_DATE_KEY, iso);
}

function readEncounterDates(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(ENCOUNTER_DATES_KEY);
    if (!raw) return {};
    const o = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(o)) {
      const s = String(v);
      if (isValidIsoDate(s)) out[k] = s;
    }
    return out;
  } catch {
    return {};
  }
}

function writeEncounterDates(map: Record<string, string>): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ENCOUNTER_DATES_KEY, JSON.stringify(map));
}

export function getEncounterClinicDate(
  pageId: string,
  fallbackCreatedTime?: string,
): string {
  const map = readEncounterDates();
  if (map[pageId]) return map[pageId]!;
  if (fallbackCreatedTime) {
    const d = new Date(fallbackCreatedTime);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Europe/London",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    }
  }
  return getClinicDate();
}

export function stampEncounterClinicDate(pageId: string, iso?: string): void {
  const map = readEncounterDates();
  map[pageId] = iso && isValidIsoDate(iso) ? iso : getClinicDate();
  writeEncounterDates(map);
}

export function removeEncounterClinicDate(pageId: string): void {
  const map = readEncounterDates();
  delete map[pageId];
  writeEncounterDates(map);
}

/** Sidebar day heading, e.g. "Thursday 21 May 2026". */
export function formatClinicDayHeading(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y!, m! - 1, d!);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function resolveEncounterClinicDate(row: {
  pageId: string;
  clinicDate?: string;
  createdTime?: string;
}): string {
  if (row.clinicDate && isValidIsoDate(row.clinicDate)) return row.clinicDate;
  return getEncounterClinicDate(row.pageId, row.createdTime);
}

export function groupEncountersByClinicDay<
  T extends { pageId: string; clinicDate?: string; createdTime?: string },
>(rows: T[]): { day: string; rows: T[] }[] {
  const buckets = new Map<string, T[]>();
  for (const row of rows) {
    const day = resolveEncounterClinicDate(row);
    const list = buckets.get(day) ?? [];
    list.push(row);
    buckets.set(day, list);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, dayRows]) => ({ day, rows: dayRows }));
}
