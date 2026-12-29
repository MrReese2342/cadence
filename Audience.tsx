import { useState } from "react";
import { Copy, Globe2, Check } from "lucide-react";
import { sources, type Source, type TrafficRow } from "./traffic";

function counts(rows: TrafficRow[], key: "source" | "label") {
  const values = new Map<string, number>();
  for (const row of rows)
    values.set(row[key], (values.get(row[key]) ?? 0) + row.views);
  return Array.from(values).sort((a, b) => b[1] - a[1]);
}
const format = (n: number) => n.toLocaleString("fr-FR");
function share(n: number, total: number) {
  return (n / total).toLocaleString("fr-FR", {
    style: "percent",
    maximumFractionDigits: 1,
  });
}

function Links() {
  const [copied, setCopied] = useState("");
  const [fallback, setFallback] = useState("");
  async function copy(source: string) {
    const url = "https://webcadence.app/?utm_source=" + source;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(source);
      setFallback("");
    } catch {
      setCopied("");
      setFallback(url);
    }
  }
  return (
    <details className="traffic-links">
      <summary>Liens de partage</summary>
      <p>
        Utilise ces liens pour reconnaître la source même si l’application
        masque le site d’origine.
      </p>
      <div>
        {(["linkedin", "tiktok", "portfolio"] as const).map((s) => (
          <button type="button" key={s} onClick={() => copy(s)}>
            {copied === s ? <Check size={16} /> : <Copy size={16} />}
            {sources[s]}
          </button>
        ))}
      </div>
      {fallback ? (
        <input
          aria-label="Lien à copier"
          readOnly
          value={fallback}
          onFocus={(e) => e.target.select()}
        />
      ) : (
        copied && (
          <p role="status">Lien copié pour {sources[copied as Source]}.</p>
        )
      )}
    </details>
  );
}

export function Traffic({
  rows,
  today,
}: {
  rows: TrafficRow[];
  today: string;
}) {
  const [range, setRange] = useState(7);
  const [selected, select] = useState("");
  const [metric, setMetric] = useState<TrafficRow["metric"]>("device");
  const start = new Date(Date.parse(today) - (range - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
  const recent = rows.filter((r) => r.day >= start);
  // Each view contributes once per dimension. Use just one for totals.
  const bySource = counts(
    recent.filter((r) => r.metric === "device"),
    "source",
  );
  const total = bySource.reduce((sum, [, n]) => sum + n, 0);
  const filter = bySource.some(([s]) => s === selected) ? selected : "";
  const filtered = recent.filter((r) => !filter || r.source === filter);
  const values = counts(
    filtered.filter((r) => r.metric === metric),
    "label",
  );
  const subtotal = values.reduce((sum, [, n]) => sum + n, 0);
  const hours = counts(
    filtered.filter((r) => r.metric === "hour"),
    "label",
  );
  const peak = hours[0]?.[1] ?? 0;
  const hourly = new Map(hours);
  return (
    <section className="traffic">
      <div className="admin-bar">
        <h2>
          <Globe2 size={22} /> Origine des visites
        </h2>
        <select
          aria-label="Période des visites"
          value={range}
          onChange={(e) => {
            setRange(Number(e.target.value));
            select("");
          }}
        >
          <option value="1">Aujourd’hui</option>
          <option value="7">7 jours</option>
          <option value="30">30 jours</option>
        </select>
      </div>
      {!total ? (
        <p>
          Les premières vues mesurées apparaîtront ici. Les visites antérieures
          à l’activation du suivi restent dans les totaux généraux.
        </p>
      ) : (
        <>
          <div className="traffic-grid">
            <div>
              <h3>
                {format(total)} {total === 1 ? "vue" : "vues"} de l’accueil
              </h3>
              <p>Choisis une source pour voir son audience.</p>
              {bySource.map(([s, n]) => (
                <button
                  className="source-row"
                  key={s}
                  aria-pressed={filter === s}
                  onClick={() => select(filter === s ? "" : s)}
                >
                  <span>{sources[s as Source]}</span>
                  <b>{format(n)}</b>
                  <small>{share(n, total)}</small>
                  <span className="meter-track">
                    <span style={{ width: (100 * n) / total + "%" }} />
                  </span>
                </button>
              ))}
            </div>
            <div>
              <div className="admin-bar">
                <h3>
                  {filter ? sources[filter as Source] : "Toutes les sources"}
                </h3>
                {filter && (
                  <button onClick={() => select("")}>Tout voir</button>
                )}
              </div>
              <div className="traffic-tabs">
                {(["device", "browser", "language"] as const).map((m, i) => (
                  <button
                    key={m}
                    aria-pressed={m === metric}
                    onClick={() => setMetric(m)}
                  >
                    {["Appareil", "Navigateur", "Langue"][i]}
                  </button>
                ))}
              </div>
              {values.map(([label, n]) => (
                <div key={label} className="traffic-value">
                  <span>{label}</span>
                  <b>{format(n)}</b>
                  <small>{share(n, subtotal)}</small>
                </div>
              ))}
              <h3>Heures de visite à Paris</h3>
              <div className="hours">
                {Array.from({ length: 24 }, (_, i) => {
                  const h = String(i).padStart(2, "0"),
                    n = hourly.get(h) ?? 0;
                  return (
                    <span
                      key={h}
                      title={h + " h · " + n + " vue(s)"}
                      style={{
                        height: n ? Math.max(6, (100 * n) / peak) + "%" : 2,
                        opacity: n ? 1 : 0.18,
                      }}
                    />
                  );
                })}
              </div>
              <div className="hour-labels">
                <span>0 h</span>
                <span>6 h</span>
                <span>12 h</span>
                <span>18 h</span>
                <span>23 h</span>
              </div>
              {peak > 0 && (
                <p>
                  Pic à {Number(hours[0][0])} h avec {format(peak)}{" "}
                  {peak === 1 ? "vue" : "vues"}.
                </p>
              )}
            </div>
          </div>
          <p>
            « Direct ou inconnu » inclut les liens sans source identifiable.
            Appareil, navigateur et langue sont estimés. Seules les vues depuis
            l’activation de cette analyse sont détaillées.
          </p>
        </>
      )}
      <Links />
    </section>
  );
}
