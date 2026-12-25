import { createHash } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { plainText, selectCandidates } from "./select.ts";
import { sourceFiles } from "./sources.ts";
import { ccBy20, namedClasses } from "./theme.ts";

const id = (name: string) =>
  createHash("sha256").update(name).digest("hex").slice(0, 16);

const streetFood = "/m/05xnqg";
const market = "/m/09y4pm";
const dish = "/m/02q08p0";
const food = "/m/02wbm";
const meat = "/m/04scj";
const kebab = "/m/022n8y";
const noodle = "/m/0mfnf";
const grilling = "/m/0dxlf";
const humanFace = "/m/0dzct";
const smile = "/m/019nj4";
const numberPlate = "/m/01jfm_";
const dog = "/m/0bt9lr";
const car = "/m/0k4j";

interface Photo {
  readonly name: string;
  readonly labels: readonly (readonly [string, number])[];
  readonly captions?: readonly (readonly [number, string])[];
  readonly licence?: string;
  readonly author?: string;
  readonly title?: string;
  readonly rotation?: string;
}

const validation: Photo[] = [
  {
    name: "street",
    labels: [[streetFood, 1]],
    title: 'Night market, "best" corn',
  },
  {
    name: "market-food",
    labels: [
      [market, 1],
      [dish, 1],
    ],
  },
  { name: "market-only", labels: [[market, 1]] },
  {
    name: "kebab",
    labels: [
      [kebab, 1],
      [food, 1],
      [dog, 1],
    ],
    rotation: "270.0",
  },
  {
    name: "noodle",
    labels: [
      [noodle, 1],
      [dish, 1],
    ],
    rotation: "",
  },
  { name: "no-caption", labels: [[streetFood, 1]], captions: [[5, "   "]] },
  {
    name: "share-alike",
    labels: [[streetFood, 1]],
    licence: "https://creativecommons.org/licenses/by-sa/2.0/",
  },
  {
    name: "face",
    labels: [
      [streetFood, 1],
      [humanFace, 1],
    ],
  },
  {
    name: "smile",
    labels: [
      [streetFood, 1],
      [smile, 1],
    ],
  },
  {
    name: "number-plate",
    labels: [
      [streetFood, 1],
      [numberPlate, 1],
    ],
  },
  { name: "verified-absent", labels: [[streetFood, 0]] },
  { name: "no-author", labels: [[streetFood, 1]], author: " " },
  {
    name: "two-captions",
    labels: [[streetFood, 1]],
    captions: [
      [7, "Later caption."],
      [3, "Earlier annotator's caption."],
    ],
  },
  { name: "removed", labels: [[streetFood, 1]] },
  {
    name: "grilling-car",
    labels: [
      [grilling, 1],
      [car, 1],
    ],
  },
  {
    name: "grilling-meat",
    labels: [
      [grilling, 1],
      [meat, 1],
    ],
  },
  {
    name: "entities",
    labels: [[streetFood, 1]],
    author: "Rob &quot;Berto&quot; Bennett &amp;amp; co",
    title: "Takoyaki &lt;3 &#x27;n&#39; more",
  },
  {
    name: "markup",
    labels: [[streetFood, 1]],
    title:
      "&lt;a href=&amp;quot;/tag/45&amp;quot;&gt;#45&lt;/a&gt; of 500 (with fingers)",
  },
  { name: "undefined-title", labels: [[streetFood, 1]], title: "undefined" },
];

const test_: Photo[] = [{ name: "test-street", labels: [[streetFood, 1]] }];

const csvField = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

