import i18n from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import fr from "./fr";
import { templates, type Tracker } from "./model";

const languages = { en: "English", fr: "Français" };
const storageKey = "cadence.language";
function detect() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && Object.hasOwn(languages, saved)) return saved;
  } catch {
    /* Storage is optional in private windows. */
  }
  return (
    navigator.languages
      .map((value) => value.split("-")[0])
      .find((code) => Object.hasOwn(languages, code)) ?? "en"
  );
}

// English phrases double as fallback keys. Never interpret punctuation as key paths.
void i18n.use(initReactI18next).init({
  resources: { en: { translation: {} }, fr: { translation: fr } },
  lng: detect(),
  fallbackLng: "en",
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
});
export const tr = (key: string, values: Record<string, string | number> = {}) =>
  i18n.t(key, { ...values, defaultValue: key });
export const locale = () => i18n.language;
function updateDocument() {
  document.documentElement.lang = locale();
  document.documentElement.dir = i18n.dir();
  document.title = "Cadence · " + tr("Personal tracker");
}
updateDocument();
i18n.on("languageChanged", updateDocument);

export function LanguagePicker() {
  useTranslation();
  return (
    <label className="language-picker">
      <Languages size={17} aria-hidden="true" />
      <select
        aria-label={tr("Language")}
        value={locale()}
        onChange={(event) => {
          const code = event.target.value;
          void i18n.changeLanguage(code);
          try {
            localStorage.setItem(storageKey, code);
          } catch {
            /* Use the selection for this visit. */
          }
        }}
      >
        {Object.entries(languages).map(([code, name]) => (
          <option key={code} lang={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export const fmt = (n: number) =>
  n.toLocaleString(locale(), { maximumFractionDigits: 4 });
export const period = (weekly: boolean, n: number) => {
  const singular = new Intl.PluralRules(locale()).select(n) === "one";
  return tr(weekly ? (singular ? "week" : "weeks") : singular ? "day" : "days");
};
// Only localize untouched built-in labels. User-defined trackers keep their own wording.
export function displayTracker(t: Tracker) {
  const base = templates.find((item) => item.id === t.id);
  if (!base || t.name !== base.name) return t;
  return {
    ...t,
    name: tr(t.name),
    unit: t.unit === base.unit ? tr(t.unit) : t.unit,
  };
}
