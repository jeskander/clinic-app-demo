import { marked } from "marked";
import { normalizeLooseMarkdownLists } from "@/lib/markdown-normalize";

marked.setOptions({ gfm: true, breaks: true });

function htmlToPlain(html: string): string {
  if (typeof document !== "undefined") {
    const el = document.createElement("div");
    el.innerHTML = html;
    return el.innerText.replace(/\n{3,}/g, "\n\n").trim();
  }
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function markdownToHtmlBody(markdown: string): string {
  const normalized = normalizeLooseMarkdownLists((markdown ?? "").trim());
  if (!normalized) return "";
  return marked.parse(normalized, { async: false }) as string;
}

/** HTML fragment suitable for rich-text paste (Word, Outlook, etc.). */
export function markdownToClipboardHtml(markdown: string): string {
  const body = markdownToHtmlBody(markdown);
  if (!body) return "";
  return `<!DOCTYPE html><html><body><!--StartFragment-->${body}<!--EndFragment--></body></html>`;
}

export function markdownToClipboardPlain(markdown: string): string {
  const body = markdownToHtmlBody(markdown);
  if (!body) return "";
  return htmlToPlain(body);
}

/** Copy markdown as formatted HTML plus readable plain text (no # or * markers). */
export async function copyMarkdownToClipboard(markdown: string): Promise<void> {
  const plain = markdownToClipboardPlain(markdown);
  const html = markdownToClipboardHtml(markdown);

  if (!plain && !html) {
    await navigator.clipboard.writeText("");
    return;
  }

  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
      return;
    } catch {
      /* fall through */
    }
  }

  await navigator.clipboard.writeText(plain);
}
