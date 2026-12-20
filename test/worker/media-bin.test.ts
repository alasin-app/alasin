// SPDX-License-Identifier: MIT
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALLOWED_USER } from "../fixtures";
import { call, type FakeGitHub, fakeGitHub, login, mutating } from "./helpers";

let gh: FakeGitHub;
let cookie: string;

const keysOf = async (bucket: R2Bucket) => (await bucket.list()).objects.map((o) => o.key).sort();

beforeEach(async () => {
  gh = fakeGitHub();
  ({ cookie } = await login(gh, ALLOWED_USER));
  for (const bucket of [env.MEDIA, env.DRAFTS]) {
    const listed = await bucket.list();
    if (listed.objects.length) await bucket.delete(listed.objects.map((o) => o.key));
  }
  const meta = { httpMetadata: { contentType: "image/jpeg", cacheControl: "public, max-age=60" }, customMetadata: { alasinSource: "x/b.jpg" } };
  for (const key of ["2026/10/16/b.jpg", "2026/10/16/b-480.webp", "2026/10/16/b-960.webp", "2026/10/16/beach.jpg", "2026/10/16/b-roll.jpg"]) {
    await env.MEDIA.put(key, `bytes of ${key}`, meta);
  }
});
afterEach(() => {
  vi.restoreAllMocks();
});

const post = (action: string, body: Record<string, unknown>) => call(`/api/media-bin/${action}`, mutating(cookie, body));

