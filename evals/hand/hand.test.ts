import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { parseJsonLines } from "../../ingest/manifest.ts";
import {
  GoldenProblems,
  goldenFiles,
  goldenSeed,
  handCheckedFile,
} from "../golden/build.ts";
import {
  handCheckedProblems,
  handCheckedWithSplit,
  handQueryProblems,
  type AuthoredHandQuery,
  type HandCheckedQuery,
} from "../golden/hand.ts";
import { seededOrder, splitOf } from "../golden/seeded.ts";
import {
  evalSeed,
  loadGolden,
  runMethod,
  scorePart,
  type Golden,
  type RetrievalResults,
} from "../harness/harness.ts";
import type { MethodFactory, SearchMethod } from "../harness/method.ts";
import { registeredMethods } from "../harness/methods.ts";
import { resultsMarkdown } from "../harness/report.ts";
import { GradeConflicts, handCheckedJsonl, ingestLabels } from "./ingest.ts";
import { labellingHtml, thumbnail, thumbnailSide } from "./labelling.ts";
import { labelsFile, type Marks, type PageData } from "./labels.ts";
import { poolQueries, poolSeed, type PooledQuery } from "./pool.ts";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const corpusIds = Array.from({ length: 30 }, (_, index) => `p${index + 10}`);

const fixture: Golden = {
  queries: [],
  corpus: corpusIds.map((imageId) => ({ imageId, title: "", caption: "" })),
  heldOut: new Set(["h1", "h2"]),
  rag: [],
  sha256: "fixture",
};
const photos = {
  searchable: new Set(corpusIds),
  heldOut: fixture.heldOut,
};

const authored: AuthoredHandQuery[] = [
  { id: "hand:noodles", text: "noodles", guideline: "Noodles." },
  { id: "hand:photo", queryImageId: "h1", guideline: "Like the photo." },
  {
    id: "hand:photo-text",
    text: "but grilled",
    queryImageId: "h2",
    guideline: "Grilled.",
  },
];

const scripted =
  (
    name: string,
    lists: Record<string, readonly string[]>,
    inputs: SearchMethod["inputs"] = ["text", "image"],
  ): MethodFactory =>
  () => ({
    name,
    inputs,
    search: ({ text, queryImageId }) =>
      (lists[`${queryImageId ?? ""}|${text ?? ""}`] ?? []).map((imageId) => ({
        imageId,
      })),
  });

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => `p${from + index}`);

const firstNoodles = range(10, 21);
const secondNoodles = ["p15", ...range(30, 38).reverse(), "p39", "p25"];
const first = scripted("first", {
  "|noodles": firstNoodles,
  "h1|": ["p10", "p11", "h1", "unknown", "p12"],
  "h2|but grilled": ["p20"],
});
const second = scripted(
  "second",
  { "|noodles": secondNoodles, "h2|but grilled": ["p21"] },
  ["text"],
);

const pooledOf = async (
  factories: readonly MethodFactory[],
  judged: readonly HandCheckedQuery[] = [],
) =>
  new Map(
    (await poolQueries(authored, fixture, factories, judged)).map((item) => [
      item.query.id,
      item,
    ]),
  );

