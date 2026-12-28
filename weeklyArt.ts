import { type Tracker } from "./model";
import { fmt, tr } from "./i18n";
import { iconSource, trackerArt } from "./Overview";

export type Highlight = { tracker: Tracker; days: number[]; total: number };
export const palettes = [
  {
    name: "Aurora",
    sky: "#071732",
    mid: "#107780",
    sun: "#bcffce",
    haze: "#68e8c2",
    base: "#051824",
  },
  {
    name: "Afterglow",
    sky: "#351939",
    mid: "#be5261",
    sun: "#fff8c6",
    haze: "#ffb35f",
    base: "#201125",
  },
  {
    name: "Moonrise",
    sky: "#110e38",
    mid: "#53459f",
    sun: "#fffaff",
    haze: "#cca7ff",
    base: "#100e26",
  },
];

// A seeded landscape keeps the exact same silhouette when the user edits a title.
function landscape(
  c: CanvasRenderingContext2D,
  p: (typeof palettes)[number],
  horizon: number,
) {
  let seed = 183;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = c.createLinearGradient(0, 0, 180, horizon);
  sky.addColorStop(0, p.sky);
  sky.addColorStop(0.64, p.mid);
  sky.addColorStop(1, p.haze);
  c.fillStyle = sky;
  c.fillRect(0, 0, 1080, 1920);
  for (let i = 0; i < 180; i++) {
    c.fillStyle = "rgba(255,255,255," + rand() * 0.65 + ")";
    c.beginPath();
    c.arc(rand() * 1080, rand() * horizon, rand() * 1.8, 0, 7);
    c.fill();
  }
  const y = horizon - 112;
  const halo = c.createRadialGradient(826, y, 86, 826, y, 450);
  halo.addColorStop(0, p.sun + "b0");
  halo.addColorStop(0.38, p.haze + "66");
  halo.addColorStop(1, p.haze + "00");
  c.fillStyle = halo;
  c.fillRect(0, 0, 1080, 1920);
  c.fillStyle = p.sun;
  c.beginPath();
  c.arc(826, y, 98, 0, 7);
  c.fill();
  for (let i = 0; i < 5; i++) {
    const x = 590 + i * 32,
      b = y - 102 - Math.sin(i * 0.9) * 25;
    c.beginPath();
    c.moveTo(x - 12, b - 4);
    c.quadraticCurveTo(x - 5, b - 4, x, b + 3);
    c.quadraticCurveTo(x + 4, b - 6, x + 12, b - 8);
    c.lineWidth = 2.8;
    c.strokeStyle = p.sky + "bb";
    c.stroke();
  }
  // Overlapping ridgelines with receding contrast for atmospheric depth.
  for (let k = 0; k < 6; k++) {
    c.fillStyle = [
      p.mid + "55",
      p.mid + "aa",
      p.sky + "77",
      p.sky + "aa",
      p.base + "de",
      p.base,
    ][k];
    c.beginPath();
    c.moveTo(-2, 1920);
    let jitter = 0;
    for (let x = -2; x <= 1082; x += 2) {
      jitter = jitter * 0.92 + (rand() - 0.5) * 5;
      const ridge =
        horizon -
        75 +
        k * 53 -
        125 * Math.abs(x / 540 - 1) +
        Math.sin(x * 0.008 + k * 2) * 52 +
        Math.sin(x * 0.017 + k) * 14 +
        Math.sin(x * 0.04) * 4 +
        jitter;
      c.lineTo(x, ridge);
      if (k >= 4 && rand() < 0.4) {
        const height =
          (0.22 + rand() ** 3) * ((k - 3) * 20 + Math.abs(x - 540) * 0.08);
        c.lineTo(x + height * 0.14, ridge - height);
        c.lineTo(x + height * 0.29, ridge + 3);
      }
    }
    c.lineTo(1082, 1920);
    c.fill();
  }
}

