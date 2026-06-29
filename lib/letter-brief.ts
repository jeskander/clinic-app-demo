import type { PatientSummary } from "./patient-summary";

/** Letter Diagnosis section — exact numbered list from brief. */
export function formatDiagnosisForLetter(diagnoses: string[]): string {
  const items = diagnoses.map((d) => d.trim()).filter(Boolean);
  if (items.length === 0) return "";
  return `Diagnosis:\n${items.map((d, i) => `${i + 1}. ${d}`).join("\n")}`;
}

/** Letter Operations section — exact numbered list from brief. */
export function formatOperationsForLetter(operations: string[]): string {
  const items = operations.map((o) => o.trim()).filter(Boolean);
  if (items.length === 0) return "";
  return `Operations:\n${items.map((o, i) => `${i + 1}. ${o}`).join("\n")}`;
}

const SECTION_START =
  /^(?:#{1,3}\s*)?(Diagnosis|Operations)\s*:?\s*$/im;

/** Remove model-written Diagnosis / Operations blocks so brief copies can be injected. */
export function stripDiagnosisOperationsSections(letter: string): string {
  const lines = letter.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const heading = line.trim().match(/^(?:#{1,3}\s*)?(Diagnosis|Operations)\s*:?\s*$/i);
    if (heading) {
      i++;
      while (i < lines.length) {
        const next = lines[i]!.trim();
        if (SECTION_START.test(next)) break;
        if (/^(History|Examination|Investigations|Discussions|Plan)\s*:?\s*$/i.test(next)) break;
        if (/^#{1,3}\s+(History|Examination|Investigations|Discussions|Plan)\s*$/i.test(next))
          break;
        i++;
      }
      continue;
    }
    out.push(line);
    i++;
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Prepend exact Diagnosis and Operations from structured brief. */
export function mergeBriefListsIntoLetter(letter: string, summary: PatientSummary): string {
  const body = stripDiagnosisOperationsSections(letter);
  const prefix = [formatDiagnosisForLetter(summary.diagnoses), formatOperationsForLetter(summary.operations)]
    .filter(Boolean)
    .join("\n\n");
  if (!prefix) return body;
  if (!body) return prefix;
  return `${prefix}\n\n${body}`;
}