describe("pooling", () => {
  test("pools the union of each method's first ten searchable results, without repeats, held-out or unknown photos, and only from methods that take the query's inputs", async () => {
    const pooled = await pooledOf([first, second]);
    expect(pooled.get("hand:noodles")?.pool).toEqual([
      ...range(10, 19),
      ...range(30, 38),
    ]);
    expect(pooled.get("hand:photo")?.pool).toEqual(["p10", "p11", "p12"]);
    expect(pooled.get("hand:photo-text")?.pool).toEqual(["p20"]);
  });

  test("shows the photos in a seeded order of query and photo alone, the same whichever method returned them and at what rank", async () => {
    const pooled = await pooledOf([first, second]);
    const swapped = await pooledOf([
      scripted("a", { "|noodles": secondNoodles.slice(0, 10).reverse() }),
      scripted("b", { "|noodles": firstNoodles.slice(0, 10).reverse() }),
    ]);
    const shown = pooled.get("hand:noodles")?.toJudge ?? [];
    expect(shown).toEqual(
      seededOrder(
        pooled.get("hand:noodles")?.pool ?? [],
        `${poolSeed}:hand:noodles`,
        (id) => id,
      ),
    );
    expect(swapped.get("hand:noodles")?.toJudge).toEqual(shown);
    expect(shown).not.toEqual([...shown].sort());
  });

  test("a re-pool after a new method lands keeps every judgement, shows again only the unjudged photos, and adds the new method's photos", async () => {
    const pageOf = (pooled: Map<string, PooledQuery>): PageData => ({
      key: "round",
      queries: authored.map((query) => ({
        ...query,
        photos: (pooled.get(query.id)?.toJudge ?? []).map((imageId) => ({
          imageId,
          src: "",
        })),
      })),
    });
    const download = (data: PageData, marks: Marks) =>
      JSON.parse(JSON.stringify(labelsFile(data, marks)));

    const firstRound = await pooledOf([first]);
    const judged = ingestLabels(
      download(pageOf(firstRound), {
        "hand:noodles": { p10: 2, p11: 0, p12: "skip" },
      }),
      authored,
      [],
      photos,
    ).queries;
    const secondRound = await pooledOf([first, second], judged);
    const noodles = secondRound.get("hand:noodles");
    expect(noodles?.pool).toEqual([...range(10, 19), ...range(30, 38)]);
    expect([...(noodles?.toJudge ?? [])].sort()).toEqual([
      ...range(12, 19),
      ...range(30, 38),
    ]);

    const merged = ingestLabels(
      download(pageOf(secondRound), { "hand:noodles": { p34: 1 } }),
      authored,
      judged,
      photos,
    ).queries;
    const mergedNoodles = merged.find((query) => query.id === "hand:noodles");
    expect(mergedNoodles?.relevant).toEqual({ p10: 2, p11: 0, p34: 1 });
    expect(mergedNoodles?.pool).toEqual(noodles?.pool);
  });

  test("a re-pool keeps photos pooled earlier that no method returns any more", async () => {
    const judged: HandCheckedQuery[] = [
      {
        id: "hand:noodles",
        type: "hand",
        text: "noodles",
        pool: ["p25", "p39"],
        relevant: { p39: 1 },
      },
    ];
    const noodles = (await pooledOf([first], judged)).get("hand:noodles");
    expect(noodles?.pool).toEqual([...range(10, 19), "p25", "p39"]);
    expect(noodles?.toJudge).toContain("p25");
    expect(noodles?.toJudge).not.toContain("p39");
  });

  test("refuses to pool a query whose text changed after it was judged", async () => {
    const judged: HandCheckedQuery[] = [
      {
        id: "hand:noodles",
        type: "hand",
        text: "rice",
        pool: ["p10"],
        relevant: { p10: 1 },
      },
    ];
    await expect(pooledOf([first], judged)).rejects.toThrow(
      /hand:noodles: changed since it was judged/,
    );
  });
});

const page: PageData = {
  key: "test-page",
  queries: [
    {
      id: "hand:noodles",
      text: "noodles",
      guideline: "Noodles.",
      photos: ["p10", "p11", "p12", "p13"].map((imageId) => ({
        imageId,
        src: "",
      })),
    },
    {
      id: "hand:photo",
      queryImageId: "h1",
      queryPhoto: "",
      guideline: "Like the photo.",
      photos: ["p14", "p15"].map((imageId) => ({ imageId, src: "" })),
    },
  ],
};
const marks: Marks = {
  "hand:noodles": { p10: 2, p11: 0, p12: "skip" },
  "hand:photo": { p15: 1 },
};
const downloaded = () => JSON.parse(JSON.stringify(labelsFile(page, marks)));

