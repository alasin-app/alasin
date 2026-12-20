// SPDX-License-Identifier: MIT
// The service worker caches only static files: API and sign-in responses never
// pass through it, so nothing private is kept in the browser's cache (#489).
import { describe, expect, it } from "vitest";
import script from "../../src/web/public/sw.js?raw";

const ORIGIN = "https://alasin.example.com";

interface FetchEvent {
  request: Request & { mode?: string };
  respondWith(response: Promise<Response>): void;
}

/** Runs sw.js with a fake worker scope, and returns its fetch handler and what it touched. */
function load() {
  const listeners: Record<string, (event: unknown) => void> = {};
  const opened: string[] = [];
  const stored = new Map<string, Response>();
  const fetched: string[] = [];
  const cache = {
    match: async (req: Request | string) => stored.get(typeof req === "string" ? req : req.url)?.clone(),
    put: async (req: Request | string, res: Response) => void stored.set(typeof req === "string" ? req : req.url, res),
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn),
    skipWaiting: () => undefined,
    clients: { claim: async () => undefined },
  };
  const caches = { open: async (name: string) => (opened.push(name), cache), keys: async () => [], delete: async () => true };
  const fetch = async (req: Request) => {
    fetched.push(req.url);
    return new Response("body", { headers: { "Content-Type": "application/javascript" } });
  };
  // The test pool runs `new Function` through its own eval binding; sw.js isn't a module, so it is run as a script.
  // eslint-disable-next-line no-new-func
  new Function("self", "caches", "fetch", script)(self, caches, fetch);

  /** Sends a fetch event for a path (or a full URL); returns the response the worker gave, or undefined when it let the browser handle it. */
  const send = async (path: string, init: { method?: string; mode?: string } = {}) => {
    let responded: Promise<Response> | undefined;
    const request = Object.assign(new Request(path.startsWith("https://") ? path : ORIGIN + path, { method: init.method ?? "GET" }), { mode: init.mode ?? "cors" });
    const event: FetchEvent = { request, respondWith: (r) => (responded = r) };
    listeners.fetch!(event);
    return responded && (await responded);
  };
  return { send, opened, stored, fetched };
}

describe("service worker", () => {
  it("leaves API and sign-in requests alone, also page loads", async () => {
    const sw = load();
    for (const path of ["/api/me", "/api/content?x=1", "/auth/callback?code=a&state=b", "/auth/logout"]) {
      expect(await sw.send(path)).toBeUndefined();
      expect(await sw.send(path, { mode: "navigate" })).toBeUndefined();
    }
    expect(sw.opened).toEqual([]);
    expect(sw.fetched).toEqual([]);
  });

  it("leaves other origins and other methods alone", async () => {
    const sw = load();
    expect(await sw.send("/assets/app.js", { method: "POST" })).toBeUndefined();
    expect(await sw.send("https://cdn.example.net/assets/app.js")).toBeUndefined();
    expect(sw.opened).toEqual([]);
  });

  it("caches build files and icons", async () => {
    const sw = load();
    expect(await (await sw.send("/assets/app-1234.js"))!.text()).toBe("body");
    expect(await sw.send("/icons/icon-192.png")).toBeDefined();
    expect([...sw.stored.keys()]).toEqual([`${ORIGIN}/assets/app-1234.js`, `${ORIGIN}/icons/icon-192.png`]);
    // Second time from the cache.
    await sw.send("/assets/app-1234.js");
    expect(sw.fetched).toHaveLength(2);
  });
});