describe("the Bin for images", () => {
  it("moves an image and its sizes out of MEDIA into the Bin, with who deleted it when", async () => {
    const res = await post("delete", { keys: ["2026/10/16/b.jpg"] });
    expect(await res.json()).toEqual({ deleted: ["2026/10/16/b.jpg"] });
    expect(await keysOf(env.MEDIA)).toEqual(["2026/10/16/b-roll.jpg", "2026/10/16/beach.jpg"]);
    expect(await keysOf(env.DRAFTS)).toEqual(["media-bin/2026/10/16/b-480.webp", "media-bin/2026/10/16/b-960.webp", "media-bin/2026/10/16/b.jpg"]);

    const kept = (await env.DRAFTS.get("media-bin/2026/10/16/b.jpg"))!;
    expect(await kept.text()).toBe("bytes of 2026/10/16/b.jpg");
    expect(kept.httpMetadata?.contentType).toBe("image/jpeg");

    const listed = (await (await call("/api/media-bin", { cookie })).json()) as { images: { key: string; thumb: string; deletedBy: string; deletedAt: string }[] };
    expect(listed.images).toEqual([{ key: "2026/10/16/b.jpg", thumb: "2026/10/16/b-480.webp", deletedBy: expect.any(String), deletedAt: expect.any(String) }]);
    expect(listed.images[0]!.deletedBy).not.toBe("");
    expect(Date.parse(listed.images[0]!.deletedAt)).not.toBeNaN();

    const file = await call("/api/media-bin/file?key=2026/10/16/b-480.webp", { cookie });
    expect(file.status).toBe(200);
    expect(file.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await file.text()).toBe("bytes of 2026/10/16/b-480.webp");
  });

  it("recovers to the same keys with the original metadata, never over something new", async () => {
    await post("delete", { keys: ["2026/10/16/b.jpg"] });
    await env.MEDIA.put("2026/10/16/b.jpg", "new");
    const refused = await post("recover", { key: "2026/10/16/b.jpg" });
    expect(refused.status).toBe(409);
    expect(await (await env.MEDIA.get("2026/10/16/b.jpg"))!.text()).toBe("new");
    expect(await keysOf(env.DRAFTS)).toHaveLength(3);

    await env.MEDIA.delete("2026/10/16/b.jpg");
    expect(await (await post("recover", { key: "2026/10/16/b.jpg" })).json()).toEqual({ key: "2026/10/16/b.jpg" });
    expect(await keysOf(env.DRAFTS)).toEqual([]);
    const back = (await env.MEDIA.get("2026/10/16/b.jpg"))!;
    expect(await back.text()).toBe("bytes of 2026/10/16/b.jpg");
    expect(back.httpMetadata).toMatchObject({ contentType: "image/jpeg", cacheControl: "public, max-age=60" });
    expect(back.customMetadata).toEqual({ alasinSource: "x/b.jpg" });
    expect(await env.MEDIA.head("2026/10/16/b-960.webp")).not.toBeNull();
  });

  it("refuses an image the content uses, also through one of its sizes or from the Bin (#547)", async () => {
    await gh.repo.write("content/posts/trip.md", "---\ntitle: Trip\n---\n\n![](/img/2026/10/16/b-480.webp)\n");
    await gh.repo.write("bin/content/posts/old.md", '---\ntitle: Old\ncover: "https://media.example.com/2026/10/16/beach.jpg"\n---\n');
    for (const [key, path] of [
      ["2026/10/16/b.jpg", "content/posts/trip.md"],
      ["2026/10/16/beach.jpg", "bin/content/posts/old.md"],
    ]) {
      const res = await post("delete", { keys: ["2026/10/16/b-roll.jpg", key] });
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: "in_use", key, path });
    }
    // Nothing moved, not even what nothing uses.
    expect(await keysOf(env.MEDIA)).toHaveLength(5);
    expect(await keysOf(env.DRAFTS)).toEqual([]);

    expect(await (await post("delete", { keys: ["2026/10/16/b-roll.jpg"] })).json()).toEqual({ deleted: ["2026/10/16/b-roll.jpg"] });
  });

  it("serves what is in the Bin as the type its name says, never the type stored with it (#545)", async () => {
    await env.DRAFTS.put("media-bin/2026/10/16/odd.jpg", "<script>alert(1)</script>", { httpMetadata: { contentType: "text/html" } });
    const res = await call("/api/media-bin/file?key=2026/10/16/odd.jpg", { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");

    await env.DRAFTS.put("media-bin/files/2026/10/odd.pdf", "%PDF-1.7", { httpMetadata: { contentType: "text/html" } });
    const pdf = await call("/api/media-bin/file?key=files/2026/10/odd.pdf", { cookie });
    expect(pdf.headers.get("Content-Type")).toBe("application/pdf");
    // A sandbox would keep browsers from showing it.
    expect(pdf.headers.get("Content-Security-Policy")).not.toContain("sandbox");
  });

  it("never overwrites what appears in MEDIA after the check, and undoes its own copies (#544)", async () => {
    await post("delete", { keys: ["2026/10/16/b.jpg"] });
    // Published meanwhile: after the check (which sees nothing), before the copy.
    await env.MEDIA.put("2026/10/16/b-960.webp", "new");
    const media = env.MEDIA;
    const racing = {
      head: async () => null,
      get: (k: string) => media.get(k),
      put: (k: string, v: ArrayBuffer, o?: R2PutOptions) => media.put(k, v, o),
      delete: (k: string | string[]) => media.delete(k),
      list: (o?: R2ListOptions) => media.list(o),
    } as unknown as R2Bucket;
    const res = await call("/api/media-bin/recover", mutating(cookie, { key: "2026/10/16/b.jpg" }), { MEDIA: racing });
    expect(res.status).toBe(409);
    expect(await (await env.MEDIA.get("2026/10/16/b-960.webp"))!.text()).toBe("new");
    // The size copied before it was undone; everything stays in the Bin.
    expect(await keysOf(env.MEDIA)).toEqual(["2026/10/16/b-960.webp", "2026/10/16/b-roll.jpg", "2026/10/16/beach.jpg"]);
    expect(await keysOf(env.DRAFTS)).toHaveLength(3);
  });

  it("never overwrites an earlier copy that appears in the Bin after the check (#544)", async () => {
    await env.DRAFTS.put("media-bin/2026/10/16/b.jpg", "earlier");
    const drafts = env.DRAFTS;
    const racing = {
      head: async () => null,
      get: (k: string) => drafts.get(k),
      put: (k: string, v: ArrayBuffer, o?: R2PutOptions) => drafts.put(k, v, o),
      delete: (k: string | string[]) => drafts.delete(k),
      list: async (o?: R2ListOptions) => (o?.prefix?.startsWith("media-bin/") ? { objects: [], delimitedPrefixes: [], truncated: false } : drafts.list(o)),
    } as unknown as R2Bucket;
    const res = await call("/api/media-bin/delete", mutating(cookie, { keys: ["2026/10/16/b.jpg"] }), { DRAFTS: racing });
    expect(res.status).toBe(409);
    expect(await (await env.DRAFTS.get("media-bin/2026/10/16/b.jpg"))!.text()).toBe("earlier");
    expect(await keysOf(env.DRAFTS)).toEqual(["media-bin/2026/10/16/b.jpg"]);
    expect(await env.MEDIA.head("2026/10/16/b.jpg")).not.toBeNull();
  });

  it("deletes permanently only inside the Bin", async () => {
    await post("delete", { keys: ["2026/10/16/b.jpg"] });
    expect(await (await post("purge", { keys: ["2026/10/16/b.jpg", "2026/10/16/beach.jpg"] })).json()).toEqual({ removed: 1 });
    expect(await keysOf(env.DRAFTS)).toEqual([]);
    expect(await keysOf(env.MEDIA)).toEqual(["2026/10/16/b-roll.jpg", "2026/10/16/beach.jpg"]);
  });

  it("refuses what isn't a library image, is missing, or is already in the Bin", async () => {
    await env.DRAFTS.put("01JABCDEFGHJKMNPQRSTVWXYZ0/a.jpg", "draft photo");
    for (const keys of [["../x.jpg"], ["2026/10/16/notes.txt"], ["/2026/a.jpg"], []]) {
      expect((await post("delete", { keys })).status).toBe(400);
    }
    expect((await post("delete", { keys: ["2026/10/16/gone.jpg"] })).status).toBe(404);
    expect((await post("purge", { keys: ["../01JABCDEFGHJKMNPQRSTVWXYZ0/a.jpg"] })).status).toBe(400);
    expect((await call("/api/media-bin/file?key=../01JABCDEFGHJKMNPQRSTVWXYZ0/a.jpg", { cookie })).status).toBe(404);

    await post("delete", { keys: ["2026/10/16/b.jpg"] });
    await env.MEDIA.put("2026/10/16/b.jpg", "new");
    const again = await post("delete", { keys: ["2026/10/16/beach.jpg", "2026/10/16/b.jpg"] });
    expect(again.status).toBe(409);
    // Checked before anything moved.
    expect(await env.MEDIA.head("2026/10/16/beach.jpg")).not.toBeNull();
    expect(await env.DRAFTS.head("01JABCDEFGHJKMNPQRSTVWXYZ0/a.jpg")).not.toBeNull();
  });

  it("requires a session and the CSRF header", async () => {
    expect((await call("/api/media-bin")).status).toBe(401);
    const res = await call("/api/media-bin/delete", { method: "POST", cookie, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: ["2026/10/16/b.jpg"] }) });
    expect(res.status).toBe(403);
    expect(await env.MEDIA.head("2026/10/16/b.jpg")).not.toBeNull();
  });
});

