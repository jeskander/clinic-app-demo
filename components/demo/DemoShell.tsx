"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DemoBanner } from "@/components/demo/DemoBanner";

const ClinicApp = dynamic(
  () => import("@/components/ClinicApp").then((m) => ({ default: m.ClinicApp })),
  {
    ssr: false,
    loading: () => (
      <p style={{ padding: "1.25rem", color: "#8b9cb3", fontFamily: "system-ui, sans-serif" }}>
        Loading demo…
      </p>
    ),
  },
);

export function DemoShell() {
  const [resetKey, setResetKey] = useState(0);

  return (
    <>
      <DemoBanner onReset={() => setResetKey((k) => k + 1)} />
      <ClinicApp key={resetKey} demoMode />
    </>
  );
}
