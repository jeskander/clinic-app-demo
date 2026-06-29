/** Newline-separated list fields in Notion (Diagnoses, Operations, Background). */
export function parseLines(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split("\n")
    .map((line) => line.replace(/^\d+\.\s*/, "").replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
}

export function joinLines(items: string[]): string {
  return items.map((s) => s.trim()).filter(Boolean).join("\n");
}
