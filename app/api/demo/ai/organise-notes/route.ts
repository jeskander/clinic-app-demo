import { NextResponse } from "next/server";
import { requireDemoApi } from "@/lib/demo/guard";
import { mergeEncounter, requireEncounter } from "@/lib/demo/encounter";
import { getAnthropic, getModel } from "@/lib/claude";
import type { EncounterRow } from "@/lib/encounter-row";
import { ORGANISE_NOTES_SYSTEM, organiseNotesUserMessage } from "@/lib/prompts-organise";

type Body = {
  encounter: EncounterRow;
  consultNotes?: string;
};

export async function POST(req: Request) {
  const guardErr = requireDemoApi(req);
  if (guardErr) return guardErr;
  try {
    const body = (await req.json()) as Body;
    const encOrErr = requireEncounter(body);
    if (encOrErr instanceof NextResponse) return encOrErr;

    const raw = (body.consultNotes ?? encOrErr.consultNotes).trim();
    if (!raw) {
      return NextResponse.json({ error: "No consult notes to organise." }, { status: 400 });
    }

    const client = getAnthropic();
    const msg = await client.messages.create({
      model: getModel(),
      max_tokens: 4096,
      system: ORGANISE_NOTES_SYSTEM,
      messages: [
        {
          role: "user",
          content: organiseNotesUserMessage(raw),
        },
      ],
    });

    const notes = msg.content
      .filter((b) => b.type === "text")
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("\n")
      .trim();

    if (!notes) {
      return NextResponse.json({ error: "Model returned empty notes." }, { status: 422 });
    }

    const encounter = mergeEncounter(encOrErr, { consultNotes: notes });
    return NextResponse.json({ notes, encounter });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
