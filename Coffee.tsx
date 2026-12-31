import { ArrowUpRight, Coffee, X } from "lucide-react";
import { locale, tr } from "./i18n";
import "./Coffee.css";

// Only public profile links. Never load a third-party widget in the popup.
const url = "https://buymeacoffee.com/webcadence";

export function CoffeeLink({
  compact = false,
  onVisit,
}: {
  compact?: boolean;
  onVisit?: () => void;
}) {
  const label = locale() === "fr" ? "M’offrir un café" : "Buy me a coffee";
  return (
    <a
      className="coffee-link"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      aria-label={label}
      onClick={onVisit}
    >
      <Coffee size={18} aria-hidden />
      {!compact && (
        <>
          {label}
          <ArrowUpRight size={14} aria-hidden />
        </>
      )}
    </a>
  );
}

export function CoffeeInvite({ close }: { close: () => void }) {
  const fr = locale() === "fr";
  return (
    <aside className="coffee-invite">
      <div role="status">
        <b>{fr ? "Votre suivi est prêt !" : "Your tracker is ready!"}</b>
        <div>
          {fr
            ? "Cadence vous plaît ? Un café m’aide à financer l’hébergement."
            : "Enjoying Cadence? A coffee helps me cover hosting costs."}
        </div>
      </div>
      <CoffeeLink onVisit={close} />
      <button type="button" aria-label={tr("Close")} onClick={close}>
        <X size={17} />
      </button>
    </aside>
  );
}
