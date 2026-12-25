import { existsSync } from "node:fs";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { streamToFile } from "./sources.ts";

const published = (md5: string) => async () =>
  new Response("abc", { headers: { "x-goog-hash": `crc32c=x,md5=${md5}` } });

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a source whose bytes match the published MD5 is kept", async () => {
  vi.stubGlobal("fetch", published("kAFQmDzST7DWlj99KOF/cg=="));
  const path = join(await mkdtemp(join(tmpdir(), "sources-")), "file.csv");

  expect(
    await streamToFile("https://data.example/file.csv", path, undefined),
  ).toEqual({
    url: "https://data.example/file.csv",
    bytes: 3,
    md5: "kAFQmDzST7DWlj99KOF/cg==",
    keptLines: 0,
  });
  expect(await readFile(path, "utf8")).toBe("abc");
});

test("a source whose bytes do not match the published MD5 stops the run", async () => {
  vi.stubGlobal("fetch", published("AAAAAAAAAAAAAAAAAAAAAA=="));
  const path = join(await mkdtemp(join(tmpdir(), "sources-")), "file.csv");

  await expect(
    streamToFile("https://data.example/file.csv", path, undefined),
  ).rejects.toThrow("does not match");
  expect(existsSync(path)).toBe(false);
});
