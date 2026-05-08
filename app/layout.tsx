import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Decimation Energy Calculator",
  description:
    "How much energy you keep when decimating an N-cycle RF pulse at a given carrier frequency.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
