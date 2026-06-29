import type { ReactNode } from "react";

export type ProblemLaterality = "left" | "right" | "bilateral";

const LATERALITY_PATTERNS: Record<ProblemLaterality, RegExp> = {
  left: /\b(left|lt\.?)\b|\bL\b/gi,
  right: /\b(right|rt\.?)\b|\bR\b/gi,
  bilateral: /\b(bilateral|bilat\.?)\b/gi,
};

/** Laterality implied by today's problem headline. */
export function lateralityFromProblem(problem: string): Set<ProblemLaterality> {
  const sides = new Set<ProblemLaterality>();
  const text = problem.trim();
  if (!text) return sides;
  for (const side of Object.keys(LATERALITY_PATTERNS) as ProblemLaterality[]) {
    LATERALITY_PATTERNS[side].lastIndex = 0;
    if (LATERALITY_PATTERNS[side].test(text)) sides.add(side);
  }
  if (sides.has("bilateral")) {
    sides.add("left");
    sides.add("right");
  }
  return sides;
}

function combinedPattern(sides: Set<ProblemLaterality>): RegExp | null {
  if (sides.size === 0) return null;
  const sources = [...sides].map((s) => LATERALITY_PATTERNS[s].source);
  return new RegExp(sources.join("|"), "gi");
}

/** Render text with matching laterality tokens bold, underlined, and uppercased. */
export function highlightLaterality(text: string, sides: Set<ProblemLaterality>): ReactNode {
  const trimmed = text.trim();
  if (!trimmed || sides.size === 0) return text;

  const pattern = combinedPattern(sides);
  if (!pattern) return text;

  const parts: ReactNode[] = [];
  let last = 0;
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <span key={match.index} className="clinical-brief-problem-side">
        {match[0].toUpperCase()}
      </span>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.length > 0 ? parts : text;
}
