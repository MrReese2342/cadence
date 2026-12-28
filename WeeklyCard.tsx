import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Check,
} from "lucide-react";
import { date, monday, shift, type Data } from "./model";
import { tr, fmt, locale } from "./i18n";
import { iconSource, trackerArt } from "./Overview";
import { feedback } from "./Feedback";
import { palettes, renderWeek } from "./weeklyArt";
import "./weekly.css";

export default function WeeklyCard({
  day,
  today,
  trackers,
  entries,
}: Data & { day: string; today: string }) {
  const [week, setWeek] = useState(() => monday(day));
  const [title, setTitle] = useState("");
  const [theme, setTheme] = useState(0);
  const [story, setStory] = useState(false);
  const [bars, setBars] = useState(true);
  const [error, setError] = useState(false);
  const end = shift(week, 6) > today ? today : shift(week, 6);
  const range = new Intl.DateTimeFormat(locale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatRange(date(week), date(end));
  const rows = useMemo(() => {
    const dates = Array.from({ length: 7 }, (_, i) => shift(week, i));
    const byTracker = new Map(
      trackers.map((t) => [t.id, Array<number>(7).fill(0)]),
    );
    for (const entry of entries) {
      if (entry.date < week || entry.date > end) continue;
      const days = byTracker.get(entry.tracker);
      if (days) days[dates.indexOf(entry.date)] += entry.value;
    }
    return trackers
      .map((tracker) => {
        const days = byTracker.get(tracker.id)!;
        return { tracker, days, total: days.reduce((a, b) => a + b, 0) };
      })
      .filter((r) => r.total > 0);
  }, [trackers, entries, week, end]);
  const [chosen, setChosen] = useState<string[]>();
  const selection = useMemo(
    () =>
      chosen
        ? rows.filter((r) => chosen.includes(r.tracker.id))
        : rows.slice(0, 4),
    [rows, chosen],
  );
  const headline = title.trim() || tr("My week");
  // Tie the downloadable file to the exact preview to avoid exporting a stale selection.
  const design = useMemo(
    () => ({ selection, headline, range, theme, story, bars }),
    [selection, headline, range, theme, story, bars],
  );
  const [output, setOutput] = useState<{
    design: typeof design;
    file: File;
    url: string;
  }>();
  useEffect(() => {
    let canceled = false,
      url = "";
    setError(false);
    if (!selection.length) return;
    renderWeek(selection, headline, range, theme, story, bars)
      .then((canvas) => {
        if (canceled) return;
        canvas.toBlob((blob) => {
          if (canceled) return;
          if (!blob) {
            setError(true);
            return;
          }
          const file = new File([blob], "Cadence-" + week + ".png", {
            type: "image/png",
          });
          url = URL.createObjectURL(file);
          setOutput({ design, file, url });
        }, "image/png");
      })
      .catch(() => {
        if (!canceled) setError(true);
      });
    return () => {
      canceled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [design, week, selection, headline, range, theme, story, bars]);
  const ready = output?.design === design ? output : undefined;
  function changeWeek(offset: number) {
    setWeek(shift(week, offset));
  }
  return (
    <div className="weekly-maker">
      <div className="week-controls">
        <div className="row week-nav">
          <button title={tr("Previous week")} onClick={() => changeWeek(-7)}>
            <ChevronLeft size={18} />
          </button>
          <span aria-live="polite">{range}</span>
          <button
            title={tr("Next week")}
            disabled={end === today}
            onClick={() => changeWeek(7)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <label>
          {tr("Card title")}
          <input
            maxLength={32}
            placeholder={tr("My week")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="week-options">
          {palettes.map((p, i) => (
            <button
              key={p.name}
              aria-pressed={i === theme}
              onClick={() => {
                setTheme(i);
                feedback("pick");
              }}
            >
              <span
                style={{
                  background:
                    "linear-gradient(140deg," +
                    p.sky +
                    "," +
                    p.mid +
                    "," +
                    p.haze +
                    ")",
                }}
              />
              {tr(p.name)}
            </button>
          ))}
        </div>
        <div className="week-options">
          {[false, true].map((s) => (
            <button
              key={String(s)}
              aria-pressed={story === s}
              onClick={() => setStory(s)}
            >
              {s ? tr("Story · 9:16") : tr("Post · 4:5")}
            </button>
          ))}
        </div>
        {rows.length > 0 && (
          <>
            <div className="row">
              {tr("Highlights")}
              <span>{selection.length} / 4</span>
            </div>
            <div className="week-choices">
              {rows.map(({ tracker: t, total }) => {
                const ids = selection.map((r) => r.tracker.id);
                const active = ids.includes(t.id);
                return (
                  <button
                    key={t.id}
                    aria-pressed={active}
                    disabled={!active && selection.length >= 4}
                    onClick={() => {
                      setChosen(
                        active
                          ? ids.filter((id) => id !== t.id)
                          : [...ids, t.id],
                      );
                      feedback(active ? "release" : "pick");
                    }}
                  >
                    <img
                      width="26"
                      height="26"
                      src={iconSource(trackerArt(t))}
                      alt=""
                    />
                    <span>{t.name}</span>
                    <small>
                      {fmt(total)} {t.unit}
                    </small>
                    <span className="week-tick">
                      {active && <Check size={14} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <label className="week-bars">
              <input
                type="checkbox"
                checked={bars}
                onChange={() => setBars(!bars)}
              />
              {tr("Show daily bars (Mon–Sun)")}
            </label>
          </>
        )}
      </div>
      <div className="week-result">
        <div className="week-preview">
          {ready ? (
            <img
              src={ready.url}
              alt={
                headline +
                " · " +
                range +
                " · " +
                selection
                  .map(
                    (r) =>
                      r.tracker.name +
                      " " +
                      fmt(r.total) +
                      " " +
                      r.tracker.unit,
                  )
                  .join(", ")
              }
            />
          ) : (
            <p>
              {tr(
                !rows.length
                  ? "No entries this week. Try another week."
                  : !selection.length
                    ? "Choose up to four highlights."
                    : error
                      ? "Could not create the card."
                      : "Preparing card…",
              )}
            </p>
          )}
        </div>
        <div className="week-options">
          <button
            className="primary"
            disabled={!ready}
            onClick={() => {
              if (!ready) return;
              const link = document.createElement("a");
              link.href = ready.url;
              link.download = ready.file.name;
              link.click();
              feedback("saved");
            }}
          >
            <Download size={18} />
            {tr("Download PNG")}
          </button>
          {ready && navigator.canShare?.({ files: [ready.file] }) && (
            <button
              onClick={async () => {
                try {
                  await navigator.share({ files: [ready.file] });
                } catch (e) {
                  if (!(e instanceof DOMException && e.name === "AbortError"))
                    setError(true);
                }
              }}
            >
              <Share2 size={17} />
              {tr("Share")}
            </button>
          )}
        </div>
        <small>
          {tr(
            error && ready
              ? "Sharing failed. Download the PNG instead."
              : "Only the preview is shared. Nothing is posted automatically.",
          )}
        </small>
      </div>
    </div>
  );
}