describe("ingest", () => {
  test("the page's downloaded file round-trips: every shown photo joins the pool, graded ones keep their grade, skipped and untouched ones stay unjudged", () => {
    const {
      queries,
      page: key,
      added,
    } = ingestLabels(downloaded(), authored, [], photos);
    expect(key).toBe("test-page");
    expect(added).toBe(3);
    expect(queries).toEqual([
      {
        id: "hand:noodles",
        type: "hand",
        text: "noodles",
        pool: ["p10", "p11", "p12", "p13"],
        relevant: { p10: 2, p11: 0 },
      },
      {
        id: "hand:photo",
        type: "hand",
        queryImageId: "h1",
        pool: ["p14", "p15"],
        relevant: { p15: 1 },
      },
    ]);
    expect(parseJsonLines(handCheckedJsonl(queries))).toEqual(queries);
  });

  const refused = (change: (file: ReturnType<typeof downloaded>) => void) => {
    const file = downloaded();
    change(file);
    try {
      ingestLabels(file, authored, [], photos);
    } catch (error) {
      if (error instanceof GoldenProblems) return error.problems.join("\n");
      throw error;
    }
    return "accepted";
  };

  test("refuses a held-out photo graded relevant", () => {
    expect(
      refused((file) => {
        file.queries[0].shown.push("h2");
        file.queries[0].grades.h2 = 2;
      }),
    ).toMatch(/hand:noodles: graded photo h2 is held out/);
  });

  test("refuses an identifier that is not a manifest row", () => {
    expect(
      refused((file) => {
        file.queries[0].shown.push("nowhere");
        file.queries[0].grades.nowhere = 0;
      }),
    ).toMatch(/hand:noodles: graded photo nowhere is not a manifest row/);
  });

  test.each([3, -1, 1.5])("refuses the grade %s", (grade) => {
    expect(
      refused((file) => {
        file.queries[0].grades.p13 = grade;
      }),
    ).toMatch(new RegExp(`grade ${grade} of p13 is not 0, 1 or 2`));
  });

  test("refuses a grade of a photo the page did not show, another format, an unknown query and a changed one", () => {
    expect(
      refused((file) => {
        file.queries[0].grades.p20 = 1;
      }),
    ).toMatch(/graded photo p20 was not shown/);
    expect(
      refused((file) => {
        file.format = "something else";
      }),
    ).toMatch(/not a labels file/);
    expect(
      refused((file) => {
        file.queries[0].id = "hand:gone";
      }),
    ).toMatch(/hand:gone: not a query in hand-queries.jsonl/);
    expect(
      refused((file) => {
        file.queries[0].text = "rice";
      }),
    ).toMatch(
      /^hand:noodles: the query in hand-queries.jsonl changed after this page was made/,
    );
  });

  test("the same file twice changes nothing; a file that would change a stored grade is refused with query, photo, stored and new grade, unless overwrite takes the file's grade; a skip never undoes a stored grade", () => {
    const judged = ingestLabels(downloaded(), authored, [], photos).queries;
    const again = ingestLabels(downloaded(), authored, judged, photos);
    expect(again.queries).toEqual(judged);
    expect(again.added).toBe(0);

    const changed = downloaded();
    changed.queries[0].grades.p10 = 0;
    changed.queries[1].grades.p15 = 2;
    let refusal: unknown;
    try {
      ingestLabels(changed, authored, judged, photos);
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toBeInstanceOf(GradeConflicts);
    expect((refusal as GradeConflicts).problems).toEqual([
      "hand:noodles p10: stored grade 2, this file 0",
      "hand:photo p15: stored grade 1, this file 2",
    ]);

    const taken = ingestLabels(changed, authored, judged, photos, {
      overwrite: true,
    });
    expect(taken.replaced).toBe(2);
    expect(taken.queries[0]?.relevant).toEqual({ p10: 0, p11: 0 });

    const older = downloaded();
    delete older.queries[0].grades.p10;
    expect(
      ingestLabels(older, authored, judged, photos).queries[0]?.relevant,
    ).toEqual({ p10: 2, p11: 0 });
  });

  test("refuses a query that appears twice in one file", () => {
    expect(
      refused((file) => {
        file.queries.push({ ...file.queries[0], grades: { p10: 0 } });
      }),
    ).toMatch(/^hand:noodles: appears more than once in the file$/m);
  });

  test("names every edited query in one refusal and says how to recover", () => {
    const file = downloaded();
    file.queries[0].text = "rice";
    file.queries[1].queryImageId = "h2";
    let problems: readonly string[] = [];
    try {
      ingestLabels(file, authored, [], photos);
    } catch (error) {
      problems = (error as GoldenProblems).problems;
    }
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(
      /^hand:noodles, hand:photo: the query in hand-queries.jsonl changed after this page was made.*put the old line back.*run pool, which keeps every judgement of the unchanged queries/,
    );
  });

  test("accepts a file from another pool, matching photos by query and identifier, and counts the photos it shows that today's pool does not hold", () => {
    const pools = new Map([
      ["hand:noodles", new Set(["p10", "p11"])],
      ["hand:photo", new Set(["p14", "p15"])],
    ]);
    const ingested = ingestLabels(downloaded(), authored, [], photos, {
      pools,
    });
    expect(ingested.outsidePool).toBe(2);
    expect(ingested.queries[0]?.relevant).toEqual({ p10: 2, p11: 0 });
  });

  test("refuses a file with no page key, and a grade of a photo outside the pool in a stored file", () => {
    expect(
      refused((file) => {
        delete file.page;
      }),
    ).toBe("the file names no page");
    expect(
      handCheckedProblems(
        [
          {
            id: "hand:noodles",
            type: "hand",
            text: "noodles",
            pool: ["p10"],
            relevant: { p10: 1, p11: 2 },
          },
        ],
        photos,
      ),
    ).toEqual(["hand:noodles: graded photo p11 is not in the pool"]);
  });

  test("refuses a query photo that is not held out", () => {
    expect(
      handCheckedProblems(
        [
          {
            id: "hand:photo",
            type: "hand",
            queryImageId: "p10",
            pool: [],
            relevant: {},
          },
        ],
        photos,
      ),
    ).toEqual(["hand:photo: query photo p10 is not held out"]);
  });
});

describe("the harness and the hand-checked file", () => {
  test("unjudged differs from grade 0: both earn nothing, but only grade 0 counts as judged", async () => {
    const golden: Golden = {
      ...fixture,
      queries: ingestLabels(downloaded(), authored, [], photos).queries.map(
        (query) => ({ ...query, split: "test" as const }),
      ),
    };
    const method: SearchMethod = {
      name: "scripted",
      inputs: ["text"],
      search: () => ["p11", "p12", "p10"].map((imageId) => ({ imageId })),
    };
    const results = scorePart(
      method,
      await runMethod(method, golden, "seed"),
      golden,
      "test",
      { seed: "seed", bootstrap: { replicates: 50, confidence: 0.95 } },
    );
    const group = results.groups["hand-text"];
    expect(group?.judged).toEqual({ results: 3, judged: 2 });
    expect(group?.metrics?.["mrr@10"].mean).toBe(rounded(1 / 3));
    expect(results.groups["hand-image"]).toEqual({
      queries: 1,
      applicable: false,
    });
    expect(results.macro.groups).toEqual([]);
    expect(resultsMarkdown(golden, [results], [])).toContain(
      "| scripted | test | Hand-text | 2 of 3 (66.67%) | under-measured (1 unjudged) |",
    );
  });

  test("with no hand-checked file the harness reads what main read, and with one it adds the queries with their part, reports text, image and image-plus-text apart and keeps them out of the macro", async () => {
    const copy = await mkdtemp(join(tmpdir(), "hand-harness-"));
    await mkdir(join(copy, "evals/golden/data"), { recursive: true });
    await mkdir(join(copy, "docs/data"), { recursive: true });
    for (const name of goldenFiles) {
      await copyFile(
        join(repository, "evals/golden/data", name),
        join(copy, "evals/golden/data", name),
      );
    }
    await copyFile(
      join(repository, "docs/data/manifest.jsonl"),
      join(copy, "docs/data/manifest.jsonl"),
    );

    const without = await loadGolden(copy);
    const committed = JSON.parse(
      await readFile(
        join(repository, "evals/results/random.test.json"),
        "utf8",
      ),
    ) as RetrievalResults;
    expect(without.sha256).toBe(committed.goldenSha256);
    expect(without.queries.some((query) => query.type === "hand")).toBe(false);

    const [searchable] = without.corpus;
    const [held] = without.heldOut;
    const handChecked: HandCheckedQuery[] = [
      ["hand:a", { text: "noodles" }],
      ["hand:b", { queryImageId: held }],
      ["hand:c", { text: "grilled", queryImageId: held }],
    ].map(([id, inputs]) => ({
      id: id as string,
      type: "hand",
      ...(inputs as object),
      pool: [searchable?.imageId ?? ""],
      relevant: { [searchable?.imageId ?? ""]: 2 },
    }));
    await writeFile(
      join(copy, "evals/golden/data", handCheckedFile),
      handCheckedWithSplit(handChecked, goldenSeed, 0.4)
        .map((query) => `${JSON.stringify(query)}\n`)
        .join(""),
    );
    const withFile = await loadGolden(copy);
    expect(withFile.sha256).not.toBe(without.sha256);
    const hand = withFile.queries.filter((query) => query.type === "hand");
    expect(hand.map((query) => query.split)).toEqual(
      ["hand:a", "hand:b", "hand:c"].map((id) => splitOf(goldenSeed, id, 0.4)),
    );

    const method = registeredMethods[0]?.(withFile.corpus, evalSeed);
    if (!method) throw new Error("no registered method");
    const rankings = await runMethod(method, withFile, evalSeed);
    const settings = {
      seed: evalSeed,
      bootstrap: { replicates: 200, confidence: 0.95 },
    };
    for (const split of ["tune", "test"] as const) {
      const before = scorePart(
        method,
        await runMethod(method, without, evalSeed),
        without,
        split,
        settings,
      );
      const after = scorePart(method, rankings, withFile, split, settings);
      expect(after.macro).toEqual(before.macro);
      for (const name of ["label", "paraphrase", "image"]) {
        expect(after.groups[name]).toEqual(before.groups[name]);
      }
    }
    const groups = ["tune", "test"].flatMap((split) =>
      Object.keys(
        scorePart(method, rankings, withFile, split as "tune", settings).groups,
      ).filter((name) => name.startsWith("hand-")),
    );
    expect(groups.sort()).toEqual([
      "hand-image",
      "hand-image+text",
      "hand-text",
    ]);
  }, 240_000);
});

const rounded = (value: number) => Math.round(value * 10_000) / 10_000;

describe("the labelling page", () => {
  test("is one HTML file holding its script and data, with nothing to fetch and no placeholder left", async () => {
    const html = await labellingHtml({
      key: "k",
      queries: [
        {
          id: "hand:a",
          text: "</script><b>",
          guideline: "g",
          photos: [{ imageId: "p10", src: "data:image/jpeg;base64,AAAA" }],
        },
      ],
    });
    expect(html).not.toMatch(/__PAGE_(DATA|SCRIPT)__/);
    expect(html).not.toMatch(/\bsrc="(?!data:)|https?:\/\/|import\s*\{/);
    expect(html).toContain("function labelsFile(");
    expect(html).toContain("function start(");
    expect(html).toContain("\\u003c/script>\\u003cb>");
    expect(html.match(/<\/script>/g)).toHaveLength(2);
  });

  test("thumbnails are at most 480 pixels on the long side and carry no metadata", async () => {
    const folder = await mkdtemp(join(tmpdir(), "hand-thumbnail-"));
    const path = join(folder, "photo.jpg");
    await sharp({
      create: { width: 1024, height: 640, channels: 3, background: "#c33" },
    })
      .withExif({ IFD0: { Artist: "someone", ImageDescription: "a caption" } })
      .jpeg()
      .toFile(path);
    expect((await sharp(path).metadata()).exif).toBeDefined();
    const { src: url, width, height } = await thumbnail(path);
    const data = Buffer.from(
      url.replace(/^data:image\/jpeg;base64,/, ""),
      "base64",
    );
    const metadata = await sharp(data).metadata();
    expect([metadata.width, metadata.height]).toEqual([thumbnailSide, 300]);
    expect([width, height]).toEqual([thumbnailSide, 300]);
    expect(metadata.exif).toBeUndefined();
    expect(metadata.icc).toBeUndefined();
  });
});

describe("the committed hand queries", () => {
  test("are 50 written queries: about 30 words, 10 photos and 10 photos with words, 5 of them Vietnamese, every query photo held out, and each pools from the registered methods", async () => {
    const queries = parseJsonLines<AuthoredHandQuery>(
      await readFile(
        join(repository, "evals/golden/authored/hand-queries.jsonl"),
        "utf8",
      ),
    );
    const golden = await loadGolden(repository);
    expect(handQueryProblems(queries, golden.heldOut)).toEqual([]);
    const kind = (query: AuthoredHandQuery) =>
      query.text !== undefined && query.queryImageId !== undefined
        ? "image+text"
        : query.queryImageId !== undefined
          ? "image"
          : "text";
    const counts = Object.fromEntries(
      ["text", "image", "image+text"].map((name) => [
        name,
        queries.filter((query) => kind(query) === name).length,
      ]),
    );
    expect(counts).toEqual({ text: 30, image: 10, "image+text": 10 });
    expect(
      queries.filter(
        (query) => query.language === "vi" && kind(query) === "text",
      ),
    ).toHaveLength(5);

    const pooled = await poolQueries(queries, golden, registeredMethods, []);
    const searchable = new Set(golden.corpus.map((photo) => photo.imageId));
    for (const { query, pool, toJudge } of pooled) {
      expect(pool.length, query.id).toBeGreaterThan(0);
      expect(pool.length, query.id).toBeLessThanOrEqual(
        10 * registeredMethods.length,
      );
      expect(pool.every((imageId) => searchable.has(imageId))).toBe(true);
      expect([...toJudge].sort()).toEqual(pool);
    }
  }, 240_000);
});
