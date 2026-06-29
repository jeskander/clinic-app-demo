"use client";

import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import { normalizeLooseMarkdownLists } from "@/lib/markdown-normalize";

type Props = {
  markdown: string;
  className?: string;
  /** When true, render nothing if markdown is empty (e.g. chat before first token). */
  omitIfEmpty?: boolean;
};

export function MarkdownView({ markdown, className = "", omitIfEmpty = false }: Props) {
  const t = (markdown ?? "").trim();
  if (!t) {
    if (omitIfEmpty) return null;
    return (
      <div className={`markdown-body ${className}`.trim()}>
        <ReactMarkdown remarkPlugins={[remarkBreaks]}>Nothing here yet.</ReactMarkdown>
      </div>
    );
  }
  const normalized = normalizeLooseMarkdownLists(t);
  return (
    <div className={`markdown-body ${className}`.trim()}>
      <ReactMarkdown remarkPlugins={[remarkBreaks]}>{normalized}</ReactMarkdown>
    </div>
  );
}
