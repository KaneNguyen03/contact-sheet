import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, expect, test, vi } from "vitest";
import { sha256 } from "./manifest.ts";
import {
  downloadPhotos,
  encodePhoto,
  fetchImage,
  maxPhotoBytes,
  maxSide,
  mirrorUrl,
  outputPaths,
  RateLimited,
} from "./photos.ts";
import type { Candidate } from "./select.ts";
import { ccBy20 } from "./theme.ts";

const key = (name: string) =>
  createHash("sha256").update(name).digest("hex").slice(0, 16);

const candidate = (name: string, imageId = key(name)): Candidate => ({
  imageId,
  split: "validation",
  tier: 1,
  originalUrl: `https://photos.example/${imageId}.jpg`,
  landingUrl: `https://photos.example/page/${imageId}`,
  author: "Ana",
  authorProfileUrl: "https://photos.example/people/ana",
  licenseName: ccBy20.name,
  licenseUrl: ccBy20.url,
  title: "",
  caption: "A vendor grills corn.",
  captionAnnotatorId: 4,
  labels: [{ id: "/m/05xnqg", name: "Street food" }],
  rotation: 0,
});

const names = new Map(
  ["first", "gone", "broken", "fourth", "fifth", "sixth"].map((name) => [
    key(name),
    name,
  ]),
);
const nameOf = (imageId: string) => names.get(imageId) ?? imageId;

const wideJpeg = () =>
  sharp({
    create: { width: 3200, height: 1000, channels: 3, background: "#c84" },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: "someone", Copyright: "someone" } })
    .toBuffer();

