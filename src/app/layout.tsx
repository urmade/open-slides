import type { Metadata } from "next";
import "./globals.css";
import "./workspace.css";
import "./editor.css";

export const metadata: Metadata = {
  title: {
    default: "Grok Slides",
    template: "%s · Grok Slides",
  },
  description: "Turn complex ideas into clear, editable presentations.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
