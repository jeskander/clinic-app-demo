import { isValidIsoDate, londonIsoToday } from "./clinic-date";

/** Appended to many Claude system prompts (plan, letter, extract, chat). */
export const TEMPORAL_REFERENCE_BODY = `Screenshots and pasted text often include PREVIOUS clinic correspondence (letters, clinic summaries, EPR printouts). When you see those:
- Treat dates, letterheads, "X weeks post-op", "6/52", "review in 6 weeks", etc. as describing the patient at the time THAT document was produced — not automatically the REFERENCE DATE.
- If a document date, clinic date, or appointment date is visible, compare it to the REFERENCE DATE above and reason about how much time has passed since that document or visit unless the user explicitly says otherwise.
- If an operation date appears on an older letter, estimate current weeks/months post-operative as of the REFERENCE DATE. Clearly separate what the old letter said then (e.g. "6 weeks post-op at that visit") from your estimate now from op date → reference date.
- If you cannot read the date of a scanned letter, say so briefly; do not treat old snapshot phrases as current timelines without a dated anchor.`;

/** UK clinic reference date for AI (user-selected clinic day or today). */
export function buildTemporalSystemSuffix(referenceIso?: string): string {
  const iso =
    referenceIso && isValidIsoDate(referenceIso) ? referenceIso : londonIsoToday();
  const [y, m, d] = iso.split("-").map(Number);
  const ref = new Date(y!, m! - 1, d!, 12, 0, 0);
  const long = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(ref);

  return `REFERENCE DATE (Europe/London — the clinician's clinic day): ${long} (ISO calendar day: ${iso}).

${TEMPORAL_REFERENCE_BODY}`;
}
