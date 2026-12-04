import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReliefOps AI — Operations Control Center",
  description: "A clear operational picture for flood relief teams.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
