import { mergeContextForAi } from "./context-text";
import { rowToPatientSummary, type EncounterRow } from "./encounter-row";
import { formatClinicalBriefBlock } from "./patient-summary";

/** Formats encounter fields into a single block for AI context (chat, etc.). */

export function encounterBlock(
  e: Pick<
    EncounterRow,
    | "consultType"
    | "name"
    | "initials"
    | "mrn"
    | "nhs"
    | "dob"
    | "clinicDate"
    | "problem"
    | "diagnoses"
    | "operations"
    | "background"
    | "patientContext"
    | "contextOcr"
    | "assessmentPlan"
    | "consultNotes"
    | "clinicLetter"
  >,
): string {
  const parsed = rowToPatientSummary(e);
  const brief = formatClinicalBriefBlock(parsed);
  const ids = [
    parsed.name && `Name: ${parsed.name}`,
    parsed.initials && `Initials: ${parsed.initials}`,
    parsed.mrn && `MRN: ${parsed.mrn}`,
    parsed.nhs && `NHS: ${parsed.nhs}`,
    parsed.dob && `DOB: ${parsed.dob}`,
    parsed.age && `Age: ${parsed.age}`,
  ]
    .filter(Boolean)
    .join(" | ");

  const fullContext = mergeContextForAi(e.patientContext, e.contextOcr);

  return `Consult type: ${e.consultType}
${e.clinicDate ? `Clinic date: ${e.clinicDate}\n` : ""}${ids ? `Identifiers: ${ids}\n` : ""}
Clinical brief (from Process context):
${brief}

Full patient context (raw paste / OCR):
${fullContext || "(empty)"}

Assessment plan:
${e.assessmentPlan || "(empty)"}

Consult notes:
${e.consultNotes || "(empty)"}

Clinic letter (draft):
${e.clinicLetter || "(empty)"}
`;
}
