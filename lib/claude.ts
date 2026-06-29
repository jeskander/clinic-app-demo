import Anthropic from "@anthropic-ai/sdk";
import type { MessageStream } from "@anthropic-ai/sdk/lib/MessageStream";
import type { LetterBundle } from "@/lib/letter-bundle";
import type { PatientSummary } from "@/lib/patient-summary";
import { parseLetterBundle } from "@/lib/letter-bundle";
import { CHAT_SYSTEM, buildChatUserMessage } from "./prompts-chat";
import { encounterBlock } from "./prompts-encounter";
import { LETTER_SYSTEM, buildLetterUserMessage } from "./prompts-letter";
import { PLAN_SYSTEM, PLAN_USER_FALLBACK_NO_TEXT } from "./prompts-plan";
import { EXTRACT_CONTEXT_SYSTEM, extractContextUserMessage } from "./prompts-extract";
import {
  TRANSCRIBE_CONTEXT_IMAGE_SYSTEM,
  TRANSCRIBE_CONTEXT_IMAGE_USER,
} from "./prompts-ocr";
import { buildTemporalSystemSuffix } from "./temporal-context";

export function getAnthropic(): Anthropic {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Missing ANTHROPIC_API_KEY");
  return new Anthropic({ apiKey: key });
}

export function getModel(): string {
  return (
    process.env.ANTHROPIC_MODEL?.trim() ||
    "claude-sonnet-4-6"
  );
}

export type ImagePart = {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  base64: string;
};

export async function generatePlan(params: {
  patientContext: string;
  images: ImagePart[];
  clinicDateIso?: string;
}): Promise<string> {
  const client = getAnthropic();
  const model = getModel();

  const content: Anthropic.MessageCreateParams["messages"][0]["content"] = [];

  for (const img of params.images) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: img.mediaType,
        data: img.base64,
      },
    });
  }

  content.push({
    type: "text",
    text: params.patientContext.trim() || PLAN_USER_FALLBACK_NO_TEXT,
  });

  const msg = await client.messages.create({
    model,
    max_tokens: 2048,
    system: `${PLAN_SYSTEM}\n\n${buildTemporalSystemSuffix(params.clinicDateIso)}`,
    messages: [{ role: "user", content }],
  });

  return concatTextBlocks(msg.content);
}

export async function generateLetterBundle(params: {
  telephone: boolean;
  consultNotes: string;
  brief: PatientSummary;
  images: ImagePart[];
}): Promise<LetterBundle> {
  const client = getAnthropic();
  const model = getModel();
  const text = buildLetterUserMessage({
    telephone: params.telephone,
    consultNotes: params.consultNotes,
    brief: params.brief,
  });

  const content: Anthropic.MessageCreateParams["messages"][0]["content"] = [];
  for (const img of params.images) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: img.mediaType,
        data: img.base64,
      },
    });
  }
  content.push({ type: "text", text });

  const msg = await client.messages.create({
    model,
    max_tokens: 4096,
    system: LETTER_SYSTEM,
    messages: [{ role: "user", content }],
  });

  return parseLetterBundle(concatTextBlocks(msg.content));
}

/** Raw model text; caller strips markdown fences and parses JSON. */
export async function extractPatientContext(params: {
  patientContext: string;
  images: ImagePart[];
  clinicDateIso?: string;
}): Promise<string> {
  const client = getAnthropic();
  const model = getModel();
  const content: Anthropic.MessageCreateParams["messages"][0]["content"] = [];

  for (const img of params.images) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: img.mediaType,
        data: img.base64,
      },
    });
  }

  content.push({
    type: "text",
    text: extractContextUserMessage(params.patientContext),
  });

  const msg = await client.messages.create({
    model,
    max_tokens: 2048,
    system: `${EXTRACT_CONTEXT_SYSTEM}\n\n${buildTemporalSystemSuffix(params.clinicDateIso)}`,
    messages: [{ role: "user", content }],
  });

  return concatTextBlocks(msg.content);
}

export async function transcribeContextImage(image: ImagePart): Promise<string> {
  const client = getAnthropic();
  const model = getModel();

  const msg = await client.messages.create({
    model,
    max_tokens: 4096,
    system: TRANSCRIBE_CONTEXT_IMAGE_SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: image.mediaType,
              data: image.base64,
            },
          },
          { type: "text", text: TRANSCRIBE_CONTEXT_IMAGE_USER },
        ],
      },
    ],
  });

  return concatTextBlocks(msg.content).trim();
}

function concatTextBlocks(
  blocks: Anthropic.Messages.ContentBlock[],
): string {
  return blocks
    .filter((b): b is Anthropic.Messages.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

export function streamChatResponse(params: {
  encounter: Parameters<typeof encounterBlock>[0];
  priorChat: string;
  userMessage: string;
  images: ImagePart[];
  clinicDateIso?: string;
}): MessageStream {
  const client = getAnthropic();
  const model = getModel();
  const system = `${CHAT_SYSTEM}\n\n${buildTemporalSystemSuffix(params.clinicDateIso)}\n\n${encounterBlock(params.encounter)}`;
  const userContent = buildChatUserMessage(params.priorChat, params.userMessage);

  const content: Anthropic.MessageCreateParams["messages"][0]["content"] = [];
  for (const img of params.images) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: img.mediaType,
        data: img.base64,
      },
    });
  }
  content.push({ type: "text", text: userContent });

  return client.messages.stream({
    model,
    max_tokens: 4096,
    system,
    messages: [{ role: "user", content }],
  });
}
