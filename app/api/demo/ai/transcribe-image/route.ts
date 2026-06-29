import { NextResponse } from "next/server";
import { requireDemoApi } from "@/lib/demo/guard";
import { transcribeContextImage, type ImagePart } from "@/lib/claude";

export const maxDuration = 60;

type Body = {
  mediaType: string;
  base64: string;
};

const allowedMedia = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export async function POST(req: Request) {
  const guardErr = requireDemoApi(req);
  if (guardErr) return guardErr;
  try {
    const body = (await req.json()) as Body;
    if (!body.base64?.trim()) {
      return NextResponse.json({ error: "base64 required" }, { status: 400 });
    }
    if (!allowedMedia.has(body.mediaType)) {
      return NextResponse.json({ error: "Unsupported image type" }, { status: 400 });
    }

    const image: ImagePart = {
      mediaType: body.mediaType as ImagePart["mediaType"],
      base64: body.base64,
    };

    const text = await transcribeContextImage(image);
    if (!text) {
      return NextResponse.json(
        { error: "No text could be read from the image." },
        { status: 422 },
      );
    }

    return NextResponse.json({ text });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
