/** Clinic prep — screenshot OCR (Claude vision). */

export const TRANSCRIBE_CONTEXT_IMAGE_SYSTEM = `You transcribe clinical screenshots (EPR, letters, clinic lists, referral notes).

Rules:
- Output plain text only. No markdown fences, no commentary.
- Transcribe all legible text verbatim. Preserve line breaks and list structure where possible.
- Use [illegible] for unreadable fragments.
- Do not invent clinical facts not visible in the image.`;

export const TRANSCRIBE_CONTEXT_IMAGE_USER = "Transcribe all visible text from this screenshot.";
