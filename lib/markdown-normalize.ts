/**
 * Heuristic: models often emit "- a - b - c" on one line. Split into separate lines
 * when a line contains multiple " - " markers (avoids splitting single pairs like "10 - 15").
 */
export function normalizeLooseMarkdownLists(markdown: string): string {
  return markdown
    .split("\n")
    .map((line) => {
      let out = line;
      const dotBullets = out.match(/ • /g);
      if (dotBullets && dotBullets.length >= 2) {
        const t = out.trimStart();
        if (!t.startsWith("#") && !t.startsWith("|") && !t.startsWith("•")) {
          out = out.replace(/ • /g, "\n• ");
        }
      }
      const dashBullets = out.match(/ - /g);
      if (!dashBullets || dashBullets.length < 2) return out;
      const t = out.trimStart();
      if (t.startsWith("#") || t.startsWith("|")) return out;
      if (t.startsWith("- ") || t.startsWith("* ") || t.startsWith("1.")) return out;
      return out.replace(/ - /g, "\n- ");
    })
    .join("\n");
}