export async function renderWeek(
  rows: Highlight[],
  title: string,
  range: string,
  theme: number,
  story: boolean,
  showBars: boolean,
) {
  const canvas = document.createElement("canvas");
  const h = story ? 1920 : 1350;
  canvas.width = 1080;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  const art = rows.map(({ tracker }) => {
    const image = new Image(96, 96);
    image.src = iconSource(trackerArt(tracker));
    return image;
  });
  await Promise.all([
    document.fonts.load('800 64px "Manrope Variable"', title + range),
    ...art.map((img) => img.decode().catch(() => undefined)),
  ]);
  const p = palettes[theme],
    offset = story ? 185 : 0;
  c.fillStyle = p.base;
  c.fillRect(0, 0, 1080, h);
  landscape(c, p, story ? 840 : 508);
  function text(
    label: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = "#ffffff",
    weight = 800,
    right = false,
  ) {
    c.textAlign = right ? "right" : "left";
    c.fillStyle = color;
    c.font = weight + " " + size + 'px "Manrope Variable", sans-serif';
    const scale = Math.min(1, width / Math.max(1, c.measureText(label).width));
    c.font =
      weight +
      " " +
      size * Math.max(0.65, scale) +
      'px "Manrope Variable", sans-serif';
    c.fillText(label, x, y, width);
  }
  function box(
    x: number,
    y: number,
    w: number,
    height: number,
    r: number,
    color: string,
  ) {
    c.beginPath();
    c.roundRect(x, y, w, height, r);
    c.fillStyle = color;
    c.fill();
  }
  c.save();
  c.translate(70, offset + 58);
  c.scale(1.7, 1.7);
  c.strokeStyle = "#73edc4";
  c.lineWidth = 5;
  c.lineCap = "round";
  c.stroke(new Path2D("M4 17v4m7-10v16M18 6v24m7-18v12m7-9v5"));
  c.restore();
  text("Cadence", 147, offset + 103, 45, 300);
  text(title, 68, offset + 257, 110, 940);
  text(range, 75, offset + 327, 43, 630, "#ffffffed", 600);
  const top = story ? 951 : 615;
  const active = Array.from({ length: 7 }, (_, i) =>
    rows.some((row) => row.days[i] > 0),
  ).filter(Boolean).length;
  text(tr("Weekly totals"), 72, top, 42, 490);
  text(
    tr("{{count}} / 7 days active", { count: active }),
    1008,
    top,
    34,
    430,
    p.haze,
    700,
    true,
  );
  const pitch = Math.min(222, (story ? 588 : 550) / rows.length);
  const start = top + 44 + ((story ? 588 : 550) - pitch * rows.length) / 2;
  rows.forEach(({ tracker, days, total }, i) => {
    const cy = start + pitch * (i + 0.5) - 6;
    box(62, start + pitch * i, 956, pitch - 12, 32, "#ffffff0e");
    const icon = art[i];
    if (icon.naturalWidth) c.drawImage(icon, 94, cy - 36, 72, 72);
    else box(110, cy - 14, 28, 28, 14, tracker.color);
    const labelWidth = showBars ? 353 : 464;
    text(tracker.name, 196, cy + 15, 42, labelWidth);
    if (showBars) {
      const peak = Math.max(...days) || 1;
      days.forEach((v, j) => {
        const height = v ? Math.max(12, (v / peak) * 67) : 7;
        box(
          574 + j * 21,
          cy + 33 - height,
          14,
          height,
          7,
          v ? tracker.color : "#ffffff40",
        );
      });
    }
    text(
      fmt(total),
      978,
      cy - 2,
      49,
      showBars ? 235 : 285,
      "#ffffff",
      800,
      true,
    );
    text(
      tracker.unit,
      978,
      cy + 37,
      31,
      showBars ? 235 : 285,
      "#d1d6e0",
      600,
      true,
    );
  });
  const foot = story ? 1670 : 1284;
  text(tr("Find your rhythm."), 72, foot, 35, 530, p.haze);
  text("webcadence.app", 1008, foot, 34, 410, "#ffffffbd", 600, true);
  return canvas;
}
