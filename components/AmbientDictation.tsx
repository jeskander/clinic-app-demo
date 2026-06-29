"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { extensionForMime, preferredRecorderMime } from "@/lib/audio-mime";

const CHUNK_MS = 12_000;

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function appendTranscript(existing: string, chunk: string): string {
  const t = chunk.trim();
  if (!t) return existing;
  const base = existing.trimEnd();
  return base ? `${base}\n${t}` : t;
}

type Props = {
  consultNotes: string;
  onNotesChange: (notes: string) => void;
  onOrganiseNotes: () => Promise<void>;
  disabled?: boolean;
  transcribeUrl?: string;
  showOrganise?: boolean;
  idleRecordLabel?: string;
};

export function AmbientDictation({
  consultNotes,
  onNotesChange,
  onOrganiseNotes,
  disabled,
  transcribeUrl = "/api/ai/transcribe-audio",
  showOrganise = true,
  idleRecordLabel = "Record",
}: Props) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [organising, setOrganising] = useState(false);
  const [busy, setBusy] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cycleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesRef = useRef(consultNotes);
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingActiveRef = useRef(false);
  const mimeRef = useRef("");

  useEffect(() => {
    notesRef.current = consultNotes;
  }, [consultNotes]);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const clearElapsedTimer = useCallback(() => {
    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    elapsedTimerRef.current = null;
  }, []);

  const clearCycleTimeout = useCallback(() => {
    if (cycleTimeoutRef.current) clearTimeout(cycleTimeoutRef.current);
    cycleTimeoutRef.current = null;
  }, []);

  const stopRecorder = useCallback(() => {
    clearCycleTimeout();
    const rec = recorderRef.current;
    if (rec && rec.state === "recording") rec.stop();
  }, [clearCycleTimeout]);

  const stopRecordingEngine = useCallback(
    (opts?: { flushMs?: number }) => {
      recordingActiveRef.current = false;
      clearCycleTimeout();
      stopRecorder();
      recorderRef.current = null;
      mimeRef.current = "";
      window.setTimeout(() => stopTracks(), opts?.flushMs ?? 300);
    },
    [clearCycleTimeout, stopRecorder, stopTracks],
  );

  useEffect(() => {
    return () => {
      clearElapsedTimer();
      stopRecordingEngine({ flushMs: 0 });
    };
  }, [clearElapsedTimer, stopRecordingEngine]);

  const uploadChunk = useCallback(
    (blob: Blob) => {
      if (blob.size < 800) return;
      setUploading((n) => n + 1);
      uploadQueueRef.current = uploadQueueRef.current
        .then(async () => {
          const mime = blob.type || mimeRef.current || "audio/webm";
          const form = new FormData();
          form.append("audio", blob, `chunk.${extensionForMime(mime)}`);
          const r = await fetch(transcribeUrl, { method: "POST", body: form });
          if (r.status === 422) return;
          if (!r.ok) {
            let msg = await r.text();
            try {
              const j = JSON.parse(msg) as { error?: string };
              if (j.error) msg = j.error;
            } catch {
              /* keep raw body */
            }
            throw new Error(msg || `Transcription failed (${r.status})`);
          }
          const { text } = (await r.json()) as { text: string };
          if (!text.trim()) return;
          const merged = appendTranscript(notesRef.current, text);
          notesRef.current = merged;
          onNotesChange(merged);
        })
        .catch((e) => {
          setError(e instanceof Error ? e.message : "Transcription failed");
        })
        .finally(() => {
          setUploading((n) => Math.max(0, n - 1));
        });
    },
    [onNotesChange, transcribeUrl],
  );

  const startRecorderCycle = useCallback(() => {
    const stream = streamRef.current;
    const mime = mimeRef.current;
    if (!stream || !mime || !recordingActiveRef.current) return;

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      if (chunks.length > 0) uploadChunk(new Blob(chunks, { type: mime }));
      recorderRef.current = null;
      if (recordingActiveRef.current) startRecorderCycle();
    };

    recorder.onerror = () => {
      setError("Recording failed — try again.");
    };

    recorder.start();
    cycleTimeoutRef.current = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, CHUNK_MS);
  }, [uploadChunk]);

  const startRecording = async () => {
    setError(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError("Microphone needs HTTPS or localhost.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone not available in this browser.");
      return;
    }

    const mime = preferredRecorderMime();
    if (!mime) {
      setError("Audio recording is not supported here.");
      return;
    }

    try {
      setBusy(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;
      mimeRef.current = mime;
      recordingActiveRef.current = true;
      startRecorderCycle();
      setRecording(true);
      setElapsed(0);
      elapsedTimerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Microphone access denied — allow mic in browser settings.",
      );
    } finally {
      setBusy(false);
    }
  };

  const stopRecording = async () => {
    setBusy(true);
    stopRecordingEngine();
    clearElapsedTimer();
    setRecording(false);
    try {
      await uploadQueueRef.current;
    } finally {
      setBusy(false);
    }
  };

  const toggleRecording = () => {
    if (recording) void stopRecording();
    else void startRecording();
  };

  const handleOrganise = async () => {
    if (!consultNotes.trim() && !notesRef.current.trim()) return;
    setOrganising(true);
    setError(null);
    try {
      await onOrganiseNotes();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not organise notes");
    } finally {
      setOrganising(false);
    }
  };

  const statusLabel = recording
    ? uploading > 0
      ? `${formatElapsed(elapsed)} · transcribing…`
      : formatElapsed(elapsed)
    : null;

  return (
    <div className="ambient-dictation ambient-dictation-minimal">
      <div className="ambient-dictation-bar">
        <button
          type="button"
          className={`ambient-record-btn${recording ? " is-recording" : ""}`}
          disabled={disabled || busy || organising}
          onClick={toggleRecording}
          aria-pressed={recording}
        >
          <span className="ambient-record-icon" aria-hidden>
            {recording ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 14a3 3 0 003-3V6a3 3 0 00-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 0014 0h-2zm-5 9a7 7 0 01-7-7h2a5 5 0 0010 0h2a7 7 0 01-7 7z" />
              </svg>
            )}
          </span>
          {busy && !recording ? "Starting…" : recording ? "Stop" : idleRecordLabel}
        </button>

        {statusLabel ? (
          <span className="ambient-dictation-status">
            {recording ? <span className="ambient-recording-dot" aria-hidden /> : null}
            {statusLabel}
          </span>
        ) : (
          <span className="ambient-dictation-status ambient-dictation-idle">
            Dictate into consult notes
          </span>
        )}

        {showOrganise ? (
        <button
          type="button"
          className="btn-toolbar"
          disabled={
            disabled || recording || organising || busy || !consultNotes.trim()
          }
          onClick={() => void handleOrganise()}
        >
          {organising ? "Organising…" : "Organise notes"}
        </button>
        ) : null}
      </div>

      {error ? <p className="err ambient-err">{error}</p> : null}
    </div>
  );
}
