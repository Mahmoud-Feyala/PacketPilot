import type { Metadata } from "next";
import "./globals.css";
import "./landing-polish.css";
import "./workspace-polish.css";

export const metadata: Metadata = {
  title: "NetAI Studio — AI Cisco Packet Tracer Workbench",
  description:
    "Design, configure, validate and export Cisco Packet Tracer labs with an AI network engineer.",
};

const themeScript = `
try {
  var theme = localStorage.getItem("packetpilot-theme");
  if (theme === "light" || theme === "dark") {
    document.documentElement.dataset.theme = theme;
  }
} catch (error) {}
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
