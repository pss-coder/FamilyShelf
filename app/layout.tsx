//TODO: Replace favicon.ico
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Shelf",
  description: "Store family collecctions",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
