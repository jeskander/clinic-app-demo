import { NextResponse } from "next/server";
import { requireDemoApi } from "@/lib/demo/guard";
import { extensionForMime } from "@/lib/audio-mime";
import { transcribeAudioBlob } from "@/lib/openai-whisper";

export async function POST(req: Request) {
  const guardErr = requireDemoApi(req);
  if (guardErr) return guardErr;
  try {
    const form = await req.formData();
    const file = form.get("audio");
    if (!file || !(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "audio file required" }, { status: 400 });
    }

    const mime = file.type || "audio/webm";
    const ext = extensionForMime(mime);
    const text = await transcribeAudioBlob(file, `chunk.${ext}`);

    if (!text) {
      return NextResponse.json({ error: "No speech detected in chunk." }, { status: 422 });
    }

    return NextResponse.json({ text });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
