"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PatientSummary } from "@/lib/patient-summary";
import { highlightLaterality, lateralityFromProblem } from "@/lib/problem-side";

function linesFromItems(items: string[]): string {
  return items.join("\n");
}

function itemsFromLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^\d+\.\s*/, "").replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
}

function NumberedView({
  items,
  highlightSides,
}: {
  items: string[];
  highlightSides: ReturnType<typeof lateralityFromProblem>;
}) {
  if (items.length === 0) return <p className="clinical-brief-empty">—</p>;
  return (
    <ol className="clinical-brief-ol">
      {items.map((item, i) => (
        <li key={`${i}-${item.slice(0, 24)}`}>{highlightLaterality(item, highlightSides)}</li>
      ))}
    </ol>
  );
}

function BulletView({
  items,
  highlightSides,
}: {
  items: string[];
  highlightSides: ReturnType<typeof lateralityFromProblem>;
}) {
  if (items.length === 0) return <p className="clinical-brief-empty">—</p>;
  return (
    <ul className="clinical-brief-ul">
      {items.map((item, i) => (
        <li key={`${i}-${item.slice(0, 24)}`}>{highlightLaterality(item, highlightSides)}</li>
      ))}
    </ul>
  );
}

function BriefColumn({
  title,
  children,
  editing,
  onStartEdit,
  editContent,
}: {
  title: string;
  children: ReactNode;
  editing: boolean;
  onStartEdit: () => void;
  editContent: ReactNode;
}) {
  if (editing) {
    return (
      <div className="clinical-brief-col clinical-brief-col-editing">
        <h3 className="clinical-brief-heading">{title}</h3>
        {editContent}
      </div>
    );
  }
  return (
    <div className="clinical-brief-col">
      <h3 className="clinical-brief-heading">{title}</h3>
      <button
        type="button"
        className="clinical-brief-display-btn"
        onClick={onStartEdit}
        title={`Edit ${title}`}
      >
        {children}
      </button>
    </div>
  );
}

function EditableListColumn({
  title,
  items,
  variant,
  placeholder,
  onCommit,
  highlightSides,
}: {
  title: string;
  items: string[];
  variant: "numbered" | "bullets";
  placeholder: string;
  onCommit: (items: string[]) => void;
  highlightSides: ReturnType<typeof lateralityFromProblem>;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(linesFromItems(items));
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setText(linesFromItems(items));
  }, [items, editing]);

  useEffect(() => {
    if (editing) areaRef.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    onCommit(itemsFromLines(text));
  };

  const cancel = () => {
    setText(linesFromItems(items));
    setEditing(false);
  };

  return (
    <BriefColumn
      title={title}
      editing={editing}
      onStartEdit={() => setEditing(true)}
      editContent={
        <>
          <textarea
            ref={areaRef}
            className="clinical-brief-edit"
            value={text}
            placeholder={placeholder}
            rows={Math.max(3, Math.min(6, items.length + 1))}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancel();
              }
            }}
          />
          <p className="clinical-brief-hint">One per line · Esc to cancel</p>
        </>
      }
    >
      {variant === "numbered" ? (
        <NumberedView items={items} highlightSides={highlightSides} />
      ) : (
        <BulletView items={items} highlightSides={highlightSides} />
      )}
    </BriefColumn>
  );
}

type Props = {
  summary: PatientSummary;
  onPatch: (patch: Partial<PatientSummary>) => void;
  onCopyBrief?: (text: string) => void;
};

function formatBriefText(summary: PatientSummary): string {
  const parts: string[] = [];
  if (summary.problem.trim()) {
    parts.push(`Problem: ${summary.problem.trim()}`);
    parts.push("");
  }
  const diag = summary.diagnoses?.filter(Boolean) ?? [];
  const ops = summary.operations?.filter(Boolean) ?? [];
  const bg = summary.background?.filter(Boolean) ?? [];
  parts.push("Diagnosis:");
  parts.push(diag.length ? diag.map((x, i) => `${i + 1}. ${x}`).join("\n") : "—");
  parts.push("");
  parts.push("Operations:");
  parts.push(ops.length ? ops.map((x, i) => `${i + 1}. ${x}`).join("\n") : "—");
  parts.push("");
  parts.push("Background:");
  parts.push(bg.length ? bg.map((x) => `- ${x}`).join("\n") : "—");
  return parts.join("\n");
}

function ProblemColumn({
  value,
  onCommit,
  highlightSides,
}: {
  value: string;
  onCommit: (problem: string) => void;
  highlightSides: ReturnType<typeof lateralityFromProblem>;
}) {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(value);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setLocal(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) areaRef.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (local.trim() !== value.trim()) onCommit(local.trim());
  };

  return (
    <BriefColumn
      title="Problem"
      editing={editing}
      onStartEdit={() => setEditing(true)}
      editContent={
        <textarea
          ref={areaRef}
          className="clinical-brief-edit"
          rows={3}
          value={local}
          placeholder="Short headline"
          onChange={(e) => setLocal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setLocal(value);
              setEditing(false);
            }
          }}
        />
      }
    >
      <p className={value.trim() ? "clinical-brief-problem" : "clinical-brief-empty"}>
        {value.trim() ? highlightLaterality(value.trim(), highlightSides) : "—"}
      </p>
    </BriefColumn>
  );
}

function SummaryChevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`clinical-brief-chevron${open ? "" : " collapsed"}`}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <path
        d="M6 9l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ClinicalBrief({ summary, onPatch, onCopyBrief }: Props) {
  const [open, setOpen] = useState(true);
  const problemPreview = summary.problem.trim();
  const highlightSides = lateralityFromProblem(summary.problem);

  return (
    <section className={`clinical-brief-section${open ? "" : " is-collapsed"}`}>
      <div className="clinical-brief-header">
        <button
          type="button"
          className="clinical-brief-toggle"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="clinical-brief-panel"
        >
          <span className="clinical-brief-toggle-label">Patient summary</span>
          {!open && problemPreview ? (
            <span className="clinical-brief-preview">
              {highlightLaterality(problemPreview, highlightSides)}
            </span>
          ) : null}
          <SummaryChevron open={open} />
        </button>
        {onCopyBrief && open ? (
          <button
            type="button"
            className="btn-toolbar clinical-brief-copy-btn"
            onClick={() => onCopyBrief(formatBriefText(summary))}
            title="Copy summary"
          >
            Copy
          </button>
        ) : null}
      </div>
      {open ? (
        <aside
          id="clinical-brief-panel"
          className="clinical-brief clinical-brief-row"
          aria-label="Clinical summary"
        >
          <ProblemColumn
            value={summary.problem}
            highlightSides={highlightSides}
            onCommit={(problem) => onPatch({ problem })}
          />
          <EditableListColumn
            title="Diagnosis"
            items={summary.diagnoses}
            variant="numbered"
            placeholder="One diagnosis per line"
            highlightSides={highlightSides}
            onCommit={(diagnoses) => onPatch({ diagnoses })}
          />
          <EditableListColumn
            title="Operations"
            items={summary.operations}
            variant="numbered"
            placeholder="Operation - Consultant (Date)"
            highlightSides={highlightSides}
            onCommit={(operations) => onPatch({ operations })}
          />
          <EditableListColumn
            title="Background"
            items={summary.background}
            variant="bullets"
            placeholder="One bullet per line"
            highlightSides={highlightSides}
            onCommit={(background) => onPatch({ background })}
          />
        </aside>
      ) : null}
    </section>
  );
}
