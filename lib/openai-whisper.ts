import { WHISPER_TRANSCRIPTION_PROMPT } from "./prompts-whisper";

/** Transcribe audio via OpenAI Whisper (requires OPENAI_API_KEY). */

export function getOpenAiKey(): string {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "Missing OPENAI_API_KEY — add it to .env.local for ambient dictation (OpenAI Whisper).",
    );
  }
  return key;
}

export async function transcribeAudioBlob(
  blob: Blob,
  filename: string,
): Promise<string> {
  const key = getOpenAiKey();
  const form = new FormData();
  form.append("file", blob, filename);
  form.append("model", "whisper-1");
  form.append("language", "en");
  form.append("prompt", WHISPER_TRANSCRIPTION_PROMPT);

  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });

  if (!r.ok) {
    const raw = await r.text();
    let message = raw || `Whisper failed (${r.status})`;
    try {
      const j = JSON.parse(raw) as {
        error?: { message?: string; code?: string; type?: string };
      };
      const apiMsg = j.error?.message;
      if (apiMsg) message = apiMsg;
      if (j.error?.code === "invalid_issuer" || apiMsg?.includes("valid issuer")) {
        message =
          "OPENAI_API_KEY is invalid for api.openai.com — use a standard OpenAI API key (sk-… from platform.openai.com), not an Anthropic or Azure key. Check Netlify environment variables and redeploy.";
      }
    } catch {
      /* use raw body */
    }
    throw new Error(message);
  }

  const data = (await r.json()) as { text?: string };
  return (data.text ?? "").trim();
}