async function writeSources(
  dir: string,
  photos: Record<"validation" | "test", readonly Photo[]>,
  imageId: (name: string) => string = id,
) {
  const classes = [
    ...namedClasses,
    { id: dog, name: "Dog" },
    { id: car, name: "Car" },
  ];
  await writeFile(
    join(dir, sourceFiles.classDescriptions),
    `LabelName,DisplayName\n${classes.map((c) => `${c.id},${c.name}`).join("\n")}\n`,
  );
  for (const split of ["validation", "test"] as const) {
    const rows = photos[split];
    await writeFile(
      join(dir, sourceFiles.labels(split)),
      `ImageID,Source,LabelName,Confidence\n${rows
        .flatMap((photo) =>
          photo.labels.map(
            ([label, confidence]) =>
              `${imageId(photo.name)},verification,${label},${confidence}`,
          ),
        )
        .join("\n")}\n`,
    );
    await writeFile(
      join(dir, sourceFiles.captions(split)),
      rows
        .flatMap((photo) =>
          (photo.captions ?? [[4, `A photo called ${photo.name}.`]]).map(
            ([annotator, caption]) =>
              JSON.stringify({
                image_id: imageId(photo.name),
                annotator_id: annotator,
                caption,
              }),
          ),
        )
        .join("\n"),
    );
    await writeFile(
      join(dir, sourceFiles.images(split)),
      `ImageID,Subset,OriginalURL,OriginalLandingURL,License,AuthorProfileURL,Author,Title,OriginalSize,OriginalMD5,Thumbnail300KURL,Rotation\n${rows
        .map((photo) => {
          const key = imageId(photo.name);
          const author = photo.author ?? `Author of ${photo.name}`;
          return [
            key,
            split,
            `https://photos.example/${key}.jpg`,
            `https://photos.example/page/${key}`,
            photo.licence ?? ccBy20.url,
            `https://photos.example/people/${photo.name}`,
            csvField(author),
            csvField(photo.title ?? ""),
            "1",
            "x",
            "",
            photo.rotation ?? "0.0",
          ].join(",");
        })
        .join("\n")}\n`,
    );
  }
}

let sourcesDir = "";

beforeAll(async () => {
  sourcesDir = await mkdtemp(join(tmpdir(), "select-"));
  await writeSources(sourcesDir, { validation, test: test_ });
});

const select = (seed = "contact-sheet") =>
  selectCandidates(sourcesDir, {
    splits: ["validation", "test"],
    seed,
    removedOnRequest: new Set([id("removed")]),
  });

const selectedNames = async () => {
  const { candidates } = await select();
  const names = new Map(
    [...validation, ...test_].map((photo) => [id(photo.name), photo.name]),
  );
  return candidates.map((candidate) => names.get(candidate.imageId)).sort();
};

describe("selectCandidates", () => {
  test("keeps themed, captioned, CC BY 2.0, attributed photos without an excluded label or a removal request", async () => {
    const { counts } = await select();

    expect(await selectedNames()).toEqual([
      "entities",
      "grilling-meat",
      "kebab",
      "market-food",
      "markup",
      "noodle",
      "street",
      "test-street",
      "two-captions",
      "undefined-title",
    ]);
    expect(counts).toEqual({
      themed: 17,
      excludedByClass: {
        "Human face": 1,
        Smile: 1,
        "Vehicle registration plate": 1,
      },
      withoutCaption: 1,
      withoutLicenceOrAttribution: 2,
      removedOnRequest: 1,
    });
  });

  test("B1: excludes a photo with a face-part, expression or number-plate label", async () => {
    const selected = await selectedNames();

    expect(selected).not.toContain("smile");
    expect(selected).not.toContain("number-plate");
  });

  test("S1: needs a food label beside a theme class that is not a food", async () => {
    const selected = await selectedNames();

    expect(selected).toContain("grilling-meat");
    expect(selected).not.toContain("grilling-car");
  });

  test("S2: decodes entities once, strips markup and treats the title undefined as none", async () => {
    const { candidates } = await select();
    const byId = new Map(
      candidates.map((candidate) => [candidate.imageId, candidate]),
    );

    expect(byId.get(id("entities"))).toMatchObject({
      author: 'Rob "Berto" Bennett &amp; co',
      title: "Takoyaki <3 'n' more",
    });
    expect(byId.get(id("markup"))?.title).toBe("#45 of 500 (with fingers)");
    expect(byId.get(id("undefined-title"))?.title).toBe("");
  });

  test("S3: refuses an image identifier that is not 16 hexadecimal digits", async () => {
    const dir = await mkdtemp(join(tmpdir(), "select-bad-id-"));
    await writeSources(
      dir,
      {
        validation: [{ name: "escaped", labels: [[streetFood, 1]] }],
        test: [],
      },
      () => "../escaped",
    );

    await expect(
      selectCandidates(dir, {
        splits: ["validation", "test"],
        seed: "contact-sheet",
        removedOnRequest: new Set(),
      }),
    ).rejects.toThrow("../escaped");
  });

  test("N3: refuses 16 hexadecimal digits followed by more (end anchor)", async () => {
    const dir = await mkdtemp(join(tmpdir(), "select-bad-id-"));
    await writeSources(
      dir,
      {
        validation: [{ name: "anchored", labels: [[streetFood, 1]] }],
        test: [],
      },
      () => "0123456789abcdef/../../x",
    );

    await expect(
      selectCandidates(dir, {
        splits: ["validation", "test"],
        seed: "contact-sheet",
        removedOnRequest: new Set(),
      }),
    ).rejects.toThrow("0123456789abcdef/../../x");
  });

  test("orders by tier, then by the seeded hash, the same on every run", async () => {
    const first = await select();
    const second = await select();
    const hash = (seed: string, imageId: string) =>
      createHash("sha256").update(`${seed}:${imageId}`).digest("hex");
    const tierOne = first.candidates
      .filter((candidate) => candidate.tier === 1)
      .map((candidate) => candidate.imageId);

    expect(JSON.stringify(second.candidates)).toBe(
      JSON.stringify(first.candidates),
    );
    expect(first.candidates.map((candidate) => candidate.tier)).toEqual([
      1, 1, 1, 1, 1, 1, 2, 3, 3, 4,
    ]);
    expect(tierOne).toEqual(
      [...tierOne].sort((a, b) =>
        hash("contact-sheet", a) < hash("contact-sheet", b) ? -1 : 1,
      ),
    );
  });

  test("records attribution, the lowest annotator's caption, every verified label and the rotation", async () => {
    const { candidates } = await select();
    const byId = new Map(
      candidates.map((candidate) => [candidate.imageId, candidate]),
    );
    const street = id("street");

    expect(byId.get(street)).toMatchObject({
      split: "validation",
      author: "Author of street",
      authorProfileUrl: "https://photos.example/people/street",
      landingUrl: `https://photos.example/page/${street}`,
      originalUrl: `https://photos.example/${street}.jpg`,
      licenseName: "CC BY 2.0",
      licenseUrl: ccBy20.url,
      title: 'Night market, "best" corn',
    });
    expect(byId.get(id("two-captions"))).toMatchObject({
      caption: "Earlier annotator's caption.",
      captionAnnotatorId: 3,
    });
    expect(
      ["kebab", "noodle", "street"].map((name) => byId.get(id(name))?.rotation),
    ).toEqual([270, 0, 0]);
    expect(byId.get(id("kebab"))?.labels).toEqual(
      [
        { id: kebab, name: "Kebab" },
        { id: dog, name: "Dog" },
        { id: food, name: "Food" },
      ].sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
  });
});

test("N2: plainText never returns markup and decodes the listed entities", () => {
  const inputs = [
    "&lt;&lt;b&gt;img src=x onerror=alert(1)&gt;",
    "Bob &lt;bob&gt; Smith",
    "caf&eacute; &lt;3",
    "&lt;img src=x onerror=alert(1)",
    "&lt;&lt;b",
    "&lt;!-- x --&gt;&lt;/b&gt;",
  ];

  expect(plainText(inputs[0] ?? "")).toBe("");
  expect(plainText(inputs[1] ?? "")).toBe("Bob  Smith");
  expect(plainText(inputs[2] ?? "")).toBe("café <3");
  for (const input of inputs) {
    expect(plainText(input)).not.toMatch(/<[a-z/!?]/i);
  }
});
