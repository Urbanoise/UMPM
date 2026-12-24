"use client";

import { useEffect } from "react";
import { useLang, type Lang, type StrKey } from "@/lib/i18n";
import { applyTheme, useTheme, type ThemeChoice } from "@/lib/theme";

export function LangToggle() {
  const { lang, setLang } = useLang();
  const opts: { value: Lang; label: string }[] = [
    { value: "ka", label: "ქარ" },
    { value: "en", label: "ENG" },
  ];
  return (
    <div
      className="flex overflow-hidden rounded-lg border border-edge text-[16px]"
      role="group"
      aria-label="Language"
    >
      {opts.map((o) => (
        <button
          key={o.value}
          onClick={() => setLang(o.value)}
          aria-pressed={lang === o.value}
          className="px-2.5 py-1 font-medium"
          style={
            lang === o.value
              ? { background: "var(--accent)", color: "var(--on-accent)" }
              : { color: "var(--text-secondary)" }
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle() {
  const { t } = useLang();
  const { choice, theme, setTheme } = useTheme();

  // Mirror the resolved theme onto <html data-theme>, which is what globals.css
  // selects on. The buttons track `choice`, so "system" stays lit even though
  // the page is painted light or dark.
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const opts: { value: ThemeChoice; glyph: string; label: StrKey }[] = [
    { value: "system", glyph: "◐", label: "themeSystem" },
    { value: "light", glyph: "☀︎", label: "themeLight" },
    { value: "dark", glyph: "☾︎", label: "themeDark" },
  ];
  return (
    <div
      className="flex overflow-hidden rounded-lg border border-edge text-[16px]"
      role="group"
      aria-label={t("themeLabel")}
    >
      {opts.map((o) => (
        <button
          key={o.value}
          onClick={() => setTheme(o.value)}
          aria-pressed={choice === o.value}
          aria-label={t(o.label)}
          title={t(o.label)}
          className="px-2.5 py-1 leading-5 font-medium"
          style={
            choice === o.value
              ? { background: "var(--accent)", color: "var(--on-accent)" }
              : { color: "var(--text-secondary)" }
          }
        >
          {o.glyph}
        </button>
      ))}
    </div>
  );
}
