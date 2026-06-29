/** Process context tab — structured JSON from paste / screenshots. */

export const EXTRACT_CONTEXT_SYSTEM = `You extract structured clinic prep from UK hospital text and/or screenshots (referral letters, EPR snippets, clinic lists).

Output rules:
- Reply with ONLY one JSON object. No markdown fences, no commentary.
- Keys exactly: "name", "initials", "mrn", "nhs", "dob", "age", "problem", "diagnoses", "operations", "background"
- Use "" for unknown string fields. Use [] for unknown or empty arrays.

Identifiers:
- "name": patient full name if clear; otherwise "".
- "initials": derive from name if possible (e.g. John Smith → JS); else "".
- "mrn": hospital MRN if documented; else "".
- "nhs": NHS number if documented (10 digits); else "".
- "dob": date of birth as YYYY-MM-DD if you can infer confidently; else "".
- "age": numeric age in years as a string if clearly stated and DOB unclear; else "".
- "problem": very short headline for the visit (max ~12 words); internal use only.

Clinical lists (from the supplied material only):
- "diagnoses": array of strings, each one diagnosis (no leading numbers). Most important first. Use [] if none documented.
- "operations": array of strings. Each entry MUST use this exact format when possible:
  "Operation name - Consultant (DD/M/YYYY)" or "Operation name - Consultant (DD/MM/YYYY)"
  Example: "Right Revision Total Hip Replacement - Mr Kayani (15/8/2025)"
  If consultant unknown: "Operation name - (15/8/2025)". If date unknown: "Operation name - Mr Kayani". Never use leading numbers in the string.
- "background": array of strings, each ONE concise bullet (max ~20 words) for TODAY's clinic as of the REFERENCE DATE supplied separately. Critical temporal rules:
  * Source documents are often OLD letters or EPR printouts. Read letter dates, clinic dates, "review in X weeks/months", "next appointment", post-op intervals, etc. relative to the REFERENCE DATE (today).
  * Rewrite follow-ups and reviews as what applies NOW, not what the old letter literally said then.
  * Example: a letter 12 months ago said "next review in 12 months with radiographs" → today write "Review today with radiographs" (not "next review in 12 months").
  * Example: "6 weeks post-op" on a dated letter → estimate weeks/months post-op from operation date to REFERENCE DATE, or state "Post-op (date) — ~X weeks ago" if helpful.
  * If a document date is illegible, say briefly that timing is uncertain; do not copy stale future-review phrases without re-anchoring to today.
  * Focus bullets on what the doctor should do in THIS appointment today. Aim for 3–6 bullets when enough information exists. Use [] if insufficient information.

Never invent clinical facts not supported by the supplied material.`;

export const EXTRACT_CONTEXT_USER_SUFFIX = "Extract the JSON as instructed.";

export function extractContextUserMessage(patientContext: string): string {
  const trimmed = patientContext.trim();
  return trimmed ? `${trimmed}\n\n${EXTRACT_CONTEXT_USER_SUFFIX}` : EXTRACT_CONTEXT_USER_SUFFIX;
}
