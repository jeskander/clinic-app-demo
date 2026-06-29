import { ageFromDob } from "./patient-summary";
import { parseLines, joinLines } from "./encounter-lists";
import type { PatientSummary } from "./patient-summary";

export type EncounterRow = {
  pageId: string;
  createdTime: string;
  name: string;
  initials: string;
  mrn: string;
  nhs: string;
  dob: string;
  problem: string;
  diagnoses: string;
  operations: string;
  background: string;
  consultType: string;
  clinicDate: string;
  patientContext: string;
  contextOcr: string;
  assessmentPlan: string;
  consultNotes: string;
  clinicLetter: string;
  aiChat: string;
};

export function rowToPatientSummary(
  row: Pick<
    EncounterRow,
    | "name"
    | "initials"
    | "mrn"
    | "nhs"
    | "dob"
    | "problem"
    | "diagnoses"
    | "operations"
    | "background"
    | "clinicDate"
  >,
): PatientSummary {
  const ref = row.clinicDate ? new Date(`${row.clinicDate}T12:00:00`) : new Date();
  const age = ageFromDob(row.dob, ref);
  return {
    name: row.name,
    initials: row.initials,
    mrn: row.mrn,
    nhs: row.nhs,
    dob: row.dob,
    age: age ?? "",
    problem: row.problem,
    diagnoses: parseLines(row.diagnoses),
    operations: parseLines(row.operations),
    background: parseLines(row.background),
  };
}

export function patientSummaryToRowFields(
  p: PatientSummary,
): Pick<
  EncounterRow,
  | "name"
  | "initials"
  | "mrn"
  | "nhs"
  | "dob"
  | "problem"
  | "diagnoses"
  | "operations"
  | "background"
> {
  return {
    name: p.name,
    initials: p.initials,
    mrn: p.mrn,
    nhs: p.nhs,
    dob: p.dob,
    problem: p.problem,
    diagnoses: joinLines(p.diagnoses),
    operations: joinLines(p.operations),
    background: joinLines(p.background),
  };
}

export function encounterListTitle(
  p: Pick<PatientSummary, "name" | "mrn" | "nhs">,
): string {
  const name = p.name.trim();
  const mrn = p.mrn.trim();
  const nhs = p.nhs.trim();
  const id = mrn || nhs;
  if (name && id) return `${name} | ${id}`;
  if (name) return name;
  if (id) return `MRN/NHS ${id}`;
  return "New encounter";
}