const noWait = {
  sleep: async () => undefined,
  deadline: () => new AbortController().signal,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test("encodePhoto shrinks the long side, applies orientation and drops metadata", async () => {
  const rotated = await sharp({
    create: { width: 300, height: 100, channels: 3, background: "#48c" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

  const wide = await encodePhoto(await wideJpeg(), 0);
  const upright = await encodePhoto(rotated, 0);
  const metadata = await sharp(wide.data).metadata();

  expect([wide.width, wide.height]).toEqual([maxSide, 500]);
  expect([upright.width, upright.height]).toEqual([100, 300]);
  expect(metadata.format).toBe("jpeg");
  expect([
    metadata.exif,
    metadata.icc,
    metadata.xmp,
    metadata.orientation,
  ]).toEqual([undefined, undefined, undefined, undefined]);
});

test("encodePhoto turns the photo counter-clockwise by the Open Images rotation", async () => {
  const leftRedRightBlue = await sharp({
    create: { width: 300, height: 100, channels: 3, background: "#00f" },
  })
    .composite([
      {
        input: {
          create: { width: 150, height: 100, channels: 3, background: "#f00" },
        },
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();

  const turned = await encodePhoto(leftRedRightBlue, 270);
  const { data, info } = await sharp(turned.data)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const topCentre = (10 * info.width + 50) * info.channels;

  expect([turned.width, turned.height]).toEqual([100, 300]);
  expect(data[topCentre]).toBeGreaterThan(200);
  expect(data[topCentre + 2]).toBeLessThan(60);
});

test("downloadPhotos replaces failed photos, resumes, and drops rows that are no longer candidates", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const photo = await wideJpeg();
  const fetched: string[] = [];
  const fetch = async (url: string) => {
    fetched.push(url);
    if (url.includes(key("gone"))) throw new Error("HTTP 404");
    if (url.includes(key("broken"))) return new Uint8Array([1, 2, 3]);
    return photo;
  };
  const candidates = [
    "first",
    "gone",
    "broken",
    "fourth",
    "fifth",
    "sixth",
  ].map((name) => candidate(name));
  const options = { dataDir, target: 2, concurrency: 4, pauseMs: 0, fetch };

  const { rows, failures } = await downloadPhotos(candidates, options);

  expect(rows.map((row) => nameOf(row.imageId))).toEqual(["first", "fourth"]);
  expect(
    failures.map((failure) => [nameOf(failure.imageId), failure.reason]),
  ).toEqual([
    ["gone", "HTTP 404"],
    ["broken", expect.stringContaining("unsupported image format")],
  ]);
  for (const row of rows) {
    const written = await readFile(join(outputPaths(dataDir).photos, row.file));
    expect(sha256(written)).toBe(row.sha256);
    expect([row.width, row.height]).toEqual([maxSide, 500]);
  }

  fetched.length = 0;
  const resumed = await downloadPhotos(candidates, { ...options, target: 3 });

  expect(fetched).toEqual([mirrorUrl(candidate("fifth"))]);
  expect(resumed.rows.map((row) => nameOf(row.imageId))).toEqual([
    "first",
    "fourth",
    "fifth",
  ]);
  expect(
    (await readFile(outputPaths(dataDir).manifest, "utf8")).trim().split("\n"),
  ).toHaveLength(3);

  fetched.length = 0;
  const withoutFirst = await downloadPhotos(candidates.slice(1), {
    ...options,
    target: 3,
  });

  expect(fetched).toEqual([mirrorUrl(candidate("sixth"))]);
  expect(withoutFirst.rows.map((row) => nameOf(row.imageId))).toEqual([
    "fourth",
    "fifth",
    "sixth",
  ]);

  fetched.length = 0;
  const reordered = await downloadPhotos(
    ["sixth", "fifth", "fourth"].map((name) => ({
      ...candidate(name),
      tier: 2,
    })),
    { ...options, target: 2 },
  );

  expect(fetched).toEqual([]);
  expect(reordered.rows.map((row) => [nameOf(row.imageId), row.tier])).toEqual([
    ["sixth", 2],
    ["fifth", 2],
  ]);
  expect(
    (await readFile(outputPaths(dataDir).manifest, "utf8")).trim().split("\n"),
  ).toHaveLength(2);
});

test("downloadPhotos stops without recording a failure when the host keeps rate limiting", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const fetch = async () => {
    throw new RateLimited("HTTP 429 after 5 attempts");
  };

  await expect(
    downloadPhotos([candidate("limited")], {
      dataDir,
      target: 1,
      concurrency: 4,
      pauseMs: 0,
      fetch,
    }),
  ).rejects.toThrow(RateLimited);
  expect(
    await readFile(outputPaths(dataDir).failures, "utf8").catch(() => ""),
  ).toBe("");
});

test("downloadPhotos ends with an error instead of trying a candidate twice", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const fetch = async () => {
    throw new Error("HTTP 404");
  };
  const twice = candidate("twice");

  await expect(
    downloadPhotos([twice, twice], {
      dataDir,
      target: 1,
      concurrency: 4,
      pauseMs: 0,
      fetch,
    }),
  ).rejects.toThrow(twice.imageId);
});

test("S3: downloadPhotos refuses an image identifier that could leave the photos folder", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const fetched: string[] = [];
  const photo = await wideJpeg();

  await expect(
    downloadPhotos([candidate("escaped", "../escaped")], {
      dataDir,
      target: 1,
      concurrency: 4,
      pauseMs: 0,
      fetch: async (url: string) => {
        fetched.push(url);
        return photo;
      },
    }),
  ).rejects.toThrow("../escaped");
  expect(fetched).toEqual([]);
  expect(existsSync(join(dataDir, "escaped.jpg"))).toBe(false);
});

test("N3: downloadPhotos refuses 16 hexadecimal digits followed by more (end anchor)", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const fetched: string[] = [];

  await expect(
    downloadPhotos([candidate("anchored", "0123456789abcdef/../../x")], {
      dataDir,
      target: 1,
      concurrency: 4,
      pauseMs: 0,
      fetch: async (url: string) => {
        fetched.push(url);
        return new Uint8Array();
      },
    }),
  ).rejects.toThrow("0123456789abcdef/../../x");
  expect(fetched).toEqual([]);
});

test("N3: downloadPhotos ends with an error when a pass makes no progress", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));

  await expect(
    downloadPhotos([candidate("first")], {
      dataDir,
      target: 1,
      concurrency: 0,
      pauseMs: 0,
      fetch: async () => new Uint8Array(),
    }),
  ).rejects.toThrow("no progress");
});

