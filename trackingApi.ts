import { valid, type Data, type Entry, type Tracker } from "./model";

// The cookie authenticates the user. The public ref identifies the session
// this tab loaded and cannot authenticate a request by itself.
export function trackingApi(ref: string, onFirstTracker?: () => void) {
  async function request(
    path: string,
    {
      method = "GET",
      body,
      signal,
    }: {
      method?: "GET" | "POST" | "PUT" | "DELETE";
      body?: object;
      signal?: AbortSignal;
    } = {},
  ) {
    const timeout = AbortSignal.timeout(12000);
    const response = await fetch("/api/" + path, {
      method,
      headers: {
        "X-Cadence-Client": "dashboard",
        "X-Cadence-Session": ref,
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      redirect: "error",
    });

    // fetch also resolves on HTTP errors. Only a successful response is a save.
    if (!response.ok) {
      if (response.status === 400) {
        const problem = await response.json().catch(() => null);
        const issue = problem?.issues?.[0];
        throw new ApiError(
          issue
            ? `Check ${issue.field}. ${issue.message}`
            : "Check the form and try again.",
        );
      }
      if (response.status === 401)
        window.dispatchEvent(
          new CustomEvent("cadence-expired", { detail: ref }),
        );
      if (response.status === 401 || response.status === 403)
        throw new ApiError("Access denied. Check the API session and reload.");
      if (response.status === 404)
        throw new ApiError(
          "This record is unavailable. Reload to see the latest data.",
        );
      throw new ApiError("The API could not complete the request. Try again.");
    }
    return response;
  }

  async function saveRow<T extends Tracker | Entry>(
    collection: "trackers" | "entries",
    row: T,
  ) {
    // A new draft has no ID. PostgreSQL returns the ID the API assigned.
    const { id, ...fields } = row;
    const path = id ? collection + "/" + encodeURIComponent(id) : collection;
    const response = await request(path, {
      method: id ? "PUT" : "POST",
      body: fields,
    });
    const saved: T = await response.json();
    if (!saved?.id || (id && saved.id !== id))
      throw new Error("Unexpected record");
    if (
      collection === "trackers" &&
      !id &&
      response.headers.get("X-Cadence-First-Tracker") === "1"
    )
      onFirstTracker?.();
    return saved;
  }

  return {
    async starters(choices: Tracker[]) {
      await request("starters", {
        method: "POST",
        body: choices.map(({ id, goal, unit, weekly }) => ({
          template: id,
          goal,
          unit,
          weekly,
        })),
      });
      return this.load(AbortSignal.timeout(12000));
    },
    async load(signal: AbortSignal): Promise<Data> {
      const [trackers, entries] = await Promise.all([
        request("trackers", { signal }).then((res) => res.json()),
        request("entries", { signal }).then((res) => res.json()),
      ]);
      const data = { trackers, entries };
      if (!valid(data))
        throw new ApiError("Tracker data is incomplete. Reload to try again.");
      return data;
    },
    saveTracker: (tracker: Tracker) => saveRow("trackers", tracker),
    saveEntry: (entry: Entry) => saveRow("entries", entry),
    deleteTracker: (id: string) =>
      request("trackers/" + encodeURIComponent(id), { method: "DELETE" }),
    deleteEntry: (id: string) =>
      request("entries/" + encodeURIComponent(id), { method: "DELETE" }),
  };
}
export class ApiError extends Error {}
