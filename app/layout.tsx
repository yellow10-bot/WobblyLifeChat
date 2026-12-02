import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Chat",
  description: "Private chats with voice calls. Invite only.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
