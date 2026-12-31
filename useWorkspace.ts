import { useEffect, useMemo, useRef, useState } from "react";
import { initial, valid, type Data, type Entry, type Tracker } from "./model";
import { ApiError, trackingApi } from "./trackingApi";

export type Change =
  | { type: "starters"; trackers: Tracker[] }
  | { type: "saveTracker"; tracker: Tracker }
  | { type: "saveEntry"; entry: Entry }
  | { type: "deleteTracker"; id: string }
  | { type: "deleteEntry"; id: string }
  | { type: "restore"; data: Data };

// The launcher chooses the source once. A failed API call must never switch
// a database workspace to browser storage.
const source = import.meta.env.CADENCE_SOURCE;
export const connected = source === "temporary" || source === "database";
const demo = !connected && localStorage.mode !== "personal";
const storage = "cadence-" + (connected ? source : demo ? "demo" : "personal");

function localRow<T extends Tracker | Entry>(draft: T) {
  return draft.id ? draft : { ...draft, id: crypto.randomUUID() };
}

async function apply(
  data: Data,
  change: Change,
  api: ReturnType<typeof trackingApi>,
): Promise<Data> {
  const { trackers, entries } = data;
  switch (change.type) {
    case "starters":
      if (connected) return api.starters(change.trackers);
      return {
        entries,
        trackers: [
          ...trackers,
          ...change.trackers.filter(
            (t) => !trackers.some((row) => row.id === t.id),
          ),
        ],
      };
    case "saveTracker": {
      const saved = connected
        ? await api.saveTracker(change.tracker)
        : localRow(change.tracker);
      return {
        entries,
        trackers: change.tracker.id
          ? trackers.map((t) => (t.id === saved.id ? saved : t))
          : [...trackers, saved],
      };
    }
    case "saveEntry": {
      const saved = connected
        ? await api.saveEntry(change.entry)
        : localRow(change.entry);
      return {
        trackers,
        entries: change.entry.id
          ? entries.map((e) => (e.id === saved.id ? saved : e))
          : [saved, ...entries],
      };
    }
    case "deleteTracker":
      if (connected) await api.deleteTracker(change.id);
      // Mirror the database's cascading deletion in the charts and History.
      return {
        trackers: trackers.filter((t) => t.id !== change.id),
        entries: entries.filter((e) => e.tracker !== change.id),
      };
    case "deleteEntry":
      if (connected) await api.deleteEntry(change.id);
      return { trackers, entries: entries.filter((e) => e.id !== change.id) };
    case "restore":
      if (connected)
        throw new ApiError("Restore is available in browser workspaces only.");
      return change.data;
  }
}

export function useWorkspace(sessionRef = "") {
  const [firstTracker, setFirstTracker] = useState(false);
  const api = useMemo(
    () => trackingApi(sessionRef, () => setFirstTracker(true)),
    [sessionRef],
  );
  const [data, setData] = useState<Data | null>(() =>
    connected
      ? null
      : (JSON.parse(localStorage.getItem(storage) || "null") ?? initial(demo)),
  );
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const loadedRequest = useRef<{ api: typeof api; attempt: number } | null>(
    null,
  );
  useEffect(() => {
    if (!connected) return;
    const refresh = () => setAttempt((n) => n + 1);
    window.addEventListener("cadence-entry-added", refresh);
    return () => window.removeEventListener("cadence-entry-added", refresh);
  }, []);

  useEffect(() => {
    if (!connected || saving) return;
    // Defer external refreshes during a save, without reloading on every edit.
    if (
      loadedRequest.current?.api === api &&
      loadedRequest.current.attempt === attempt
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    api.load(signal).then(
      (loaded) => {
        if (!signal.aborted) {
          loadedRequest.current = { api, attempt };
          setData(loaded);
        }
      },
      (reason) => {
        if (!signal.aborted)
          setError(
            reason instanceof ApiError
              ? reason.message
              : "Could not load your trackers. Check that the server is running.",
          );
      },
    );
    return () => controller.abort();
  }, [attempt, api, saving]);

  async function save(change: Change) {
    if (!data || saving) return false;
    setSaving(true);
    setError("");
    try {
      const next = await apply(data, change, api);
      if (!connected) localStorage.setItem(storage, JSON.stringify(next));
      else if (!valid(next)) throw new Error("Invalid API response");
      if (
        !connected &&
        !demo &&
        change.type === "saveTracker" &&
        !change.tracker.id
      ) {
        const key = storage + ".createdTracker";
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, "1");
          setFirstTracker(!data.trackers.some((t) => !/^\d+$/.test(t.id)));
        }
      }
      setData(next);
      return true;
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : connected
            ? "Could not confirm the change. Reload to check before trying again."
            : "Could not save in this browser. Export a backup and check available space.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  return {
    data,
    connected,
    temporary: source === "temporary",
    firstTracker,
    dismissFirstTracker: () => setFirstTracker(false),
    demo,
    storage,
    saving,
    save,
    error,
    clearError: () => setError(""),
    retry() {
      setError("");
      setAttempt((n) => n + 1);
    },
  };
}
