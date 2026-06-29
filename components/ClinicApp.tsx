"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EncounterRow } from "@/lib/encounter-row";
import { parseChatMessages } from "@/lib/chat-parse";
import { appendScreenshotTranscript } from "@/lib/context-text";
import {
  encounterListTitle,
  patientSummaryToRowFields,
  rowToPatientSummary,
} from "@/lib/encounter-row";
import {
  ageFromDob,
  deriveInitials,
  type PatientSummary,
} from "@/lib/patient-summary";
import { PatientBar } from "@/components/PatientBar";
import { MarkdownView } from "@/components/MarkdownView";
import { ClinicalBrief } from "@/components/ClinicalBrief";
import { Snackbar } from "@/components/Snackbar";
import { signOutEverywhere } from "@/components/auth/AuthProvider";
import { AmbientDictation } from "@/components/AmbientDictation";
import type { LetterBundle } from "@/lib/letter-bundle";
import { copyMarkdownToClipboard } from "@/lib/markdown-clipboard";
import {
  formatClinicDayHeading,
  getClinicDate,
  groupEncountersByClinicDay,
  removeEncounterClinicDate,
  setClinicDate,
} from "@/lib/clinic-date";
import {
  cloneSeedEncounters,
  DEMO_SEED_LETTER_BUNDLES,
} from "@/lib/demo/seed-encounters";

type Tab = "context" | "plan" | "letter";
type MobilePanel = "list" | "main" | "chat";

const PRODUCTION_TABS: { id: Tab; label: string }[] = [
  { id: "context", label: "1. Clinic Prep" },
  { id: "plan", label: "2. Plan" },
  { id: "letter", label: "3. Letter" },
];

const DEMO_TABS: { id: Tab; label: string }[] = [
  { id: "context", label: "1. Clinic Prep" },
  { id: "plan", label: "2. Consultation" },
  { id: "letter", label: "3. Letter" },
];

const DEBOUNCE_MS = 1000;
const MOBILE_MQ = "(max-width: 768px)";

export type ContextImage = {
  id: string;
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  base64: string;
  name: string;
};

function isAbortError(e: unknown): boolean {
  return (
    (e instanceof DOMException && e.name === "AbortError") ||
    (e instanceof Error && e.name === "AbortError")
  );
}

function parseApiErrorBody(text: string): string {
  if (text.includes("Inactivity Timeout")) {
    return "Connection timed out while generating the letter. Redeploy with the latest update (streaming keepalive) and try again.";
  }
  try {
    const j = JSON.parse(text) as { error?: string; errorMessage?: string };
    if (j.error) return j.error;
    if (j.errorMessage === "An unknown error has occurred") {
      return "Server timed out generating the letter (Netlify functions default to 10s). Redeploy after pulling the latest timeout fix, or run locally with npm run dev.";
    }
    if (j.errorMessage) return j.errorMessage;
  } catch {
    /* not JSON */
  }
  return text;
}

type LetterApiResult = {
  letter: string;
  investigationRequestLines: { investigation: string; requestLine: string }[];
  referralParagraph: string | null;
  emailDraft: string | null;
};

async function readNdjsonLetter(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): Promise<LetterApiResult> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    signal.throwIfAborted();
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = JSON.parse(line) as { e: string; d?: unknown };
      if (msg.e === "err") throw new Error(String(msg.d ?? "Letter failed"));
      if (msg.e === "ok") return msg.d as LetterApiResult;
    }
  }
  throw new Error("Letter stream ended without a result");
}

async function postLetter(
  url: string,
  body: unknown,
  signal: AbortSignal,
): Promise<LetterApiResult> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok || !r.body) throw new Error(parseApiErrorBody(await r.text()));
  return readNdjsonLetter(r.body, signal);
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  if (!r.ok) throw new Error(parseApiErrorBody(await r.text()));
  return r.json() as Promise<T>;
}

async function fileToImagePart(
  file: File,
): Promise<{ mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; base64: string }> {
  const dataUrl = await new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = () => rej(new Error("read failed"));
    fr.readAsDataURL(file);
  });
  const m = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/i);
  if (!m) throw new Error("File is not a supported image");
  const mediaType = m[1].toLowerCase() as
    | "image/jpeg"
    | "image/png"
    | "image/gif"
    | "image/webp";
  if (
    mediaType !== "image/jpeg" &&
    mediaType !== "image/png" &&
    mediaType !== "image/gif" &&
    mediaType !== "image/webp"
  ) {
    throw new Error("Use JPEG, PNG, GIF, or WebP");
  }
  return { mediaType, base64: m[2] };
}

function listLabels(row: EncounterRow) {
  const id = row.mrn.trim() || row.nhs.trim();
  return {
    name: row.name.trim() || "Untitled",
    mrn: id || "—",
  };
}

