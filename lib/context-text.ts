const SCREENSHOT_MARKER = "--- Screenshot ---";

/** Append OCR from a pasted screenshot into Context OCR. */
export function appendScreenshotTranscript(existing: string, transcribed: string): string {
  const block = `${SCREENSHOT_MARKER}\n${transcribed.trim()}\n`;
  const base = existing.trimEnd();
  return base ? `${base}\n\n${block}` : block;
}

/** Full context for AI prompts (manual paste + OCR blocks). */
export function mergeContextForAi(patientContext: string, contextOcr: string): string {
  const parts = [patientContext.trim(), contextOcr.trim()].filter(Boolean);
  return parts.join("\n\n");
}

/** Split legacy combined Patient context into manual + OCR sections. */
export function splitLegacyContext(combined: string): {
  patientContext: string;
  contextOcr: string;
} {
  const text = combined ?? "";
  const idx = text.indexOf(SCREENSHOT_MARKER);
  if (idx === -1) {
    return { patientContext: text.trim(), contextOcr: "" };
  }
  const patientContext = text.slice(0, idx).trim();
  const rest = text.slice(idx);
  const blocks: string[] = [];
  const re = new RegExp(`${SCREENSHOT_MARKER}\\s*\\n?`, "g");
  const parts = rest.split(re).map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    blocks.push(`${SCREENSHOT_MARKER}\n${part}`);
  }
  return {
    patientContext,
    contextOcr: blocks.join("\n\n"),
  };
}