describe("the Bin for attached files", () => {
  beforeEach(async () => {
    const meta = { httpMetadata: { contentType: "application/pdf", contentDisposition: 'inline; filename="report.pdf"' } };
    for (const key of ["files/2026/10/report.pdf", "files/2026/10/report-2024.pdf", "files/2026/10/report-480.webp"]) await env.MEDIA.put(key, `bytes of ${key}`, meta);
  });

  it("moves only the file itself: report-2024.pdf isn't a size of report.pdf", async () => {
    const res = await post("delete", { keys: ["files/2026/10/report.pdf"] });
    expect(res.status).toBe(200);
    expect(await keysOf(env.DRAFTS)).toEqual(["media-bin/files/2026/10/report.pdf"]);
    expect(await env.MEDIA.head("files/2026/10/report-2024.pdf")).not.toBeNull();
    expect(await env.MEDIA.head("files/2026/10/report-480.webp")).not.toBeNull();

    const listed = (await (await call("/api/media-bin", { cookie })).json()) as { images: unknown[]; files: { key: string; size: number; deletedBy: string }[] };
    expect(listed.images).toEqual([]);
    expect(listed.files).toEqual([{ key: "files/2026/10/report.pdf", size: 33, deletedBy: expect.any(String), deletedAt: expect.any(String) }]);

    const file = await call("/api/media-bin/file?key=files/2026/10/report.pdf", { cookie });
    expect(file.headers.get("Content-Type")).toBe("application/pdf");
    expect(file.headers.get("Content-Disposition")).toBe('inline; filename="report.pdf"');
    expect(file.headers.get("X-Content-Type-Options")).toBe("nosniff");

    expect((await post("recover", { key: "files/2026/10/report.pdf" })).status).toBe(200);
    const back = (await env.MEDIA.get("files/2026/10/report.pdf"))!;
    expect(back.httpMetadata?.contentDisposition).toBe('inline; filename="report.pdf"');
    expect(await keysOf(env.DRAFTS)).toEqual([]);

    await post("delete", { keys: ["files/2026/10/report.pdf"] });
    expect((await post("purge", { keys: ["files/2026/10/report.pdf"] })).status).toBe(200);
    expect(await keysOf(env.DRAFTS)).toEqual([]);
    expect(await env.MEDIA.head("files/2026/10/report-2024.pdf")).not.toBeNull();
  });

  it("takes an image's sizes but never a file that looks like one", async () => {
    await env.MEDIA.put("2026/10/16/b-2024.pdf", "a document");
    await post("delete", { keys: ["2026/10/16/b.jpg"] });
    expect(await env.MEDIA.head("2026/10/16/b-2024.pdf")).not.toBeNull();
  });

  it("refuses files outside the files folder", async () => {
    await env.MEDIA.put("2026/10/16/stray.pdf", "pdf");
    expect((await post("delete", { keys: ["2026/10/16/stray.pdf"] })).status).toBe(400);
    expect((await post("delete", { keys: ["files/2026/10/x.html"] })).status).toBe(400);
  });
});
