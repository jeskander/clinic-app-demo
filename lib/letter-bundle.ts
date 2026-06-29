import { stripJsonFence } from "@/lib/patient-summary";

export type InvestigationRequestLine = {
  investigation: string;
  requestLine: string;
};

export type LetterBundle = {
  clinicLetter: string;
  investigationRequestLines: InvestigationRequestLine[];
  referralParagraph: string | null;
  emailDraft: string | null;
};

const MAX_REQ = 199;

export function parseLetterBundle(raw: string): LetterBundle {
  const cleaned = stripJsonFence(raw.trim());
  const o = JSON.parse(cleaned) as Record<string, unknown>;

  const clinicLetter = String(o.clinicLetter ?? "").trim();
  const invRaw = o.investigationRequestLines;
  const investigationRequestLines: InvestigationRequestLine[] = [];
  if (Array.isArray(invRaw)) {
    for (const row of invRaw) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const investigation = String(r.investigation ?? "").trim();
      let requestLine = String(r.requestLine ?? "").trim().replace(/\s+/g, " ");
      if (requestLine.length > MAX_REQ) requestLine = requestLine.slice(0, MAX_REQ);
      if (!investigation && !requestLine) continue;
      investigationRequestLines.push({ investigation, requestLine });
    }
  }

  const ref = o.referralParagraph;
  const referralParagraph =
    ref === null || ref === undefined
      ? null
      : String(ref).trim() || null;

  const em = o.emailDraft;
  const emailDraft =
    em === null || em === undefined ? null : String(em).trim() || null;

  return {
    clinicLetter,
    investigationRequestLines,
    referralParagraph,
    emailDraft,
  };
}
