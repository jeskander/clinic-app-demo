import { NextResponse } from "next/server";
import { requireDemoApi } from "@/lib/demo/guard";
import { mergeEncounter, requireEncounter } from "@/lib/demo/encounter";
import { imagesFromBody } from "@/lib/demo/images";

export const maxDuration = 60;
import { clinicDateFromBody } from "@/lib/api-clinic-date";
import { extractPatientContext } from "@/lib/claude";
import {
  encounterListTitle,
  patientSummaryToRowFields,
} from "@/lib/encounter-row";
import type { EncounterRow } from "@/lib/encounter-row";
import {
  ageFromDob,
  deriveInitials,
  parsePatientSummaryStrict,
  stripJsonFence,
  type PatientSummary,
} from "@/lib/patient-summary";

type Body = {
  encounter: EncounterRow;
  patientContext?: string;
  images?: { mediaType: string; base64: string }[];
  clinicDate?: string;
};

export async function POST(req: Request) {
  const guardErr = requireDemoApi(req);
  if (guardErr) return guardErr;
  try {
    const body = (await req.json()) as Body;
    const encOrErr = requireEncounter(body);
    if (encOrErr instanceof NextResponse) return encOrErr;

    const patientContext =
      body.patientContext !== undefined ? body.patientContext : encOrErr.patientContext;
    const images = imagesFromBody(body.images);

    if (!patientContext.trim() && images.length === 0) {
      return NextResponse.json(
        { error: "Add text and/or paste at least one screenshot into context." },
        { status: 400 },
      );
    }

    const clinicDateIso = clinicDateFromBody(body);
    const raw = await extractPatientContext({
      patientContext,
      images,
      clinicDateIso,
    });
    const cleaned = stripJsonFence(raw);
    const parsedBase = parsePatientSummaryStrict(cleaned);
    if (!parsedBase) {
      return NextResponse.json(
        { error: "Model did not return valid JSON. Try again or shorten context." },
        { status: 422 },
      );
    }
    let parsed: PatientSummary = parsedBase;

    if (!parsed.initials.trim() && parsed.name.trim()) {
      parsed = { ...parsed, initials: deriveInitials(parsed.name) };
    }
    if (!parsed.age.trim() && parsed.dob.trim()) {
      const ref = new Date(`${clinicDateIso}T12:00:00`);
      const a = ageFromDob(parsed.dob, ref);
      if (a) parsed = { ...parsed, age: a };
    }

    const title = parsed.name.trim() || encounterListTitle(parsed);

    const encounter = mergeEncounter(encOrErr, {
      ...patientSummaryToRowFields(parsed),
      name: title,
      patientContext,
      contextOcr: "",
      clinicDate: clinicDateIso,
    });

    return NextResponse.json({ summary: parsed, encounter });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
