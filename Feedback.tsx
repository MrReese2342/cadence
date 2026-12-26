import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { tr } from "./i18n";

const key = "cadence-sound";
let enabled = true;
try {
  enabled = localStorage.getItem(key) !== "off";
} catch {
  /* session only */
}
let audio: AudioContext | undefined;
const taps = {
  pick: [440, 680, 0.08],
  release: [410, 230, 0.07],
  next: [560, 780, 0.12],
  saved: [490, 960, 0.18],
};
export function feedback(kind: keyof typeof taps) {
  if (!enabled || typeof AudioContext === "undefined") return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const now = audio.currentTime,
      tone = audio.createOscillator(),
      gain = audio.createGain();
    const [start, end, length] = taps[kind];
    tone.frequency.setValueAtTime(start, now);
    tone.frequency.exponentialRampToValueAtTime(end, now + length);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.016, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    tone.connect(gain).connect(audio.destination);
    tone.start(now);
    tone.stop(now + length);
  } catch {
    /* Audio may be disabled by the browser. */
  }
}

export function SoundToggle({ label = false }: { label?: boolean }) {
  const [on, set] = useState(enabled);
  if (typeof AudioContext === "undefined") return null;
  return (
    <button
      type="button"
      className="setup-sound"
      aria-label={tr("Sound effects")}
      aria-pressed={on}
      title={tr(on ? "Mute sounds" : "Enable soft sounds")}
      onClick={() => {
        enabled = !on;
        set(enabled);
        try {
          localStorage.setItem(key, enabled ? "on" : "off");
        } catch {
          /* session only */
        }
        feedback("pick");
      }}
    >
      {on ? <Volume2 size={17} /> : <VolumeX size={17} />}
      {label && tr("Sound effects")}
    </button>
  );
}
