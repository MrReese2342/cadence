import { key, monday, valid, type Tracker, type Entry } from "../model";
const site = import.meta.env.CADENCE_SITE;
type Preference = { id: string; quickAdd: number | null };
export type Snapshot = {
  trackers: (Tracker & Preference)[];
  entries: Entry[];
  ref: string;
  day: string;
};
type Request =
  | { type: "open" }
  | { type: "add"; ref: string; entry: Omit<Entry, "id"> }
  | {
      type: "shortcut";
      ref: string;
      preference: { id: string; unit: string; value: number | null };
    };
export type Reply =
  Snapshot | Entry | Preference | "login" | "error" | "expired";
async function request(
  path: string,
  ref?: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const response = await fetch(site + "/api/" + path, {
    method,
    credentials: "include",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    headers: {
      // Chromium omits Origin for these GETs. Use the existing read path.
      "X-Cadence-Client": body ? "popup" : "dashboard",
      ...(ref && { "X-Cadence-Session": ref }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw response.status;
  return response.json();
}
async function handle(msg: Request): Promise<Reply> {
  const day = key(new Date());
  if (msg.type === "shortcut")
    return request("quick-add", msg.ref, msg.preference, "PUT");
  if (msg.type === "add") {
    if (msg.entry.date !== day) return "expired";
    const saved = await request("entries", msg.ref, msg.entry);
    // Finish the write even if the popup is dismissed. No user data goes to tabs.
    const tabs = await chrome.tabs.query({ url: site + "/*" }).catch(() => []);
    for (const tab of tabs)
      if (tab.id) void chrome.tabs.sendMessage(tab.id, "saved").catch(() => {});
    return saved;
  }
  const { user } = await request("auth/session");
  if (!user) return "login";
  const ref = user.ref;
  const [trackers, entries] = await Promise.all([
    request("quick-add", ref),
    request("entries?from=" + monday(day) + "&to=" + day, ref),
  ]);
  return valid({ trackers, entries })
    ? { trackers, entries, day, ref }
    : "error";
}
chrome.runtime.onMessage.addListener((message: Request, sender, send) => {
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  handle(message).then(send, (e) => send(e === 401 ? "login" : "error"));
  return true;
});
