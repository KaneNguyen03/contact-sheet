import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { labelsOf, searchDrift, startWorker } from "../../seed/fixtures.ts";

let worker: Awaited<ReturnType<typeof startWorker>>;

beforeAll(async () => {
  worker = await startWorker();
});

afterAll(async () => {
  await worker.server.close();
});

beforeEach(async () => {
  await worker.reset();
});

const run = (query: string, ...values: unknown[]) =>
  worker.env.DB.prepare(query)
    .bind(...values)
    .all<Record<string, unknown>>();

const source = (fields: Record<string, unknown> = {}) => {
  const row = {
    image_id: "aaaaaaaaaaaaaaaa",
    origin: "open-images-v7",
    author: "Someone",
    author_profile_url: "https://www.flickr.com/people/someone/",
    landing_url: "https://www.flickr.com/photos/someone/1",
    license_name: "CC BY 2.0",
    license_url: "https://creativecommons.org/licenses/by/2.0/",
    rotation: 0,
    ...fields,
  };
  return run(
    `INSERT INTO image_sources (${Object.keys(row).join(", ")}) VALUES (${Object.keys(
      row,
    )
      .map(() => "?")
      .join(", ")})`,
    ...Object.values(row),
  );
};

const image = (fields: Record<string, unknown> = {}) => {
  const row = {
    position: 1,
    id: "aaaaaaaaaaaaaaaa",
    title: "A stall",
    caption: "Skewers on a grill at a night market.",
    labels: JSON.stringify([labelsOf.skewer, labelsOf.food]),
    tag: "Skewer",
    width: 1024,
    height: 768,
    large_sha256: "a".repeat(64),
    large_bytes: 1000,
    thumb_width: 640,
    thumb_height: 480,
    thumb_sha256: "b".repeat(64),
    thumb_bytes: 500,
    ...fields,
  };
  return run(
    `INSERT INTO images (${Object.keys(row).join(", ")}) VALUES (${Object.keys(
      row,
    )
      .map(() => "?")
      .join(", ")})`,
    ...Object.values(row),
  );
};

const refused = async (attempt: Promise<unknown>) => {
  await expect(attempt).rejects.toThrow(/constraint failed|keeps its id/i);
};

