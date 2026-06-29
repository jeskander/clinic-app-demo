import { requireDemoApi } from "@/lib/demo/guard";
import { requireEncounter } from "@/lib/demo/encounter";
import { imagesFromBody } from "@/lib/demo/images";
import { generateLetterBundle } from "@/lib/claude";
import { mergeBriefListsIntoLetter } from "@/lib/letter-brief";
import type { EncounterRow } from "@/lib/encounter-row";
import { rowToPatientSummary } from "@/lib/encounter-row";
import { NextResponse } from "next/server";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Body = {
  encounter: EncounterRow;
  consultNotes?: string;
  consultType?: string;
  images?: { mediaType: string; base64: string }[];
};

const PING_MS = 2000;

function ndjsonLine(event: string, data?: unknown): string {
  return `${JSON.stringify({ e: event, d: data })}\n`;
}

export async function POST(req: Request) {
  const guardErr = requireDemoApi(req);
  if (guardErr) return guardErr;

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const encOrErr = requireEncounter(body);
  if (encOrErr instanceof NextResponse) return encOrErr;

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      const send = (event: string, data?: unknown) => {
        controller.enqueue(encoder.encode(ndjsonLine(event, data)));
      };

      send("ping");
      const ping = setInterval(() => send("ping"), PING_MS);

      try {
        const consultNotes = body.consultNotes ?? encOrErr.consultNotes;
        const consultType = body.consultType ?? encOrErr.consultType;
        const telephone = consultType === "Telephone";
        const brief = rowToPatientSummary(encOrErr);

        if (!consultNotes.trim()) {
          send("err", "Consult notes are empty — add bullets under the plan first.");
          return;
        }

        const images = imagesFromBody(body.images);
        const bundle = await generateLetterBundle({
          telephone,
          consultNotes,
          brief,
          images,
        });

        const clinicLetter = mergeBriefListsIntoLetter(bundle.clinicLetter, brief);

        send("ok", {
          letter: clinicLetter,
          investigationRequestLines: bundle.investigationRequestLines,
          referralParagraph: bundle.referralParagraph,
          emailDraft: bundle.emailDraft,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Unknown error";
        send("err", msg);
      } finally {
        clearInterval(ping);
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
