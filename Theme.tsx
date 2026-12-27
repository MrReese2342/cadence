import { createContext, useContext, useState, type ReactNode } from "react";
import { Sun, Moon } from "lucide-react";
import { tr } from "./i18n";

const key = "cadence.theme";
const Theme = createContext({ light: false, toggle: () => {} });
export const useTheme = () => useContext(Theme);

function apply(light: boolean) {
  document.documentElement.dataset.theme = light ? "light" : "dark";
}
let initial = false;
try {
  initial = localStorage.getItem(key) === "light";
} catch {
  /* Storage is optional. */
}
apply(initial);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [light, setLight] = useState(initial);
  function toggle() {
    apply(!light);
    setLight(!light);
    try {
      localStorage.setItem(key, light ? "dark" : "light");
    } catch {
      /* Keep it for this visit. */
    }
  }
  return <Theme.Provider value={{ light, toggle }}>{children}</Theme.Provider>;
}

export function ThemeToggle({ label = false }: { label?: boolean }) {
  const { light, toggle } = useTheme();
  const title = tr(light ? "Switch to dark mode" : "Switch to light mode");
  const Icon = light ? Moon : Sun;
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      title={title}
      aria-label={title}
    >
      <Icon size={18} />
      {label && title}
    </button>
  );
}
