import { NextResponse } from "next/server";
import type { EncounterRow } from "@/lib/encounter-row";

export function requireEncounter(body: {
  encounter?: EncounterRow;
}): EncounterRow | NextResponse {
  const enc = body.encounter;
  if (!enc?.pageId) {
    return NextResponse.json({ error: "encounter required" }, { status: 400 });
  }
  return enc;
}

export function mergeEncounter(
  enc: EncounterRow,
  patch: Partial<EncounterRow>,
): EncounterRow {
  return { ...enc, ...patch };
}
