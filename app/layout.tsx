import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "India Renewable Atlas",
  description: "Explore official Indian solar, wind, hydro and biomass data.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">{children}</body>
    </html>
  );
}
