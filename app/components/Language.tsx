"use client";
import { createContext, useContext, useEffect, useState } from "react";
import translations from "./translations.json";
const phrases: Record<string, string[]> = translations;
const Language = createContext({
  lang: "en",
  change: (_value: string) => {
    void _value;
  },
});
export function Languages({
  children,
  initial,
}: {
  children: React.ReactNode;
  initial: string;
}) {
  const [lang, change] = useState(initial);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.cookie =
      "civic_language=" + lang + "; Path=/; Max-Age=31536000; SameSite=Lax";
  }, [lang]);
  return (
    <Language.Provider value={{ lang, change }}>{children}</Language.Provider>
  );
}
export function useLanguage() {
  const { lang } = useContext(Language);
  return (text: string) =>
    lang === "en"
      ? text
      : (phrases[text.trim()]?.[lang === "mr" ? 0 : 1] ?? text);
}
export function T({ text }: { text: string | number }) {
  const translate = useLanguage();
  return <>{translate(String(text))}</>;
}
export function LanguagePicker() {
  const { lang, change } = useContext(Language);
  return (
    <select
      className="lang"
      aria-label="Language / भाषा"
      value={lang}
      onChange={(e) => change(e.target.value)}
    >
      <option value="en">English</option>
      <option value="mr">मराठी</option>
      <option value="hi">हिन्दी</option>
    </select>
  );
}
