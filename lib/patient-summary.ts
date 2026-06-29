import { joinLines, parseLines } from "./encounter-lists";

export type PatientSummary = {
  name: string;
  initials: string;
  mrn: string;
  nhs: string;
  dob: string;
  /** Derived for prompts; not stored in Notion. */
  age: string;
  problem: string;
  diagnoses: string[];
  operations: string[];
  background: string[];
};

export const emptyPatientSummary = (): PatientSummary => ({
  name: "",
  initials: "",
  mrn: "",
  nhs: "",
  dob: "",
  age: "",
  problem: "",
  diagnoses: [],
  operations: [],
  background: [],
});

function parseStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
}

/** Parse legacy `Patient summary` JSON (schema v1). */
export function parsePatientSummaryStrict(raw: string): PatientSummary | null {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object") return null;
    const legacyMrn = String(o.mrn ?? "").trim();
    const explicitNhs = String(o.nhs ?? "").trim();
    let mrn = legacyMrn;
    let nhs = explicitNhs;
    if (!nhs && legacyMrn && looksLikeNhs(legacyMrn)) {
      nhs = legacyMrn;
      mrn = "";
    }
    return {
      name: String(o.name ?? ""),
      initials: String(o.initials ?? ""),
      mrn,
      nhs,
      dob: String(o.dob ?? ""),
      age: String(o.age ?? ""),
      problem: String(o.problem ?? ""),
      diagnoses: parseStringArray(o.diagnoses),
      operations: parseStringArray(o.operations),
      background: parseStringArray(o.background),
    };
  } catch {
    return null;
  }
}

function looksLikeNhs(value: string): boolean {
  const compact = value.replace(/\s/g, "");
  return /^\d{10}$/.test(compact) || /^\d{3}\s?\d{3}\s?\d{4}$/.test(value.trim());
}

/** @deprecated Legacy JSON column only. */
export function parsePatientSummary(raw: string | null | undefined): PatientSummary {
  if (!raw?.trim()) return emptyPatientSummary();
  const s = parsePatientSummaryStrict(raw.trim());
  return s ?? emptyPatientSummary();
}

/** @deprecated Legacy JSON column only. */
export function stringifyPatientSummary(p: PatientSummary): string {
  return JSON.stringify({
    name: p.name,
    initials: p.initials,
    mrn: p.mrn,
    nhs: p.nhs,
    dob: p.dob,
    problem: p.problem,
    diagnoses: p.diagnoses,
    operations: p.operations,
    background: p.background,
  });
}

/** Readable block for plan / letter / chat system prompts. */
export function formatClinicalBriefBlock(p: PatientSummary): string {
  const diag = p.diagnoses.length
    ? p.diagnoses.map((d, i) => `${i + 1}. ${d}`).join("\n")
    : "(none)";
  const ops = p.operations.length
    ? p.operations.map((o, i) => `${i + 1}. ${o}`).join("\n")
    : "(none)";
  const bg = p.background.length
    ? p.background.map((b) => `- ${b}`).join("\n")
    : "(none)";
  const problem = p.problem.trim() ? `Problem: ${p.problem.trim()}\n\n` : "";
  return `${problem}Diagnosis\n${diag}\n\nOperations\n${ops}\n\nBackground:\n${bg}`;
}

export function deriveInitials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return "";
  if (p.length === 1) return p[0]!.slice(0, 2).toUpperCase();
  return (p[0]![0]! + p[p.length - 1]![0]!).toUpperCase();
}

export function stripJsonFence(s: string): string {
  return s
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/** Best-effort age label from DOB (YYYY-MM-DD or DD/MM/YYYY). */
export function ageFromDob(dob: string, ref = new Date()): string | null {
  const d = dob.trim();
  if (!d) return null;
  let y: number;
  let m: number;
  let day: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]) - 1;
    day = Number(iso[3]);
  } else {
    const uk = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(d);
    if (!uk) return null;
    day = Number(uk[1]);
    m = Number(uk[2]) - 1;
    y = Number(uk[3]);
  }
  const birth = new Date(y, m, day);
  if (Number.isNaN(birth.getTime())) return null;
  let age = ref.getFullYear() - birth.getFullYear();
  const md = ref.getMonth() - birth.getMonth();
  if (md < 0 || (md === 0 && ref.getDate() < birth.getDate())) age--;
  if (age < 0 || age > 130) return null;
  return String(age);
}

/** Apply legacy JSON into row fields when new columns are empty. */
export function applyLegacySummaryJson(
  row: {
    name: string;
    initials: string;
    mrn: string;
    nhs: string;
    dob: string;
    problem: string;
    diagnoses: string;
    operations: string;
    background: string;
  },
  legacyJson: string,
): typeof row {
  const parsed = parsePatientSummaryStrict(legacyJson.trim());
  if (!parsed) return row;
  const hasNew =
    row.name.trim() ||
    row.initials.trim() ||
    row.mrn.trim() ||
    row.nhs.trim() ||
    row.problem.trim() ||
    row.diagnoses.trim() ||
    row.operations.trim() ||
    row.background.trim();
  if (hasNew) return row;
  return {
    ...row,
    ...{
      name: parsed.name,
      initials: parsed.initials,
      mrn: parsed.mrn,
      nhs: parsed.nhs,
      dob: parsed.dob,
      problem: parsed.problem,
      diagnoses: joinLines(parsed.diagnoses),
      operations: joinLines(parsed.operations),
      background: joinLines(parsed.background),
    },
  };
}
