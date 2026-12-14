import type { Metadata } from "next";
import "@fontsource/noto-sans-sinhala/400.css";
import "@fontsource/noto-sans-sinhala/700.css";
import "@fontsource/noto-serif-sinhala/400.css";
import "@fontsource/noto-serif-sinhala/700.css";
import "@fontsource/abhaya-libre/400.css";
import "@fontsource/abhaya-libre/700.css";
import "@fontsource/noto-sans-tamil/400.css";
import "@fontsource/noto-sans-tamil/700.css";
import "@fontsource/noto-serif-tamil/400.css";
import "@fontsource/noto-serif-tamil/700.css";
import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/700.css";
import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/700.css";
import "./globals.css";
import { I18nProvider } from "@/lib/client/i18n";

export const metadata: Metadata = {
  title: "AI Smart Document Reader",
  description: "Read, correct, rewrite, edit, convert and export Sinhala, Tamil and English documents.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Sinhala is the default language; the client switches lang when the user changes it.
    <html lang="si" className="h-full antialiased">
      <body className="min-h-full">
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