function rowMatchesSearch(row: EncounterRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [row.name, row.mrn, row.nhs, row.initials, row.problem]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function ocrPasteSnackMessage(received: number, done: number, queued: number): string {
  const countLabel = received === 1 ? "1 screenshot received" : `${received} screenshots received`;
  if (queued === 0) return countLabel;
  const reading = done + 1;
  const waiting = queued - 1;
  const progress =
    received === 1
      ? "reading…"
      : `reading ${reading} of ${received}${waiting > 0 ? ` (${waiting} waiting)` : ""}`;
  return `${countLabel} · ${progress}`;
}

function initialDemoState(): {
  list: EncounterRow[];
  selectedId: string | null;
  draft: EncounterRow | null;
} {
  const list = cloneSeedEncounters();
  const first = list[0] ?? null;
  return {
    list,
    selectedId: first?.pageId ?? null,
    draft: first ? { ...first } : null,
  };
}

export function ClinicApp({ demoMode = false }: { demoMode?: boolean }) {
  const demoInit = demoMode ? initialDemoState() : null;
  const aiApi = demoMode ? "/api/demo/ai" : "/api/ai";

  const [list, setList] = useState<EncounterRow[]>(() => demoInit?.list ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => demoInit?.selectedId ?? null,
  );
  const [draft, setDraft] = useState<EncounterRow | null>(() => demoInit?.draft ?? null);
  const [tab, setTab] = useState<Tab>("context");
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [contextImages, setContextImages] = useState<ContextImage[]>([]);
  const jobAbortRef = useRef<AbortController | null>(null);
  const ocrPasteQueueRef = useRef<File[]>([]);
  const ocrPasteRunningRef = useRef(false);
  const ocrPasteAbortRef = useRef<AbortController | null>(null);
  const ocrPasteReceivedRef = useRef(0);
  const ocrPasteDoneRef = useRef(0);
  /** Latest patient context while OCR queue runs (avoids stale closure between pastes). */
  const patientContextOcrRef = useRef("");
  const imageStore = useRef(new Map<string, ContextImage[]>());
  const [chatInput, setChatInput] = useState("");
  const [chatStream, setChatStream] = useState("");
  const ctxRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSave = useRef<Partial<EncounterRow>>({});
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const letterBundleByPage = useRef(new Map<string, LetterBundle>());
  const [letterBundleV, setLetterBundleV] = useState(0);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("list");
  const [isMobile, setIsMobile] = useState(false);
  const [clinicDate, setClinicDateState] = useState("");
  const [listKey, setListKey] = useState(0);
  const [encounterSearch, setEncounterSearch] = useState("");
  const [chatOpen, setChatOpen] = useState(() => !demoMode);

  useEffect(() => {
    setClinicDateState(getClinicDate());
  }, []);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MQ);
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const loadList = useCallback(async () => {
    const r = await fetch("/api/encounters");
    if (!r.ok) throw new Error(await r.text());
    const rows = (await r.json()) as EncounterRow[];
    setList(rows);
    return rows;
  }, []);

  useEffect(() => {
    if (!demoMode) return;
    for (const [id, bundle] of Object.entries(DEMO_SEED_LETTER_BUNDLES)) {
      letterBundleByPage.current.set(id, bundle);
    }
    setLetterBundleV((x) => x + 1);
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) return;
    loadList().catch((e) => setError(String(e.message)));
  }, [loadList, demoMode]);

  useEffect(() => {
    chatScrollRef.current?.scrollTo({
      top: chatScrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [draft?.aiChat, chatStream]);

  useEffect(() => {
    patientContextOcrRef.current = draft?.patientContext ?? "";
  }, [draft?.patientContext]);

  const beginJob = useCallback((message: string) => {
    jobAbortRef.current?.abort();
    const ac = new AbortController();
    jobAbortRef.current = ac;
    setSnack(message);
    return ac;
  }, []);

  const setJobMessage = useCallback((message: string) => {
    setSnack(message);
  }, []);

  const endJob = useCallback(() => {
    jobAbortRef.current = null;
    setSnack(null);
  }, []);

  const stopJob = useCallback(() => {
    jobAbortRef.current?.abort();
    jobAbortRef.current = null;
    ocrPasteAbortRef.current?.abort();
    ocrPasteAbortRef.current = null;
    ocrPasteQueueRef.current = [];
    ocrPasteReceivedRef.current = 0;
    ocrPasteDoneRef.current = 0;
    setSnack(null);
  }, []);

  const selectEncounter = useCallback(async (pageId: string) => {
    setError(null);
    ocrPasteAbortRef.current?.abort();
    ocrPasteQueueRef.current = [];
    ocrPasteReceivedRef.current = 0;
    ocrPasteDoneRef.current = 0;
    if (selectedId && selectedId !== pageId) {
      imageStore.current.set(selectedId, contextImages);
    }
    setSelectedId(pageId);
    setContextImages(imageStore.current.get(pageId) ?? []);
    if (window.matchMedia(MOBILE_MQ).matches) setMobilePanel("main");

    if (demoMode) {
      const row = list.find((x) => x.pageId === pageId);
      if (!row) return;
      setDraft({ ...row });
      if (row.clinicDate) setClinicDateState(row.clinicDate);
      setLetterBundleV((x) => x + 1);
      return;
    }

    const r = await fetch(`/api/encounters/${pageId}`);
    if (!r.ok) {
      setError(await r.text());
      return;
    }
    const row = (await r.json()) as EncounterRow;
    setDraft(row);
    if (row.clinicDate) setClinicDateState(row.clinicDate);
    setLetterBundleV((x) => x + 1);
  }, [selectedId, contextImages, demoMode, list]);

  const addImagesFromFiles = useCallback(
    async (files: File[]) => {
      if (!selectedId || files.length === 0) return;
      const toAdd: ContextImage[] = [];
      for (const f of files) {
        if (!f.type.startsWith("image/")) continue;
        try {
          const part = await fileToImagePart(f);
          toAdd.push({
            id: crypto.randomUUID(),
            ...part,
            name: f.name || "Pasted image",
          });
        } catch {
          /* skip */
        }
      }
      if (toAdd.length === 0) return;
      setContextImages((prev) => {
        const next = [...prev, ...toAdd];
        imageStore.current.set(selectedId, next);
        return next;
      });
    },
    [selectedId],
  );

  const removeContextImage = (id: string) => {
    if (!selectedId) return;
    setContextImages((prev) => {
      const next = prev.filter((x) => x.id !== id);
      imageStore.current.set(selectedId, next);
      return next;
    });
  };

  const flushSave = useCallback(async () => {
    const patch = { ...pendingSave.current };
    pendingSave.current = {};
    if (!selectedId || Object.keys(patch).length === 0) return;

    if (demoMode) {
      setDraft((prev) => (prev && prev.pageId === selectedId ? { ...prev, ...patch } : prev));
      setList((prev) =>
        prev.map((x) => {
          if (x.pageId !== selectedId) return x;
          const next = { ...x, ...patch };
          return {
            ...next,
            name: (patch.name as string | undefined) ?? x.name,
            mrn: (patch.mrn as string | undefined) ?? x.mrn,
            nhs: (patch.nhs as string | undefined) ?? x.nhs,
          };
        }),
      );
      return;
    }

    const sent = { ...patch };
    try {
      const body: Record<string, string> = {};
      const saveKeys: (keyof EncounterRow)[] = [
        "name",
        "initials",
        "mrn",
        "nhs",
        "dob",
        "problem",
        "diagnoses",
        "operations",
        "background",
        "consultType",
        "clinicDate",
        "patientContext",
        "contextOcr",
        "assessmentPlan",
        "consultNotes",
        "clinicLetter",
        "aiChat",
      ];
      for (const k of saveKeys) {
        if (patch[k] !== undefined) body[k] = patch[k] as string;
      }
      if (Object.keys(body).length === 0) return;

      const r = await fetch(`/api/encounters/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(await r.text());
      const updated = (await r.json()) as EncounterRow;
      setDraft((prev) => {
        if (!prev || prev.pageId !== updated.pageId) return updated;
        const merged: EncounterRow = { ...updated };
        for (const k of Object.keys(sent) as (keyof EncounterRow)[]) {
          if (k === "pageId") continue;
          const beforeSend = sent[k];
          if (beforeSend === undefined) continue;
          const current = prev[k];
          if (current !== beforeSend) {
            (merged as Record<string, unknown>)[k] = current as string;
          }
        }
        return merged;
      });
      setList((prev) =>
        prev.map((x) =>
          x.pageId === updated.pageId
            ? {
                ...x,
                name: updated.name,
                mrn: updated.mrn,
                nhs: updated.nhs,
              }
            : x,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    }
  }, [selectedId, demoMode]);

  const queueSave = useCallback(
    (patch: Partial<EncounterRow>) => {
      pendingSave.current = { ...pendingSave.current, ...patch };
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void flushSave(), DEBOUNCE_MS);
    },
    [flushSave],
  );

  const updateDraft = (partial: Partial<EncounterRow>) => {
    setDraft((d) => (d ? { ...d, ...partial } : d));
    queueSave(partial);
  };

  const drainOcrPasteQueue = useCallback(async () => {
    if (ocrPasteRunningRef.current) return;
    ocrPasteRunningRef.current = true;
    const ac = new AbortController();
    ocrPasteAbortRef.current = ac;

    try {
      while (ocrPasteQueueRef.current.length > 0) {
        if (ac.signal.aborted) break;
        const queued = ocrPasteQueueRef.current.length;
        setSnack(
          ocrPasteSnackMessage(ocrPasteReceivedRef.current, ocrPasteDoneRef.current, queued),
        );
        const f = ocrPasteQueueRef.current.shift()!;
        try {
          const part = await fileToImagePart(f);
          const { text } = await postJson<{ text: string }>(`${aiApi}/transcribe-image`, {
            mediaType: part.mediaType,
            base64: part.base64,
            clinicDate: clinicDate || getClinicDate(),
          });
          if (ac.signal.aborted) break;
          const patientContext = appendScreenshotTranscript(patientContextOcrRef.current, text);
          patientContextOcrRef.current = patientContext;
          updateDraft({ patientContext });
          ocrPasteDoneRef.current += 1;
        } catch (e) {
          if (isAbortError(e)) break;
          setError(
            e instanceof Error
              ? `Could not read screenshot (${f.name || "image"}): ${e.message}`
              : "OCR failed",
          );
        }
      }
    } finally {
      ocrPasteRunningRef.current = false;
      ocrPasteAbortRef.current = null;
      if (ocrPasteQueueRef.current.length === 0) {
        ocrPasteReceivedRef.current = 0;
        ocrPasteDoneRef.current = 0;
        if (!jobAbortRef.current) {
          setSnack(null);
        }
      }
    }
  }, [clinicDate, aiApi]);

  const enqueueOcrPaste = useCallback(
    (files: File[]) => {
      if (!draft) return;
      const imageFiles = files.filter((f) => f.type.startsWith("image/"));
      if (imageFiles.length === 0) return;
      setError(null);
      ocrPasteQueueRef.current.push(...imageFiles);
      ocrPasteReceivedRef.current += imageFiles.length;
      setSnack(
        ocrPasteSnackMessage(
          ocrPasteReceivedRef.current,
          ocrPasteDoneRef.current,
          ocrPasteQueueRef.current.length,
        ),
      );
      void drainOcrPasteQueue();
    },
    [draft, drainOcrPasteQueue],
  );

  const patchPatientSummary = useCallback(
    (patch: Partial<PatientSummary>) => {
      if (!draft) return;
      const base = rowToPatientSummary(draft);
      let next: PatientSummary = { ...base, ...patch };
      if (patch.name !== undefined && patch.initials === undefined) {
        next = { ...next, initials: deriveInitials(next.name) };
      }
      const ref = draft.clinicDate
        ? new Date(`${draft.clinicDate}T12:00:00`)
        : new Date();
      const a = ageFromDob(next.dob, ref);
      if (a) next = { ...next, age: a };
      const fields = patientSummaryToRowFields(next);
      const title = next.name.trim() || encounterListTitle(next);
      updateDraft({ ...fields, name: title });
    },
    [draft],
  );

  const newEncounter = async () => {
    setError(null);

    if (demoMode) {
      const id = `demo-${Date.now()}`;
      const row: EncounterRow = {
        pageId: id,
        createdTime: new Date().toISOString(),
        name: "New encounter",
        initials: "",
        mrn: "",
        nhs: "",
        dob: "",
        problem: "",
        diagnoses: "",
        operations: "",
        background: "",
        consultType: "Clinic",
        clinicDate: clinicDate || getClinicDate(),
        patientContext: "",
        contextOcr: "",
        assessmentPlan: "",
        consultNotes: "",
        clinicLetter: "",
        aiChat: "",
      };
      setList((prev) => [row, ...prev]);
      setListKey((k) => k + 1);
      setSelectedId(id);
      setDraft(row);
      setTab("context");
      if (window.matchMedia(MOBILE_MQ).matches) setMobilePanel("main");
      return;
    }

    const ac = beginJob("Creating encounter…");
    try {
      const row = await postJson<EncounterRow>(
        "/api/encounters",
        {
          title: "New encounter",
          clinicDate: clinicDate || getClinicDate(),
        },
        ac.signal,
      );
      await loadList();
      setListKey((k) => k + 1);
      await selectEncounter(row.pageId);
      setTab("context");
      if (window.matchMedia(MOBILE_MQ).matches) setMobilePanel("main");
    } catch (e) {
      if (!isAbortError(e)) setError(e instanceof Error ? e.message : "Create failed");
    } finally {
      endJob();
    }
  };

  const executePlanRequest = async (
    pageId: string,
    patientContext: string,
    signal: AbortSignal,
    encounter?: EncounterRow,
  ) => {
    const clinicDateArg = clinicDate || getClinicDate();
    const { plan } = await postJson<{ plan: string }>(
      `${aiApi}/plan`,
      demoMode
        ? {
            encounter: encounter!,
            patientContext,
            images: [],
            clinicDate: clinicDateArg,
          }
        : { pageId, patientContext, images: [], clinicDate: clinicDateArg },
      signal,
    );
    setDraft((d) => (d && d.pageId === pageId ? { ...d, assessmentPlan: plan } : d));
    if (demoMode) {
      setList((prev) =>
        prev.map((x) => (x.pageId === pageId ? { ...x, assessmentPlan: plan } : x)),
      );
    }
  };

  const processContext = async () => {
    if (!draft || !selectedId) return;
    setError(null);
    const ac = beginJob(demoMode ? "Building summary…" : "Processing context…");
    try {
      let ctx = draft.patientContext;
      const imgs = demoMode ? [] : [...contextImages];

      if (imgs.length > 0) {
        setJobMessage(
          imgs.length === 1
            ? "Reading screenshot…"
            : `Reading ${imgs.length} screenshots…`,
        );
        for (let i = 0; i < imgs.length; i++) {
          ac.signal.throwIfAborted();
          const img = imgs[i]!;
          const { text } = await postJson<{ text: string }>(
            `${aiApi}/transcribe-image`,
            {
              mediaType: img.mediaType,
              base64: img.base64,
              clinicDate: clinicDate || getClinicDate(),
            },
            ac.signal,
          );
          ctx = appendScreenshotTranscript(ctx, text);
        }
        updateDraft({ patientContext: ctx });
        setContextImages([]);
        imageStore.current.set(selectedId, []);
      }

      if (!ctx.trim() && imgs.length === 0) {
        setError(
          demoMode
            ? "Add context text, then build summary."
            : "Add text and/or paste screenshots, then Process context.",
        );
        return;
      }

      ac.signal.throwIfAborted();
      setJobMessage(
        demoMode ? "Building case summary…" : "Extracting diagnosis, operations & background…",
      );
      const { encounter } = await postJson<{ encounter: EncounterRow }>(
        `${aiApi}/process-context`,
        demoMode
          ? {
              encounter: draft,
              patientContext: ctx,
              images: [],
              clinicDate: clinicDate || getClinicDate(),
            }
          : {
              pageId: selectedId,
              patientContext: ctx,
              images: [],
              clinicDate: clinicDate || getClinicDate(),
            },
        ac.signal,
      );
      setDraft(encounter);
      if (encounter.clinicDate) setClinicDateState(encounter.clinicDate);
      ctx = encounter.patientContext || ctx;
      if (demoMode) {
        setList((prev) =>
          prev.map((x) => (x.pageId === encounter.pageId ? encounter : x)),
        );
        setListKey((k) => k + 1);
      } else {
        await loadList();
        setListKey((k) => k + 1);
      }

      if (demoMode) {
        setTab("plan");
        return;
      }

      ac.signal.throwIfAborted();
      setJobMessage("Generating assessment plan…");
      await executePlanRequest(selectedId, ctx, ac.signal, encounter);
      setTab("plan");
    } catch (e) {
      if (!isAbortError(e)) {
        setError(e instanceof Error ? e.message : "Process context failed");
      }
    } finally {
      endJob();
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError("Could not copy — check browser clipboard permission.");
    }
  };

  const copyMarkdown = async (markdown: string) => {
    try {
      await copyMarkdownToClipboard(markdown);
    } catch {
      setError("Could not copy — check browser clipboard permission.");
    }
  };

  const organiseConsultNotes = async () => {
    if (!draft || !selectedId) return;
    setError(null);
    const ac = beginJob("Organising notes…");
    try {
      const data = await postJson<{ notes: string; encounter: EncounterRow }>(
        `${aiApi}/organise-notes`,
        demoMode
          ? { encounter: draft, consultNotes: draft.consultNotes }
          : { pageId: selectedId, consultNotes: draft.consultNotes },
        ac.signal,
      );
      setDraft(data.encounter);
      if (demoMode) {
        setList((prev) =>
          prev.map((x) => (x.pageId === data.encounter.pageId ? data.encounter : x)),
        );
      }
    } catch (e) {
      if (!isAbortError(e)) setError(e instanceof Error ? e.message : "Organise failed");
    } finally {
      endJob();
    }
  };

  const runLetter = async (opts?: { goToLetterTab?: boolean }) => {
    if (!draft || !selectedId) return;
    setError(null);
    const ac = beginJob("Generating letter…");
    try {
      const data = await postLetter(
        `${aiApi}/letter`,
        demoMode
          ? {
              encounter: draft,
              consultNotes: draft.consultNotes,
              consultType: draft.consultType,
              images: [],
            }
          : {
              pageId: selectedId,
              patientContext: draft.patientContext,
              consultNotes: draft.consultNotes,
              assessmentPlan: draft.assessmentPlan,
              consultType: draft.consultType,
              images: [],
              clinicDate: clinicDate || getClinicDate(),
            },
        ac.signal,
      );
      const bundle: LetterBundle = {
        clinicLetter: data.letter,
        investigationRequestLines: data.investigationRequestLines ?? [],
        referralParagraph: data.referralParagraph,
        emailDraft: data.emailDraft,
      };
      letterBundleByPage.current.set(selectedId, bundle);
      setLetterBundleV((x) => x + 1);
      setDraft((d) => (d ? { ...d, clinicLetter: data.letter } : d));
      if (demoMode) {
        setList((prev) =>
          prev.map((x) =>
            x.pageId === selectedId ? { ...x, clinicLetter: data.letter } : x,
          ),
        );
      }
      if (opts?.goToLetterTab) setTab("letter");
    } catch (e) {
      if (!isAbortError(e)) setError(e instanceof Error ? e.message : "Letter failed");
    } finally {
      endJob();
    }
  };

  const sendChat = async () => {
    if (!draft || !selectedId || !chatInput.trim()) return;
    setError(null);
    const ac = beginJob("Assistant replying…");
    setChatStream("");
    const msg = chatInput.trim();
    setChatInput("");
    const priorChat = draft.aiChat;
    try {
      const r = await fetch(`${aiApi}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          demoMode
            ? {
                encounter: draft,
                message: msg,
                aiChat: draft.aiChat,
                images: [],
                clinicDate: clinicDate || getClinicDate(),
              }
            : {
                pageId: selectedId,
                message: msg,
                aiChat: draft.aiChat,
                images: [],
                clinicDate: clinicDate || getClinicDate(),
              },
        ),
        signal: ac.signal,
      });
      if (!r.ok || !r.body) throw new Error(await r.text());

      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        ac.signal.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setChatStream(acc);
      }

      if (demoMode) {
        const userLine = `User: ${msg}`;
        const asstLine = `Assistant: ${acc}`;
        const nextChat =
          priorChat.trim().length > 0
            ? `${priorChat.trim()}\n\n${userLine}\n${asstLine}`
            : `${userLine}\n${asstLine}`;
        setDraft((d) => (d ? { ...d, aiChat: nextChat } : d));
        setList((prev) =>
          prev.map((x) => (x.pageId === selectedId ? { ...x, aiChat: nextChat } : x)),
        );
      } else {
        const nr = await fetch(`/api/encounters/${selectedId}`, { signal: ac.signal });
        if (nr.ok) {
          const row = (await nr.json()) as EncounterRow;
          setDraft(row);
        }
      }
      setChatStream("");
    } catch (e) {
      if (!isAbortError(e)) setError(e instanceof Error ? e.message : "Chat failed");
    } finally {
      endJob();
    }
  };

  const patient = draft ? rowToPatientSummary(draft) : rowToPatientSummary({
    name: "",
    initials: "",
    mrn: "",
    nhs: "",
    dob: "",
    problem: "",
    diagnoses: "",
    operations: "",
    background: "",
    clinicDate: "",
  });
  const showList = !isMobile || mobilePanel === "list";
  const showMain = !isMobile || mobilePanel === "main";
  const showChat = !isMobile || mobilePanel === "chat";
  const chatMessages = draft ? parseChatMessages(draft.aiChat) : [];
  void letterBundleV;
  const letterBundle = selectedId ? letterBundleByPage.current.get(selectedId) ?? null : null;
  void listKey;
  const encounterGroups = groupEncountersByClinicDay(list)
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => rowMatchesSearch(row, encounterSearch)),
    }))
    .filter((group) => group.rows.length > 0);

  const deleteEncounter = async (pageId: string) => {
    const confirmMsg = demoMode
      ? "Remove this session? (Demo data is not saved — refresh restores sample cases.)"
      : "Delete this encounter? It will be archived in Notion.";
    if (!window.confirm(confirmMsg)) return;
    setError(null);

    if (demoMode) {
      removeEncounterClinicDate(pageId);
      imageStore.current.delete(pageId);
      letterBundleByPage.current.delete(pageId);
      setList((prev) => prev.filter((x) => x.pageId !== pageId));
      if (selectedId === pageId) {
        setSelectedId(null);
        setDraft(null);
        setContextImages([]);
      }
      setListKey((k) => k + 1);
      return;
    }

    const ac = beginJob("Deleting encounter…");
    try {
      const r = await fetch(`/api/encounters/${pageId}`, {
        method: "DELETE",
        signal: ac.signal,
      });
      if (!r.ok) throw new Error(await r.text());
      removeEncounterClinicDate(pageId);
      imageStore.current.delete(pageId);
      letterBundleByPage.current.delete(pageId);
      if (selectedId === pageId) {
        setSelectedId(null);
        setDraft(null);
        setContextImages([]);
      }
      await loadList();
      setListKey((k) => k + 1);
    } catch (e) {
      if (!isAbortError(e)) setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      endJob();
    }
  };

  const workflowTabs = demoMode ? DEMO_TABS : PRODUCTION_TABS;
  const chatHidden = demoMode;

  return (
    <div
      className={`layout-3col${isMobile ? " layout-mobile" : ""}${chatHidden || !chatOpen ? " chat-collapsed" : ""}`}
    >
      <aside className={`col-left${showList ? " mobile-active" : ""}`}>
        <div className="row-actions">
          <button type="button" onClick={newEncounter}>
            New encounter
          </button>
          {!demoMode ? (
            <button
              type="button"
              className="btn-toolbar"
              onClick={() => void signOutEverywhere().then(() => window.location.assign("/login"))}
            >
              Sign out
            </button>
          ) : null}
        </div>
        <label className="encounter-search-label" htmlFor="encounter-search">
          Search
        </label>
        <input
          id="encounter-search"
          type="search"
          className="encounter-search"
          placeholder="Name, MRN, NHS…"
          value={encounterSearch}
          onChange={(e) => setEncounterSearch(e.target.value)}
          autoComplete="off"
        />
        {encounterGroups.length === 0 ? (
          <p className="meta encounter-search-empty">
            {encounterSearch.trim() ? "No matching encounters." : "No encounters yet."}
          </p>
        ) : null}
        {encounterGroups.map((group, gi) => (
          <div key={group.day} className="encounter-day-group">
            {gi > 0 ? <div className="encounter-day-divider" role="separator" /> : null}
            <div className="encounter-day-label">{formatClinicDayHeading(group.day)}</div>
            {group.rows.map((row) => {
              const { name, mrn } = listLabels(row);
              return (
                <div
                  key={row.pageId}
                  className={`encounter-row${selectedId === row.pageId ? " selected" : ""}`}
                >
                  <button
                    type="button"
                    className="encounter-item"
                    onClick={() => void selectEncounter(row.pageId)}
                  >
                    {name}
                    <div className="meta">MRN/NHS {mrn}</div>
                  </button>
                  <button
                    type="button"
                    className="encounter-delete"
                    aria-label={`Delete ${name}`}
                    title="Delete encounter"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteEncounter(row.pageId);
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path
                        d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </aside>

      <div
        className={`col-center-wrap${showMain ? " mobile-active" : ""}${chatHidden || !chatOpen ? " chat-collapsed-wrap" : ""}`}
      >
        {!isMobile && !chatHidden ? (
          <button
            type="button"
            className="chat-panel-toggle"
            onClick={() => setChatOpen((o) => !o)}
            aria-expanded={chatOpen}
            aria-label={chatOpen ? "Hide assistant panel" : "Show assistant panel"}
            title={chatOpen ? "Hide assistant" : "Show assistant"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              {chatOpen ? (
                <>
                  <path
                    d="M14 8l4 4-4 4M10 16l-4-4 4-4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              ) : (
                <>
                  <path
                    d="M10 8l-4 4 4 4M14 16l4-4-4-4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              )}
            </svg>
          </button>
        ) : null}
        <div className={`col-center${showMain ? " mobile-active" : ""}`}>
        {error ? (
          <p className="err" style={{ padding: "0.5rem 1rem", margin: 0 }}>
            {error}
          </p>
        ) : null}
        {!draft ? (
          <div className="col-center-scroll">
            <p className="meta">Select an encounter or create a new one.</p>
          </div>
        ) : (
          <>
            <PatientBar summary={patient} onPatch={patchPatientSummary} />

            <ClinicalBrief
              summary={patient}
              onPatch={patchPatientSummary}
              onCopyBrief={(text) => void copyToClipboard(text)}
            />

            <div className="col-center-scroll">
              <div className="encounter-meta-row">
                <div className="encounter-meta-field">
                  <label htmlFor="clinic-date">Clinic date</label>
                  <input
                    id="clinic-date"
                    type="date"
                    className="field-control"
                    value={draft.clinicDate || clinicDate}
                    onChange={(e) => {
                      const iso = e.target.value;
                      setClinicDateState(iso);
                      setClinicDate(iso);
                      updateDraft({ clinicDate: iso });
                    }}
                  />
                </div>
                <div className="encounter-meta-field">
                  <label htmlFor="enc-type">Consult type</label>
                  <select
                    id="enc-type"
                    className="field-control"
                    value={draft.consultType}
                    onChange={(e) =>
                      updateDraft({
                        consultType: e.target.value as EncounterRow["consultType"],
                      })
                    }
                  >
                    <option value="Clinic">Clinic</option>
                    <option value="Telephone">Telephone</option>
                  </select>
                </div>
              </div>

              <div className="tabs">
                {workflowTabs.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={tab === id ? "active" : ""}
                    onClick={() => setTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "context" ? (
                <section>
                  <label htmlFor="ctx">{demoMode ? "Context" : "Patient context"}</label>
                  <textarea
                    id="ctx"
                    ref={ctxRef}
                    value={draft.patientContext}
                    onChange={(e) => updateDraft({ patientContext: e.target.value })}
                    placeholder={
                      demoMode
                        ? "Type referral letters, clinic notes, and background…"
                        : "Paste letters and clinic text. Paste screenshots while focused — OCR is appended here as --- Screenshot --- blocks you can edit."
                    }
                    {...(demoMode
                      ? {}
                      : {
                          onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
                            const items = e.clipboardData?.items;
                            if (!items?.length) return;
                            const imageFiles: File[] = [];
                            for (let i = 0; i < items.length; i++) {
                              const it = items[i];
                              if (it.kind === "file" && it.type.startsWith("image/")) {
                                const f = it.getAsFile();
                                if (f) imageFiles.push(f);
                              }
                            }
                            if (imageFiles.length === 0) return;
                            e.preventDefault();
                            void enqueueOcrPaste(imageFiles);
                          },
                        })}
                    style={{ minHeight: "220px" }}
                  />
                  <div className="row-actions" style={{ marginTop: "0.75rem" }}>
                    <button type="button" onClick={() => void processContext()}>
                      {demoMode ? "Build summary" : "Process context"}
                    </button>
                  </div>
                </section>
              ) : null}

              {tab === "plan" ? (
                <section>
                  {!demoMode ? (
                    <>
                      <label>Assessment plan</label>
                      <div className="markdown-panel">
                        <MarkdownView markdown={draft.assessmentPlan} />
                      </div>
                    </>
                  ) : null}
                  <div className={demoMode ? undefined : "plan-notes-divider"}>
                    <AmbientDictation
                      key={selectedId}
                      consultNotes={draft.consultNotes}
                      onNotesChange={(consultNotes) => updateDraft({ consultNotes })}
                      onOrganiseNotes={organiseConsultNotes}
                      transcribeUrl={`${aiApi}/transcribe-audio`}
                      showOrganise={!demoMode}
                      idleRecordLabel={demoMode ? "Use Ambient Dictation" : undefined}
                    />
                    <label htmlFor="plan-notes">
                      {demoMode ? "Consultation Notes" : "Consult notes"}
                    </label>
                    <textarea
                      id="plan-notes"
                      value={draft.consultNotes}
                      onChange={(e) => updateDraft({ consultNotes: e.target.value })}
                      placeholder={
                        demoMode
                          ? "Dictate or type examination findings, impression, and plan…"
                          : "Ambient dictation appends here, or type bullets / findings…"
                      }
                      style={{ minHeight: "200px" }}
                    />
                  </div>
                  <div className="row-actions" style={{ marginTop: "1rem" }}>
                    <button type="button" onClick={() => void runLetter({ goToLetterTab: true })}>
                      Generate letter
                    </button>
                  </div>
                </section>
              ) : null}

              {tab === "letter" ? (
                <section>
                  <div className="row-actions">
                    <button type="button" onClick={() => void runLetter()}>
                      Regenerate letter
                    </button>
                  </div>
                  <label>{demoMode ? "Clinic Letter" : "Clinic letter"}</label>
                  <div className="markdown-panel" style={{ maxHeight: "min(50vh, 480px)" }}>
                    <MarkdownView markdown={draft.clinicLetter} />
                  </div>
                  <div className="toolbar-row">
                    <button
                      type="button"
                      className="btn-toolbar"
                      onClick={() => void copyMarkdown(draft.clinicLetter)}
                    >
                      Copy clinic letter
                    </button>
                  </div>

                  {letterBundle?.investigationRequestLines.length ? (
                    <div className="letter-extras-block">
                      <h3 className="letter-extras-title">Investigation request lines</h3>
                      {letterBundle.investigationRequestLines.map((row, i) => (
                        <div key={i} className="letter-extra-row">
                          <div className="letter-extra-label">{row.investigation || "Investigation"}</div>
                          <pre className="letter-extra-pre">{row.requestLine}</pre>
                          <div className="letter-extra-meta">
                            {row.requestLine.length} chars
                            <button
                              type="button"
                              className="secondary"
                              style={{ marginLeft: "0.5rem" }}
                              onClick={() => void copyToClipboard(row.requestLine)}
                            >
                              Copy line
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {letterBundle?.referralParagraph ? (
                    <div className="letter-extras-block">
                      <h3 className="letter-extras-title">Referral request paragraph</h3>
                      <div className="markdown-panel">
                        <MarkdownView markdown={letterBundle.referralParagraph} />
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => void copyMarkdown(letterBundle.referralParagraph!)}
                        >
                          Copy referral paragraph
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {letterBundle?.emailDraft ? (
                    <div className="letter-extras-block">
                      <h3 className="letter-extras-title">Email draft</h3>
                      <pre className="letter-extra-pre letter-email-pre">{letterBundle.emailDraft}</pre>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => void copyToClipboard(letterBundle.emailDraft!)}
                        >
                          Copy email
                        </button>
                      </div>
                    </div>
                  ) : null}

                </section>
              ) : null}
            </div>
          </>
        )}
        </div>
      </div>

      {!chatHidden ? (
      <aside
        className={`col-chat${showChat ? " mobile-active" : ""}${!isMobile && !chatOpen ? " chat-collapsed-panel" : ""}`}
      >
        <div className="chat-header">Assistant</div>
        {!draft ? (
          <p className="meta" style={{ padding: "1rem" }}>
            Select an encounter to chat.
          </p>
        ) : (
          <div className="chat-body">
            <div className="chat-scroll" ref={chatScrollRef}>
              {chatMessages.map((m, i) => (
                <div key={i} className={`chat-bubble ${m.role}`}>
                  <MarkdownView markdown={m.text} className="chat-markdown" omitIfEmpty />
                </div>
              ))}
              {chatStream.trim() ? (
                <div className="chat-bubble assistant streaming">
                  <MarkdownView markdown={chatStream} className="chat-markdown" />
                </div>
              ) : null}
            </div>
            <div className="chat-input-wrap">
              <textarea
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message… (Enter to send)"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendChat();
                  }
                }}
              />
              <div className="chat-input-actions">
                <button type="button" className="secondary" onClick={() => void sendChat()}>
                  Send
                </button>
              </div>
              <p className="meta chat-input-hint">
                {demoMode
                  ? "Shift+Enter for newline. Chat is kept in memory only until you refresh."
                  : "Shift+Enter for newline. Chat is saved to Notion."}
              </p>
            </div>
          </div>
        )}
      </aside>
      ) : null}

      {isMobile ? (
        <nav className="mobile-nav" aria-label="Main navigation">
          <button
            type="button"
            className={mobilePanel === "list" ? "active" : ""}
            onClick={() => setMobilePanel("list")}
          >
            Encounters
          </button>
          <button
            type="button"
            className={mobilePanel === "main" ? "active" : ""}
            onClick={() => setMobilePanel("main")}
            disabled={!draft}
          >
            Case
          </button>
          {!chatHidden ? (
            <button
              type="button"
              className={mobilePanel === "chat" ? "active" : ""}
              onClick={() => setMobilePanel("chat")}
              disabled={!draft}
            >
              Chat
            </button>
          ) : null}
        </nav>
      ) : null}

      {snack ? <Snackbar message={snack} onStop={stopJob} /> : null}
    </div>
  );
}
