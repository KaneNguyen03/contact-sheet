import { createHash } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  entriesFrom,
  fixtureData,
  rebuildImageSources,
  startWorker,
  type ManifestFields,
} from "./fixtures.ts";
import {
  seed,
  type SeedBindings,
  type SeedBucket,
  type SeedDatabase,
} from "./store.ts";

let worker: Awaited<ReturnType<typeof startWorker>>;
const dataDirs: string[] = [];

beforeAll(async () => {
  worker = await startWorker();
});

afterAll(async () => {
  await worker.server.close();
  for (const dir of dataDirs) rmSync(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await worker.reset();
});

const budget = 100_000;

const sha256 = (data: Uint8Array) =>
  createHash("sha256").update(data).digest("hex");

const freshFixture = async () => {
  const fixture = await fixtureData(8);
  dataDirs.push(fixture.dataDir);
  return fixture;
};

const changeFile = async (
  fixture: Awaited<ReturnType<typeof fixtureData>>,
  index: number,
): Promise<ManifestFields[]> => {
  const row = fixture.rows[index] as ManifestFields;
  const data = await sharp({
    create: {
      width: 900,
      height: 700,
      channels: 3,
      background: { r: 250, g: 20, b: 120 },
    },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
  writeFileSync(join(fixture.photosDir, `${String(row.imageId)}.jpg`), data);
  return fixture.rows.map((other, at) =>
    at === index
      ? { ...other, width: 900, height: 700, sha256: sha256(data) }
      : other,
  );
};

const all = async <Row = Record<string, unknown>>(query: string) =>
  (await worker.env.DB.prepare(query).all<Row>()).results;

const bucketKeys = async () => {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await worker.env.PICTURES.list({
      prefix: "corpus/",
      include: ["customMetadata"],
      ...(cursor ? { cursor } : {}),
    });
    keys.push(...page.objects.map((object) => object.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys.sort();
};

const namedKeys = async () =>
  (
    await all<{ id: string; large_sha256: string; thumb_sha256: string }>(
      "SELECT id, large_sha256, thumb_sha256 FROM images",
    )
  )
    .flatMap((row) => [
      `corpus/${row.id}/${row.large_sha256}.jpg`,
      `corpus/${row.id}/${row.thumb_sha256}.jpg`,
    ])
    .sort();

interface Sources {
  id: string;
  thumb: string;
  large: string;
}

const sourcesOf = async (): Promise<Sources[]> => {
  const page = (await (
    await worker.server.fetch("/api/photos?limit=72")
  ).json()) as { photos: { id: string }[] };
  return Promise.all(
    page.photos.map(async ({ id }) => {
      const photo = (await (
        await worker.server.fetch(`/api/photos/${id}`)
      ).json()) as { pictures: Record<"thumb" | "large", { src: string }> };
      return {
        id,
        thumb: photo.pictures.thumb.src,
        large: photo.pictures.large.src,
      };
    }),
  );
};

const falseAnswers = async (src: string) => {
  const problems: string[] = [];
  const got = await worker.server.fetch(src);
  const body = new Uint8Array(await got.arrayBuffer());
  const tag = got.headers.get("etag");
  if (got.status !== 200) problems.push(`${src}: GET ${got.status}`);
  if (tag !== `"${sha256(body)}"`) problems.push(`${src}: GET tag ${tag}`);
  if (got.headers.get("content-length") !== String(body.byteLength)) {
    problems.push(`${src}: GET length`);
  }
  const head = await worker.server.fetch(src, { method: "HEAD" });
  await head.arrayBuffer();
  if (head.headers.get("etag") !== tag) problems.push(`${src}: HEAD tag`);
  if (head.headers.get("content-length") !== String(body.byteLength)) {
    problems.push(`${src}: HEAD length`);
  }
  const ranged = await worker.server.fetch(src, {
    headers: { Range: "bytes=0-9", "If-Range": tag ?? "" },
  });
  const part = new Uint8Array(await ranged.arrayBuffer());
  if (
    ranged.status !== 206 ||
    ranged.headers.get("content-range") !== `bytes 0-9/${body.byteLength}` ||
    sha256(part) !== sha256(body.slice(0, 10))
  ) {
    problems.push(`${src}: range`);
  }
  return problems;
};

const everyAnswerTrue = async (sources: readonly Sources[]) =>
  (
    await Promise.all(
      sources.flatMap((source) => [
        falseAnswers(source.thumb),
        falseAnswers(source.large),
      ]),
    )
  ).flat();

const watching = (
  bindings: SeedBindings,
  read: () => Promise<void>,
): SeedBindings => ({
  DB: {
    prepare: (query) => bindings.DB.prepare(query),
    batch: async (statements) => {
      await read();
      return bindings.DB.batch(statements);
    },
  },
  PICTURES: {
    list: (options) => bindings.PICTURES.list(options),
    put: async (key, value, options) => {
      const stored = await bindings.PICTURES.put(key, value, options);
      await read();
      return stored;
    },
    delete: (keys) => bindings.PICTURES.delete(keys),
  },
});

describe("a picture that changes", () => {
  it("is never served under another picture's tag, length or year of caching, between the bucket and the row or after both", async () => {
    const fixture = await freshFixture();
    await seed(worker.env, await entriesFrom(fixture.rows, fixture.photosDir), {
      budget,
    });
    const before = await sourcesOf();
    const changed = await changeFile(fixture, 0);
    const meanwhile: string[] = [];
    const report = await seed(
      watching(worker.env, async () => {
        meanwhile.push(...(await everyAnswerTrue(before)));
      }),
      await entriesFrom(changed, fixture.photosDir),
      { budget },
    );
    expect(report).toMatchObject({ changed: 1, picturesWritten: 2 });
    expect(meanwhile).toEqual([]);
    expect(await everyAnswerTrue(before)).toEqual([]);
    expect(await everyAnswerTrue(await sourcesOf())).toEqual([]);
    expect(await bucketKeys()).toEqual(await namedKeys());
  });

  const stops = [
    ["between the bucket and the rows", "batch"],
    ["between the rows and the sweep", "list"],
    ["while the sweep deletes", "delete"],
  ] as const;

  it.each(stops)(
    "stopped %s, leaves every address true, and the next run finishes as one run would",
    async (_where, failing) => {
      const fixture = await freshFixture();
      await seed(
        worker.env,
        await entriesFrom(fixture.rows, fixture.photosDir),
        { budget },
      );
      const changed = (await changeFile(fixture, 0)).slice(0, 7);
      const wanted = await entriesFrom(changed, fixture.photosDir);
      let puts = 0;
      let lists = 0;
      let failed = false;
      const fail = () => {
        failed = true;
        throw new Error(`stopped at ${failing}`);
      };
      const db: SeedDatabase = {
        prepare: (query) => worker.env.DB.prepare(query),
        batch: (statements) =>
          failing === "batch" && puts > 0 && !failed
            ? fail()
            : worker.env.DB.batch(statements),
      };
      const bucket: SeedBucket = {
        list: (options) => {
          lists += 1;
          return failing === "list" && lists > 1 && !failed
            ? fail()
            : worker.env.PICTURES.list(options);
        },
        put: (key, value, options) => {
          puts += 1;
          return worker.env.PICTURES.put(key, value, options);
        },
        delete: async (keys) => {
          if (failing === "delete" && !failed) {
            await worker.env.PICTURES.delete(keys.slice(0, 1));
            fail();
          }
          return worker.env.PICTURES.delete(keys);
        },
      };
      await expect(
        seed({ DB: db, PICTURES: bucket }, wanted, { budget }),
      ).rejects.toThrow(`stopped at ${failing}`);
      expect(await everyAnswerTrue(await sourcesOf())).toEqual([]);

      const finished = await seed(worker.env, wanted, { budget });
      expect(finished.stopped).toBe(false);
      const after = {
        rows: await all("SELECT * FROM images ORDER BY position"),
        keys: await bucketKeys(),
      };
      expect(after.keys).toEqual(await namedKeys());
      expect(await everyAnswerTrue(await sourcesOf())).toEqual([]);
      const again = await seed(worker.env, wanted, { budget });
      expect(again).toMatchObject({
        rowsWritten: 0,
        picturesWritten: 0,
        picturesRemoved: 0,
      });

      await worker.reset();
      await seed(worker.env, wanted, { budget });
      expect({
        rows: await all("SELECT * FROM images ORDER BY position"),
        keys: await bucketKeys(),
      }).toEqual(after);
    },
  );

  it("counts as removed only the pictures that were in the bucket", async () => {
    const fixture = await freshFixture();
    const entries = await entriesFrom(fixture.rows, fixture.photosDir);
    await seed(worker.env, entries, { budget });
    const gone = String(fixture.rows[7]?.imageId);
    const theirs = (await bucketKeys()).filter((key) =>
      key.startsWith(`corpus/${gone}/`),
    );
    await worker.env.PICTURES.delete(theirs);
    const report = await seed(worker.env, entries.slice(0, 7), { budget });
    expect(report).toMatchObject({ removed: 1, picturesRemoved: 0 });
  });

  it("leaves the picture of a photo another origin stored, since its row names it", async () => {
    const fixture = await freshFixture();
    const entries = await entriesFrom(fixture.rows, fixture.photosDir);
    await seed(worker.env, entries, { budget });
    await rebuildImageSources(worker.env.DB, ["open-images-v7", "upload"]);
    const upload = "0123456789abcdef";
    const picture = new Uint8Array(
      await sharp({
        create: { width: 64, height: 48, channels: 3, background: "#123456" },
      })
        .jpeg()
        .toBuffer(),
    );
    const hash = sha256(picture);
    await worker.env.PICTURES.put(`corpus/${upload}/${hash}.jpg`, picture, {
      sha256: hash,
      httpMetadata: { contentType: "image/jpeg" },
      customMetadata: { sha256: hash },
    });
    await worker.env.DB.batch([
      worker.env.DB.prepare(
        "INSERT INTO image_sources VALUES (?1, 'upload', 'A visitor', 'https://example.com/a', 'https://example.com/a/1', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/', 0)",
      ).bind(upload),
      worker.env.DB.prepare(
        `INSERT INTO images VALUES (1, ?1, 'Mine', 'My own stall.', '[{"id":"/m/01kfp5","name":"Skewer"}]', 'Skewer', 64, 48, ?2, ?3, 64, 48, ?2, ?3)`,
      ).bind(upload, hash, picture.byteLength),
    ]);
    await seed(worker.env, entries, { budget });
    expect(await bucketKeys()).toContain(`corpus/${upload}/${hash}.jpg`);
    expect(
      await all("SELECT id FROM images WHERE id = '0123456789abcdef'"),
    ).toHaveLength(1);
  });

  it("remakes every thumbnail when the recipe changes, and no address is false meanwhile", async () => {
    const fixture = await freshFixture();
    const entries = await entriesFrom(fixture.rows, fixture.photosDir);
    await seed(worker.env, entries, { budget });
    const before = await sourcesOf();
    vi.resetModules();
    vi.doMock("./pictures.ts", async (importOriginal) => {
      const real = await importOriginal<typeof import("./pictures.ts")>();
      return {
        ...real,
        thumbRecipe: `${real.thumbRecipe}-and-one-byte`,
        makeThumb: async (large: Uint8Array) => {
          const made = await real.makeThumb(large);
          const data = new Uint8Array([...made.data, 0]);
          return {
            ...made,
            data,
            sha256: sha256(data),
            bytes: data.byteLength,
          };
        },
      };
    });
    try {
      const { seed: seedWithNewRecipe } = await import("./store.ts");
      const meanwhile: string[] = [];
      const report = await seedWithNewRecipe(
        watching(worker.env, async () => {
          meanwhile.push(...(await everyAnswerTrue(before)));
        }),
        entries,
        { budget },
      );
      expect(report).toMatchObject({ changed: 8, picturesWritten: 8 });
      expect(meanwhile).toEqual([]);
      expect(await everyAnswerTrue(await sourcesOf())).toEqual([]);
      expect(await bucketKeys()).toEqual(await namedKeys());
      expect(await bucketKeys()).toHaveLength(16);
    } finally {
      vi.doUnmock("./pictures.ts");
      vi.resetModules();
    }
  }, 360_000);
});
