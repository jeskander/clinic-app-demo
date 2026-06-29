import type { EncounterRow } from "@/lib/encounter-row";
import type { LetterBundle } from "@/lib/letter-bundle";
import { londonIsoToday } from "@/lib/clinic-date";

const today = londonIsoToday();

/** Synthetic demo patients — not real people or records. */
export const DEMO_SEED_ENCOUNTERS: EncounterRow[] = [
  {
    pageId: "demo-seed-1",
    createdTime: `${today}T09:12:00.000Z`,
    name: "Sarah Chen | 4829103",
    initials: "SC",
    mrn: "4829103",
    nhs: "",
    dob: "1987-04-14",
    problem: "Right knee instability post ACL reconstruction",
    diagnoses: "1. ACL graft laxity\n2. Patellofemoral crepitus",
    operations: "1. ACL reconstruction (2021)\n2. Partial medial meniscectomy (2019)",
    background: "Office worker\nNon-smoker\nRegular gym prior to injury",
    consultType: "Clinic",
    clinicDate: today,
    patientContext:
      "Referred from GP with ongoing giving-way episodes 18 months post ACLR. Physio plateaued at 6 months. No locking. Mild effusion after long walks. MRI report: graft continuity maintained, mild increased signal at femoral tunnel, small joint effusion.",
    contextOcr: "",
    assessmentPlan: "",
    consultNotes:
      "ROM 0–135°. Lachman 1+ with firm endpoint. Anterior drawer negative. McMurray negative. Mild patellofemoral grind. Quads activation good.",
    clinicLetter: `Dear Dr Morrison,

Thank you for referring Ms Sarah Chen, born 14/04/1987.

**Problem:** Right knee instability following ACL reconstruction in 2021.

**History:** She reports recurrent giving-way episodes over the past 6 months despite structured physiotherapy. Symptoms are provoked by pivoting movements and long walks. No true locking or severe swelling.

**Examination:** Range of movement 0–135 degrees. Lachman test grade 1 with firm endpoint. Anterior drawer test negative. No meniscal irritability signs. Mild patellofemoral crepitus.

**Impression:** Functional instability post ACL reconstruction with likely contribution from deconditioning and patellofemoral overload rather than graft failure.

**Plan:** I have arranged sport-specific physiotherapy and advised a graduated return-to-run programme. We will review in clinic in 8 weeks. I will discuss imaging at MDT if symptoms persist.

Yours sincerely,`,
    aiChat: "",
  },
  {
    pageId: "demo-seed-2",
    createdTime: `${today}T10:45:00.000Z`,
    name: "James Okonkwo | 7712044",
    initials: "JO",
    mrn: "7712044",
    nhs: "",
    dob: "1962-11-03",
    problem: "Left hip osteoarthritis — listing for arthroplasty",
    diagnoses: "1. Primary hip OA, left\n2. Hypertension (controlled)",
    operations: "1. None orthopaedic",
    background: "Retired teacher\nBMI 31\nUses walking stick outdoors",
    consultType: "Clinic",
    clinicDate: today,
    patientContext:
      "Pre-op assessment. Oxford Hip Score 19/48. Night pain affecting sleep 4 nights per week.",
    contextOcr: "",
    assessmentPlan: "",
    consultNotes: "",
    clinicLetter: "",
    aiChat: "",
  },
  {
    pageId: "demo-seed-3",
    createdTime: `${today}T11:30:00.000Z`,
    name: "Emma Walsh | 3390182",
    initials: "EW",
    mrn: "3390182",
    nhs: "",
    dob: "1995-08-22",
    problem: "Telephone review — wound check post ORIF ankle",
    diagnoses: "1. Weber B ankle fracture, ORIF 3 weeks ago",
    operations: "1. ORIF lateral malleolus (3 weeks ago)",
    background: "No PMH of note\nNon-smoker",
    consultType: "Telephone",
    clinicDate: today,
    patientContext: "",
    contextOcr: "",
    assessmentPlan: "",
    consultNotes: "",
    clinicLetter: "",
    aiChat: "",
  },
  {
    pageId: "demo-seed-4",
    createdTime: "2025-06-18T14:00:00.000Z",
    name: "Robert Singh | 5529011",
    initials: "RS",
    mrn: "5529011",
    nhs: "",
    dob: "1978-01-30",
    problem: "Chronic Achilles tendinopathy — failed conservative care",
    diagnoses: "1. Mid-portion Achilles tendinopathy",
    operations: "1. None",
    background: "Recreational runner\nTried eccentric programme 12 weeks",
    consultType: "Clinic",
    clinicDate: "2025-06-18",
    patientContext:
      "Completed Alfredson protocol without improvement. Ultrasound shows hypoechoic area 3cm above insertion.",
    contextOcr: "",
    assessmentPlan: "",
    consultNotes:
      "Tenderness 2–6cm above insertion. Single leg heel raise 8/15 painful.",
    clinicLetter: "",
    aiChat: "",
  },
];

export const DEMO_SEED_LETTER_BUNDLES: Record<string, LetterBundle> = {
  "demo-seed-1": {
    clinicLetter: DEMO_SEED_ENCOUNTERS[0].clinicLetter,
    investigationRequestLines: [
      {
        investigation: "MRI knee",
        requestLine:
          "MRI right knee — graft integrity and tunnel position, instability post ACLR",
      },
    ],
    referralParagraph:
      "I would be grateful if you could see this patient for sport-specific rehabilitation focusing on neuromuscular control and patellofemoral loading.",
    emailDraft:
      "Subject: Clinic outcome — Sarah Chen\n\nDear Sarah,\n\nThank you for attending today. As discussed, we will proceed with structured physiotherapy and review in 8 weeks.\n\nKind regards,",
  },
};

export function cloneSeedEncounters(): EncounterRow[] {
  return DEMO_SEED_ENCOUNTERS.map((row) => ({ ...row }));
}
