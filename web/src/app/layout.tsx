import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hamelo Studio — AI-Powered Choir Rehearsal",
  description:
    "Helping every singer find their voice through artificial intelligence. Intelligent pitch analysis, rhythm coaching, and personalized vocal guidance.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stage-dark antialiased">
        <Navbar />
        <main className="pt-16 md:pt-16">{children}</main>
      </body>
    </html>
  );
}