describe("the schema keeps a wrong row out on its own", () => {
  it("stores a photo only after its author, licence and source link", async () => {
    await refused(image());
    await source();
    await image();
    expect((await run("SELECT id FROM images")).results).toEqual([
      { id: "aaaaaaaaaaaaaaaa" },
    ]);
  });

  it("refuses an id with odd characters", async () => {
    for (const image_id of [
      "AAAAAAAAAAAAAAAA",
      "aaaaaaaaaaaaaaa",
      "../../etc/passwd",
      "aaaaaaaaaaaaaaa\u00e9",
    ]) {
      await refused(source({ image_id }));
    }
  });

  it("refuses an author with markup, a line break or nothing, and keeps one that only looks like markup", async () => {
    for (const author of [
      "<img src=x onerror=alert(1)>",
      "Some\none",
      "  ",
      "x".repeat(201),
    ]) {
      await refused(source({ author }));
    }
    await source({ author: ">littleyiye< <3 MTS<:U" });
  });

  it("refuses a link that is javascript:, holds a space or leaves http", async () => {
    for (const landing_url of [
      "javascript:alert(1)",
      "https://a b",
      "data:text/html,x",
      "ftp://x/y",
      "https://",
    ]) {
      await refused(source({ landing_url }));
    }
    await source({ landing_url: "http://www.flickr.com/photos/someone/1" });
  });

  it("refuses another licence's name beside the CC BY deed", async () => {
    await refused(source({ license_name: "CC BY-SA 2.0" }));
  });

  it("refuses a NUL, which would end the other checks, and the C1 control characters, in every text it checks", async () => {
    await source();
    await source({ image_id: "bbbbbbbbbbbbbbbb" });
    await image();
    await run(
      "INSERT INTO comments (image_id, body, created_at) VALUES ('aaaaaaaaaaaaaaaa', 'Nice', '2026-12-27T10:00:00Z')",
    );
    const tails = [
      "char(0) || '<img src=x onerror=alert(1)>'",
      "char(0) || replace(hex(zeroblob(2500)), '0', 'x')",
      "char(133)",
      "char(155)",
    ];
    const updates = [
      ["image_sources", "author", "image_id = 'aaaaaaaaaaaaaaaa'"],
      ["image_sources", "author_profile_url", "image_id = 'aaaaaaaaaaaaaaaa'"],
      ["image_sources", "landing_url", "image_id = 'aaaaaaaaaaaaaaaa'"],
      ["image_sources", "image_id", "image_id = 'bbbbbbbbbbbbbbbb'"],
      ["images", "title", "id = 'aaaaaaaaaaaaaaaa'"],
      ["images", "caption", "id = 'aaaaaaaaaaaaaaaa'"],
      ["images", "tag", "id = 'aaaaaaaaaaaaaaaa'"],
      ["images", "large_sha256", "id = 'aaaaaaaaaaaaaaaa'"],
      ["comments", "body", "id = 1"],
    ];
    const accepted: string[] = [];
    for (const [table, column, where] of updates) {
      for (const tail of tails) {
        const changed = await run(
          `UPDATE ${table} SET ${column} = ${column} || ${tail} WHERE ${where}`,
        ).then(
          (result) => result.meta.rows_written,
          () => 0,
        );
        if (changed) accepted.push(`${table}.${column} with ${tail}`);
      }
    }
    expect(accepted).toEqual([]);
    await refused(
      source({ image_id: "dddddddddddddddd", author: "Ann\u0000<img src=x>" }),
    );
    await refused(
      source({ image_id: "dddddddddddddddd", author: "Ann\u0085" }),
    );
    await source({ image_id: "cccccccccccccccc", author: "Ana Lucía 李" });
  });

  it("refuses another licence and a rotation the dataset never gives", async () => {
    await refused(
      source({
        license_url: "https://creativecommons.org/licenses/by-nc/2.0/",
      }),
    );
    await refused(source({ rotation: 45 }));
  });

  it("refuses a caption of 5,000 characters, an empty one and one with markup", async () => {
    await source();
    for (const caption of ["x".repeat(5000), " ", "A <script>x</script>"]) {
      await refused(image({ caption }));
    }
  });

  it("refuses two photos with one picture", async () => {
    await source();
    await source({ image_id: "bbbbbbbbbbbbbbbb" });
    await image();
    await refused(image({ position: 2, id: "bbbbbbbbbbbbbbbb" }));
  });

  it("refuses labels that are not a list, sizes out of range and a thumbnail larger than its photo", async () => {
    await source();
    for (const fields of [
      { labels: "Skewer" },
      { labels: "[]" },
      { width: 0 },
      { width: 1601 },
      { thumb_width: 2000 },
      { large_sha256: "A".repeat(64) },
      { large_bytes: 0 },
    ]) {
      await refused(image(fields));
    }
  });

  it("refuses to move a photo or change its id, even one under no filter", async () => {
    await source();
    await source({ image_id: "bbbbbbbbbbbbbbbb" });
    await image({ labels: JSON.stringify([labelsOf.food]) });
    await refused(
      run("UPDATE images SET position = 9 WHERE id = 'aaaaaaaaaaaaaaaa'"),
    );
    await refused(
      run(
        "UPDATE images SET id = 'bbbbbbbbbbbbbbbb' WHERE id = 'aaaaaaaaaaaaaaaa'",
      ),
    );
    await run(
      "UPDATE images SET position = 1, id = 'aaaaaaaaaaaaaaaa' WHERE id = 'aaaaaaaaaaaaaaaa'",
    );
  });

  it("refuses a comment with a malformed time or one removed before it was written", async () => {
    await source();
    await image();
    const comment = (created: string, removed: string | null) =>
      run(
        "INSERT INTO comments (image_id, body, created_at, removed_at) VALUES ('aaaaaaaaaaaaaaaa', 'Nice', ?, ?)",
        created,
        removed,
      );
    await refused(comment("2026-12-27 10:00", null));
    await refused(comment("2026-12-27T10:00:00Z", "2026-12-26T10:00:00Z"));
    await refused(
      run(
        "INSERT INTO comments (image_id, body, created_at) VALUES ('bbbbbbbbbbbbbbbb', 'x', '2026-12-27T10:00:00Z')",
      ),
    );
    await comment("2026-12-27T10:00:00Z", null);
  });
});

