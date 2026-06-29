"use client";

import { useEffect, useRef, useState } from "react";
import type { PatientSummary } from "@/lib/patient-summary";

function EditableField({
  label,
  value,
  onCommit,
  placeholder,
  wide,
  readOnly,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  placeholder?: string;
  wide?: boolean;
  readOnly?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setLocal(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (local.trim() !== value.trim()) onCommit(local.trim());
  };

  if (readOnly) {
    const display = value.trim() || "—";
    return (
      <div className={`patient-kv${wide ? " wide" : ""}`}>
        <span className="k">{label}</span>
        <span className={`v${!value.trim() ? " empty" : ""}`}>{display}</span>
      </div>
    );
  }

  if (editing) {
    return (
      <label className={`patient-kv patient-kv-edit${wide ? " wide" : ""}`}>
        <span className="k">{label}</span>
        <input
          ref={inputRef}
          type="text"
          className="patient-inline-input"
          value={local}
          placeholder={placeholder}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") {
              setLocal(value);
              setEditing(false);
            }
          }}
        />
      </label>
    );
  }

  const display = value.trim() || "—";
  const empty = !value.trim();

  return (
    <button
      type="button"
      className={`patient-kv patient-kv-btn${wide ? " wide" : ""}`}
      onClick={() => setEditing(true)}
      title={`Edit ${label}`}
    >
      <span className="k">{label}</span>
      <span className={`v${empty ? " empty" : ""}`}>{display}</span>
    </button>
  );
}

type Props = {
  summary: PatientSummary;
  onPatch: (patch: Partial<PatientSummary>) => void;
};

export function PatientBar({ summary, onPatch }: Props) {
  return (
    <header className="patient-bar">
      <EditableField
        label="Name"
        value={summary.name}
        placeholder="Patient name"
        wide
        onCommit={(name) => onPatch({ name })}
      />
      <EditableField
        label="Initials"
        value={summary.initials}
        placeholder="e.g. JS"
        onCommit={(initials) => onPatch({ initials })}
      />
      <EditableField
        label="MRN"
        value={summary.mrn}
        placeholder="Hospital MRN"
        onCommit={(mrn) => onPatch({ mrn })}
      />
      <EditableField
        label="NHS"
        value={summary.nhs}
        placeholder="NHS number"
        onCommit={(nhs) => onPatch({ nhs })}
      />
      <EditableField
        label="DOB"
        value={summary.dob}
        placeholder="YYYY-MM-DD"
        onCommit={(dob) => onPatch({ dob })}
      />
      <EditableField
        label="Age"
        value={summary.age}
        placeholder="From DOB"
        readOnly
        onCommit={() => {}}
      />
    </header>
  );
}
