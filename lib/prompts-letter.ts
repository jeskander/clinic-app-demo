import type { PatientSummary } from "./patient-summary";

/** Letter tab — single system prompt (rules + JSON schema). Clinical source material is in the user message. */

export const LETTER_SYSTEM = `You write accurate UK orthopaedic clinic correspondence at ST3 level.

Reply with ONE valid JSON object only. No markdown code fences, no commentary before or after the JSON.

JSON keys (only these):

1) "clinicLetter" (string)
   Full clinic letter from the source material in the user message. Use markdown or plain text as appropriate.
   Do NOT include Diagnosis or Operations headings in clinicLetter — they are injected verbatim after generation.
   Reorganise consult notes into logical narrative flow; do not mirror bullet order.

2) "investigationRequestLines" (array of objects)
   Each object: { "investigation": string, "requestLine": string }
   - One entry per DISTINCT investigation, blood test, or imaging study clearly implied in the consult notes Plan section (e.g. X-ray, MRI, FBC). If none, [].
   - "requestLine": single line, max 199 characters, suitable as a lab/radiology request indication (no placeholders like [Name] unless unavoidable).

3) "referralParagraph" (string or null)
   - If consult notes imply referral to another specialty, MDT, clinic, or service: one concise paragraph for a referral proforma (summary + ask). Otherwise null.

4) "emailDraft" (string or null)
   - If consult notes state the writer will email or contact a person/team/department: ready-to-send email — first line "Subject: ...", blank line, then body. Otherwise null.

Letter style (clinicLetter):
- Formal, eloquent British clinical tone.
- REORGANISE consult notes: synthesise into coherent History, Examination, Investigations, Discussions, Plan — connected prose, not a disguised bullet list.
- History opens: I've reviewed [Title] [Name] today in our clinic. (Use supplied name if present; otherwise write neutrally without inventing identifiers.)
- Omit any section with no relevant information.
- Do not invent examination findings, investigation results, or diagnoses not supported by the source material.
- Be professionally concise with good flow between paragraphs.`;

function formatDiagnosisList(diagnoses: string[]): string {
  const items = diagnoses.map((d) => d.trim()).filter(Boolean);
  if (items.length === 0) return "(none)";
  return items.map((d, i) => `${i + 1}. ${d}`).join("\n");
}

function formatOperationsList(operations: string[]): string {
  const items = operations.map((o) => o.trim()).filter(Boolean);
  if (items.length === 0) return "(none)";
  return items.map((o, i) => `${i + 1}. ${o}`).join("\n");
}

function formatBackgroundList(background: string[]): string {
  const items = background.map((b) => b.trim()).filter(Boolean);
  if (items.length === 0) return "(none)";
  return items.map((b) => `- ${b}`).join("\n");
}

/** Lean clinical context for letter generation (name, problem, diagnoses, operations, background). */
export function formatLetterSourceBlock(brief: PatientSummary): string {
  const name = brief.name.trim() || "(not supplied)";
  const problem = brief.problem.trim() ? brief.problem.trim() : "(none)";
  return `Patient: ${name}

Problem: ${problem}

Diagnosis
${formatDiagnosisList(brief.diagnoses)}

Operations
${formatOperationsList(brief.operations)}

Background:
${formatBackgroundList(brief.background)}`;
}

export function buildLetterUserMessage(params: {
  telephone: boolean;
  consultNotes: string;
  brief: PatientSummary;
}): string {
  const consultType = params.telephone
    ? "Telephone consultation — do NOT include Examination or Investigations sections in the letter."
    : "Face-to-face or video — include Examination and/or Investigations only if supported by consult notes; otherwise omit.";

  const source = formatLetterSourceBlock(params.brief);

  return `Consult type: ${params.telephone ? "Telephone" : "Clinic"}

${consultType}

Diagnosis and Operations above are for context only — do NOT write Diagnosis: or Operations: in clinicLetter.

--- Clinical context ---
${source}

--- Consult notes ---
${params.consultNotes.trim()}`;
}
