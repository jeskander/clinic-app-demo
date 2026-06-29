import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clinic App — Demo",
  description:
    "Interactive clinic workflow demo with synthetic patients. Not for clinical use.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
