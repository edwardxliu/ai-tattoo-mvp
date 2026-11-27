import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MUSEEN | The Personal Tattoo Journal",
  description: "Discover the symbol behind your story.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
