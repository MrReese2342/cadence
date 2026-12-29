export const sources = {
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  portfolio: "Portfolio",
  github: "GitHub",
  google: "Google",
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  twitter: "X / Twitter",
  bing: "Bing",
  email: "E-mail",
  other: "Autres sites ou liens",
  direct: "Direct ou inconnu",
};
export type Source = keyof typeof sources;
export type TrafficRow = {
  day: string;
  source: Source;
  metric: "device" | "browser" | "language" | "hour";
  label: string;
  views: number;
};
const domains: Partial<Record<Source, string[]>> = {
  portfolio: ["mrreese2342.github.io"],
  linkedin: ["linkedin.com", "lnkd.in"],
  tiktok: ["tiktok.com"],
  github: ["github.com"],
  google: [
    "google.com",
    "google.fr",
    "google.be",
    "google.ca",
    "google.de",
    "google.co.uk",
    "google.es",
    "google.it",
    "google.dz",
    "google.ma",
    "google.ch",
  ],
  instagram: ["instagram.com"],
  facebook: ["facebook.com", "fb.com"],
  youtube: ["youtube.com", "youtu.be"],
  twitter: ["twitter.com", "x.com", "t.co"],
  bing: ["bing.com"],
};

// Only a fixed source code leaves the landing page, never the referring URL.
export function classifySource(url: URL, referrer: string): Source {
  const tag = url.searchParams.get("utm_source")?.trim().toLowerCase();
  if (tag) {
    if (tag === "x") return "twitter";
    return Object.hasOwn(sources, tag) ? (tag as Source) : "other";
  }
  if (!referrer || !URL.canParse(referrer)) return "direct";
  const ref = new URL(referrer);
  if (ref.origin === url.origin) return "direct";
  for (const [key, hosts] of Object.entries(domains)) {
    if (
      hosts.some(
        (host) => ref.hostname === host || ref.hostname.endsWith("." + host),
      )
    )
      return key as Source;
  }
  return "other";
}
