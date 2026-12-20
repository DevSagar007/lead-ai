import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lead AI",
  description: "AI-powered lead management",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            Lead AI
          </Link>
          <Link href="/leads/new" className="btn btn-primary">
            + New lead
          </Link>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