describe("the schema keeps filters, counts and search true to the photos", () => {
  const counts = async () =>
    Object.fromEntries(
      (await run("SELECT slug, photo_count FROM gallery_filters")).results.map(
        (row) => [row.slug, row.photo_count],
      ),
    );

  it("follows a photo's labels into its filters and counts, and a removal back out", async () => {
    await source();
    await image({
      labels: JSON.stringify([
        labelsOf.skewer,
        labelsOf.noodle,
        labelsOf.skewer,
      ]),
    });
    expect(await counts()).toMatchObject({
      all: 1,
      skewer: 1,
      noodle: 1,
      taco: 0,
    });
    await run(
      "UPDATE images SET labels = ? WHERE id = 'aaaaaaaaaaaaaaaa'",
      JSON.stringify([labelsOf.taco]),
    );
    expect(await counts()).toMatchObject({
      all: 1,
      skewer: 0,
      noodle: 0,
      taco: 1,
    });
    expect((await run("SELECT filter FROM image_filters")).results).toEqual([
      { filter: "taco" },
    ]);
    await run("DELETE FROM image_sources WHERE image_id = 'aaaaaaaaaaaaaaaa'");
    expect(await counts()).toMatchObject({ all: 0, taco: 0 });
    expect((await run("SELECT * FROM image_filters")).results).toEqual([]);
  });

  it("indexes title, caption and shown comments for keyword search, and drops removed ones", async () => {
    await source();
    await image({ title: "Bánh mì cart" });
    const match = async (words: string) =>
      (
        await run(
          "SELECT rowid FROM search_fts WHERE search_fts MATCH ?",
          words,
        )
      ).results.length;
    expect(await match("banh")).toBe(1);
    expect(await match("grilled")).toBe(1);
    await run(
      "INSERT INTO comments (image_id, body, created_at) VALUES ('aaaaaaaaaaaaaaaa', 'This is Hoi An', '2026-12-27T10:00:00Z')",
    );
    expect(await match("hoi")).toBe(1);
    await run("UPDATE comments SET removed_at = '2026-12-27T11:00:00Z'");
    expect(await match("hoi")).toBe(0);
    await run(
      "UPDATE images SET caption = 'Noodles in a bowl.' WHERE id = 'aaaaaaaaaaaaaaaa'",
    );
    expect(await match("grilled")).toBe(0);
    await run("DELETE FROM image_sources WHERE image_id = 'aaaaaaaaaaaaaaaa'");
    expect((await run("SELECT rowid FROM search_fts")).results).toEqual([]);
  });

  it("keeps search_fts equal to the photos and their shown comments after every kind of write", async () => {
    const db = worker.env.DB;
    const other = "bbbbbbbbbbbbbbbb";
    const writes: [string, () => Promise<unknown>][] = [
      [
        "a photo added",
        async () => {
          await source();
          await image();
          await source({ image_id: other });
          await image({
            position: 2,
            id: other,
            title: "Other",
            large_sha256: "c".repeat(64),
          });
        },
      ],
      [
        "a title changed",
        () =>
          run("UPDATE images SET title = 'Night stall' WHERE id = ?", other),
      ],
      [
        "a caption changed",
        () =>
          run(
            "UPDATE images SET caption = 'Pho in a bowl.' WHERE id = ?",
            other,
          ),
      ],
      [
        "title and caption changed together",
        () =>
          run(
            "UPDATE images SET title = 'Phở', caption = 'Broth.' WHERE id = ?",
            other,
          ),
      ],
      [
        "labels changed",
        () =>
          run(
            "UPDATE images SET labels = ? WHERE id = ?",
            JSON.stringify([labelsOf.taco]),
            other,
          ),
      ],
      [
        "a comment written",
        () =>
          run(
            "INSERT INTO comments (image_id, body, created_at) VALUES (?, 'First word', '2026-12-27T10:00:00Z')",
            other,
          ),
      ],
      [
        "a second comment written",
        () =>
          run(
            "INSERT INTO comments (image_id, body, created_at) VALUES (?, 'Second word', '2026-12-27T10:01:00Z')",
            other,
          ),
      ],
      [
        "a comment written as removed",
        () =>
          run(
            "INSERT INTO comments (image_id, body, created_at, removed_at) VALUES (?, 'Never shown', '2026-12-27T10:02:00Z', '2026-12-27T10:02:00Z')",
            other,
          ),
      ],
      [
        "a comment edited",
        () =>
          run(
            "UPDATE comments SET body = 'First words' WHERE body = 'First word'",
          ),
      ],
      [
        "a comment removed",
        () =>
          run(
            "UPDATE comments SET removed_at = '2026-12-27T11:00:00Z' WHERE body = 'Second word'",
          ),
      ],
      [
        "a removal undone",
        () =>
          run(
            "UPDATE comments SET removed_at = NULL WHERE body = 'Second word'",
          ),
      ],
      [
        "a comment moved to another photo",
        () =>
          run(
            "UPDATE comments SET image_id = 'aaaaaaaaaaaaaaaa' WHERE body = 'Second word'",
          ),
      ],
      [
        "a comment deleted",
        () => run("DELETE FROM comments WHERE body = 'First words'"),
      ],
      [
        "a photo removed with its comments",
        () =>
          run("DELETE FROM image_sources WHERE image_id = 'aaaaaaaaaaaaaaaa'"),
      ],
      [
        "a photo deleted from images only",
        () => run("DELETE FROM images WHERE id = ?", other),
      ],
    ];
    for (const [write, apply] of writes) {
      await apply();
      expect({ write, drift: await searchDrift(db) }).toEqual({
        write,
        drift: [],
      });
    }
    expect((await run("SELECT count(*) AS n FROM search_fts")).results).toEqual(
      [{ n: 0 }],
    );
  });

  it("sees search rows that drift from their photo", async () => {
    const db = worker.env.DB;
    await source();
    await image();
    await run("UPDATE search_fts SET title = 'Planted' WHERE rowid = 1");
    expect(await searchDrift(db)).toEqual(["photo aaaaaaaaaaaaaaaa"]);
    await run(
      "UPDATE search_fts SET title = 'A stall', comments = 'Ghost' WHERE rowid = 1",
    );
    expect(await searchDrift(db)).toEqual(["photo aaaaaaaaaaaaaaaa"]);
    await run("DELETE FROM search_fts WHERE rowid = 1");
    await run(
      "INSERT INTO search_fts (rowid, title, caption, comments) VALUES (9, 'Stray', 'Row', '')",
    );
    expect(await searchDrift(db)).toEqual([
      "photo aaaaaaaaaaaaaaaa",
      "search row 9",
    ]);
  });

  it("keeps a comment written as removed, and a deleted one, out of keyword search", async () => {
    await source();
    await image();
    const match = async (words: string) =>
      (
        await run(
          "SELECT rowid FROM search_fts WHERE search_fts MATCH ?",
          words,
        )
      ).results.length;
    await run(
      "INSERT INTO comments (image_id, body, created_at, removed_at) VALUES ('aaaaaaaaaaaaaaaa', 'Removed before shown', '2026-12-27T10:00:00Z', '2026-12-27T10:00:00Z')",
    );
    expect(await match("removed")).toBe(0);
    await run(
      "INSERT INTO comments (image_id, body, created_at) VALUES ('aaaaaaaaaaaaaaaa', 'Deleted later', '2026-12-27T10:00:00Z')",
    );
    expect(await match("deleted")).toBe(1);
    await run("DELETE FROM comments WHERE body = 'Deleted later'");
    expect(await match("deleted")).toBe(0);
  });
});
