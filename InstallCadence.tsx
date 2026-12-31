import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import { locale, tr } from "./i18n";
import "./install.css";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Capture eligibility before the session check or settings dialog mounts.
let pending: InstallEvent | undefined;
const standalone = matchMedia("(display-mode: standalone)");
let installed =
  standalone.matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  pending = event as InstallEvent;
});
window.addEventListener("appinstalled", () => {
  installed = true;
  pending = undefined;
});
if ("serviceWorker" in navigator && window.isSecureContext) {
  // Leave the notification worker at /admin independent.
  navigator.serviceWorker
    .register("/app-worker.js", { scope: "/app" })
    .catch(() => {
      console.warn("Cadence offline screen unavailable.");
    });
}

function instructions(fr: boolean) {
  const agent = navigator.userAgent;
  if (
    /iPad|iPhone|iPod/.test(agent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
    return fr
      ? [
          "Ouvrez Cadence dans Safari et touchez Partager.",
          "Choisissez Sur l’écran d’accueil.",
          "Activez Ouvrir comme app web si proposé, puis touchez Ajouter.",
        ]
      : [
          "Open Cadence in Safari and tap Share.",
          "Choose Add to Home Screen.",
          "Enable Open as Web App if offered, then tap Add.",
        ];
  if (/Android/.test(agent))
    return fr
      ? [
          "Ouvrez Cadence dans Chrome, puis touchez le menu ⋮.",
          "Choisissez Ajouter à l’écran d’accueil, puis Installer si proposé.",
        ]
      : [
          "Open Cadence in Chrome and tap the ⋮ menu.",
          "Choose Add to Home screen, then Install if offered.",
        ];
  if (/Safari/.test(agent) && !/Chrome|Chromium/.test(agent))
    return fr
      ? [
          "Dans Safari, ouvrez le menu Fichier.",
          "Choisissez Ajouter au Dock si disponible, puis Ajouter.",
        ]
      : [
          "In Safari, open the File menu.",
          "Choose Add to Dock if available, then Add.",
        ];
  return fr
    ? [
        "Ouvrez Cadence dans Chrome ou Edge.",
        "Si l’icône d’installation apparaît dans la barre d’adresse, cliquez dessus et confirmez.",
        "Si elle est absente, vérifiez si Cadence est déjà installée ou quittez la navigation privée.",
      ]
    : [
        "Open Cadence in Chrome or Edge.",
        "If the install icon appears in the address bar, select it and confirm.",
        "If it’s missing, check whether Cadence is already installed or switch out of private browsing.",
      ];
}

export function InstallCadence() {
  const [hidden, hide] = useState(installed);
  const [busy, setBusy] = useState(false);
  const help = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const done = () => hide(true);
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);
  if (hidden || !window.isSecureContext) return null;
  const fr = locale() === "fr";
  const label = fr ? "Installer Cadence" : "Install Cadence";
  async function install() {
    const event = pending;
    if (!event) return help.current?.showModal();
    pending = undefined;
    setBusy(true);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") {
        installed = true;
        hide(true);
      }
    } catch {
      help.current?.showModal();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="install-cadence"
        type="button"
        disabled={busy}
        onClick={install}
      >
        <Download size={17} aria-hidden />
        {label}
      </button>
      {createPortal(
        <dialog
          className="install-help"
          ref={help}
          onCancel={(event) => event.stopPropagation()}
          aria-labelledby="install-title"
        >
          <div className="row">
            <img src="/cadence-192.png" width={44} height={44} alt="" />
            <h2 id="install-title">{label}</h2>
            <button
              type="button"
              aria-label={tr("Close")}
              onClick={() => help.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <ol>
            {instructions(fr).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>
            {fr
              ? "Une connexion est nécessaire pour consulter et enregistrer vos progrès."
              : "You’ll need an internet connection to view and log your progress."}
          </p>
        </dialog>,
        document.body,
      )}
    </>
  );
}
