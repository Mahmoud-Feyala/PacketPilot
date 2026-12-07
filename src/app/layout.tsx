import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PacketPilot — Packet Tracer workbench",
  description:
    "Design, deploy and verify Cisco Packet Tracer topologies from a local OpenCode agent.",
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