test("N7: a resume drops a truncated last line and does that photo again", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const photo = await wideJpeg();
  const first = await downloadPhotos([candidate("first")], {
    dataDir,
    target: 1,
    concurrency: 4,
    pauseMs: 0,
    fetch: async () => photo,
  });
  const complete = `${JSON.stringify(first.rows[0])}\n`;
  await writeFile(
    outputPaths(dataDir).manifest,
    `${complete}{"imageId":"${key("fourth")}","spl`,
  );
  await writeFile(outputPaths(dataDir).failures, '{"imageId":"');
  const fetched: string[] = [];

  const resumed = await downloadPhotos(
    [candidate("first"), candidate("fourth")],
    {
      dataDir,
      target: 2,
      concurrency: 4,
      pauseMs: 0,
      fetch: async (url: string) => {
        fetched.push(url);
        return photo;
      },
    },
  );

  expect(fetched).toEqual([mirrorUrl(candidate("fourth"))]);
  expect(resumed.rows.map((row) => nameOf(row.imageId))).toEqual([
    "first",
    "fourth",
  ]);
});

const imageResponse = (
  body: ConstructorParameters<typeof Response>[0],
  headers: Record<string, string> = {},
) =>
  new Response(body, { headers: { "content-type": "image/jpeg", ...headers } });

const streamOf = (bytes: number) => {
  let left = bytes;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const size = Math.min(left, 1024 * 1024);
      left -= size;
      if (size > 0) controller.enqueue(new Uint8Array(size));
      else controller.close();
    },
  });
};

test("S4: fetchImage refuses a response that declares more than the size limit", async () => {
  vi.stubGlobal("fetch", async () =>
    imageResponse(new Uint8Array(8), { "content-length": "34359738368" }),
  );

  await expect(
    fetchImage("https://photos.example/big.jpg", noWait),
  ).rejects.toThrow("34359738368");
});

test("S4: fetchImage stops reading at the size limit when the length is missing or wrong", async () => {
  vi.stubGlobal("fetch", async () =>
    imageResponse(streamOf(maxPhotoBytes + 1)),
  );
  await expect(
    fetchImage("https://photos.example/unsized.jpg", noWait),
  ).rejects.toThrow(String(maxPhotoBytes));

  vi.stubGlobal("fetch", async () =>
    imageResponse(streamOf(maxPhotoBytes + 1), { "content-length": "10" }),
  );
  await expect(
    fetchImage("https://photos.example/lying.jpg", noWait),
  ).rejects.toThrow(String(maxPhotoBytes));
});

test("fetchImage reads a photo under the limit", async () => {
  vi.stubGlobal("fetch", async () => imageResponse(streamOf(3000)));

  expect(
    (await fetchImage("https://photos.example/small.jpg", noWait)).length,
  ).toBe(3000);
});

test("fetchImage waits as the host asks on HTTP 429, then stops with RateLimited", async () => {
  const waits: number[] = [];
  let calls = 0;
  vi.stubGlobal("fetch", async () => {
    calls += 1;
    return new Response("slow down", {
      status: 429,
      headers: calls === 1 ? { "retry-after": "7" } : {},
    });
  });

  await expect(
    fetchImage("https://photos.example/limited.jpg", {
      ...noWait,
      sleep: async (ms: number) => {
        waits.push(ms);
      },
    }),
  ).rejects.toThrow(RateLimited);
  expect(waits).toEqual([7_000, 120_000, 180_000, 240_000]);
});

test("fetchImage cuts off a response that never ends when its deadline passes", async () => {
  let calls = 0;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    calls += 1;
    const signal = init?.signal;
    return imageResponse(
      new ReadableStream({
        start(controller) {
          if (!signal) return;
          if (signal.aborted) controller.error(signal.reason);
          signal.addEventListener("abort", () =>
            controller.error(signal.reason),
          );
        },
      }),
    );
  });

  await expect(
    fetchImage("https://photos.example/stuck.jpg", {
      sleep: async () => undefined,
      deadline: () =>
        AbortSignal.abort(new DOMException("deadline passed", "TimeoutError")),
    }),
  ).rejects.toThrow("deadline passed");
  expect(calls).toBe(5);
});

test("mirrorUrl points at the split folder of the CVDF mirror", () => {
  expect(mirrorUrl({ split: "train", imageId: "25e55c613c5d2db0" })).toBe(
    "https://open-images-dataset.s3.amazonaws.com/train/25e55c613c5d2db0.jpg",
  );
});
