import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ccBy20 } from "../ingest/theme.ts";
import { photoIdPattern } from "../worker/catalogue.ts";
import { labelsOf, manifestText, type ManifestFields } from "./fixtures.ts";
import { readHeldOut, readManifest, seedable } from "./manifest.ts";
import { openingFrames } from "./opening.ts";
import { placeOf, positionOf, tagsOf } from "./rows.ts";

const row = (index: number, fields: ManifestFields = {}): ManifestFields => {
  const imageId = `${index}`.padStart(16, "a");
  return {
    imageId,
    split: "test",
    tier: 1,
    originalUrl: "https://farm1.staticflickr.com/1/photo_o.jpg",
    landingUrl: `https://www.flickr.com/photos/someone/${index}`,
    author: "Someone",
    authorProfileUrl: "https://www.flickr.com/people/someone/",
    licenseName: ccBy20.name,
    licenseUrl: ccBy20.url,
    title: "A stall",
    caption: "In this image we can see skewers on a grill.",
    captionAnnotatorId: 1,
    rotation: 0,
    labels: [labelsOf.skewer, labelsOf.food],
    width: 1024,
    height: 768,
    file: `${imageId}.jpg`,
    sha256: `${index}`.padStart(64, "0"),
    ...fields,
  };
};

const problemsOf = (rows: readonly ManifestFields[]) =>
  readManifest(manifestText(rows)).problems;

describe("readManifest", () => {
  it("accepts a well-formed line and keeps a quote and an apostrophe as written", () => {
    const author = `O'Brien "the grill" & sons`;
    const { photos, problems } = readManifest(
      manifestText([row(1, { author })]),
    );
    expect(problems).toEqual([]);
    expect(photos[0]?.author).toBe(author);
  });

  it("refuses a line broken by a raw line break inside a field", () => {
    const text = manifestText([row(1)]).replace("A stall", "A\nstall");
    expect(readManifest(text).problems).toEqual([
      "line 1 is not JSON; a line break inside a field would cause this",
      "line 2 is not JSON; a line break inside a field would cause this",
    ]);
  });

  it("refuses an escaped line break in an author's name", () => {
    expect(problemsOf([row(1, { author: "Some\none" })])).toEqual([
      "line 1: author holds a control character, such as a line break",
    ]);
  });

  it("refuses a lone surrogate", () => {
    const text = manifestText([row(1)]).replace(
      '"Someone"',
      '"Some\\ud800one"',
    );
    expect(readManifest(text).problems).toEqual([
      "line 1: author is not well-formed Unicode text: it holds a lone surrogate",
    ]);
  });

  it("refuses a caption of 5,000 characters", () => {
    expect(problemsOf([row(1, { caption: "x".repeat(5000) })])).toEqual([
      "line 1: caption is 5000 characters long, over the limit of 2000",
    ]);
  });

  it("refuses markup in an author's name and keeps text that only looks like it", () => {
    expect(
      problemsOf([row(1, { author: "<img src=x onerror=alert(1)>" })]),
    ).toEqual([
      "line 1: author holds markup, and the manifest stores plain text",
    ]);
    expect(
      problemsOf([
        row(1, { author: ">littleyiye<", title: "<3 momos MTS<:U" }),
      ]),
    ).toEqual([]);
  });

  it("refuses a javascript: link and a link with a password, and keeps an http link", () => {
    expect(
      problemsOf([
        row(1, { landingUrl: "javascript:alert(1)" }),
        row(2, {
          authorProfileUrl: "https://user:secret@www.flickr.com/people/x/",
        }),
        row(3, { landingUrl: "https://www.flickr.com/photos/a b" }),
        row(4, { landingUrl: "http://www.flickr.com/photos/someone/4" }),
      ]),
    ).toEqual([
      "line 1: landingUrl is not an http or https link",
      "line 2: authorProfileUrl carries a user name or password",
      "line 3: landingUrl holds a space or a character outside printable ASCII, or is over 500 characters",
    ]);
  });

  it("refuses two photos with one picture, naming both", () => {
    const { photos, problems } = readManifest(
      manifestText([row(1), row(2, { sha256: row(1).sha256 })]),
    );
    expect(problems).toEqual([
      "line 2: photo aaaaaaaaaaaaaaa2 has the same picture as photo aaaaaaaaaaaaaaa1 on line 1",
    ]);
    expect(photos.map((photo) => photo.id)).toEqual(["aaaaaaaaaaaaaaa1"]);
  });

  it("refuses a repeated photo, another licence, an odd id and a photo without a theme label", () => {
    expect(
      problemsOf([
        row(1),
        row(1),
        row(2, {
          licenseUrl: "https://creativecommons.org/licenses/by-nc/2.0/",
        }),
        row(3, { imageId: "AAAAAAAAAAAAAAA3", file: "AAAAAAAAAAAAAAA3.jpg" }),
        row(4, { labels: [labelsOf.blue] }),
      ]),
    ).toEqual([
      "line 2 repeats photo aaaaaaaaaaaaaaa1 from line 1",
      `line 3: licence is not ${ccBy20.name} at ${ccBy20.url}`,
      "line 4: imageId is not 16 lower-case hexadecimal digits",
      "line 5: labels hold no class that names a theme tier, so the photo has no tag",
    ]);
  });

  it("refuses an author made only of invisible characters", () => {
    expect(
      problemsOf(
        ["\u200b", "\u2800", "\u3164", "\u00a0\u2060"].map((author, index) =>
          row(index + 1, { author }),
        ),
      ),
    ).toEqual([1, 2, 3, 4].map((line) => `line ${line}: author is empty`));
  });

  it("refuses a manifest that holds no photo", () => {
    expect(readManifest("").problems).toEqual(["the manifest holds no photo"]);
    expect(readManifest("\n\n").problems).toEqual([
      "the manifest holds no photo",
    ]);
  });

  it("refuses a line that names one label twice", () => {
    expect(
      problemsOf([
        row(1, {
          labels: [labelsOf.taco, labelsOf.taco, labelsOf.skewer],
        }),
      ]),
    ).toEqual(["line 1: labels name a class more than once"]);
  });

  it("refuses a line that is JSON but not an object", () => {
    expect(readManifest('["a"]\n').problems).toEqual([
      "line 1 is not a JSON object",
    ]);
  });
});

const committed = readManifest(
  readFileSync("docs/data/manifest.jsonl", "utf8"),
);
const heldOut = readHeldOut(
  readFileSync("evals/golden/data/held-out-photos.txt", "utf8"),
);
const seeded = new Set(
  seedable(committed.photos, heldOut.ids).map((photo) => photo.id),
);

const photoIdsIn = (value: unknown): string[] =>
  typeof value === "string"
    ? photoIdPattern.test(value)
      ? [value]
      : []
    : typeof value === "object" && value !== null
      ? Object.entries(value).flatMap(([key, inner]) => [
          ...(photoIdPattern.test(key) ? [key] : []),
          ...photoIdsIn(inner),
        ])
      : [];

const goldenLines = (name: string) =>
  readFileSync(`evals/golden/data/${name}.jsonl`, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>);

describe("tagsOf", () => {
  it("gives the rarest class that names a tier, and Street food or Fast food only to a photo with no other", () => {
    const { photos } = readManifest(
      manifestText([
        row(1, {
          labels: [labelsOf.skewer, labelsOf.food, labelsOf.streetFood],
        }),
        row(2, { labels: [labelsOf.skewer, labelsOf.food] }),
        row(3, { labels: [labelsOf.skewer, labelsOf.food] }),
        row(4, { labels: [labelsOf.streetFood, labelsOf.food] }),
      ]),
    );
    const tags = tagsOf(photos);
    expect(tags.get(row(1).imageId as string)).toBe("Skewer");
    expect(tags.get(row(4).imageId as string)).toBe("Street food");
  });
});

describe("the committed manifest", () => {
  it("passes every check, and the seed leaves out exactly the 150 held-out photos", () => {
    expect(committed.problems).toEqual([]);
    expect(heldOut.problems).toEqual([]);
    expect(committed.photos).toHaveLength(4000);
    expect(heldOut.ids.size).toBe(150);
    expect(
      [...heldOut.ids].every((id) =>
        committed.photos.some((photo) => photo.id === id),
      ),
    ).toBe(true);
    expect(seeded.size).toBe(3850);
  });

  it("tags each photo with a class that names a theme tier, never a plain food label", () => {
    const photos = seedable(committed.photos, heldOut.ids);
    const tags = tagsOf(photos);
    const plain = [
      "Food",
      "Dish",
      "Cuisine",
      "Meal",
      "Snack",
      "Meat",
      "Recipe",
      "Ingredient",
      "Staple food",
      "Produce",
    ];
    expect([...tags.values()].filter((tag) => plain.includes(tag))).toEqual([]);
    expect([...tags.values()].filter((tag) => tag === "")).toEqual([]);
    expect(tags.get("e0e5c230fce75698")).toBe("Kebab");
  });

  it("opens the gallery with eighteen seeded photos, each once, before every other photo", () => {
    expect(openingFrames).toHaveLength(18);
    expect(new Set(openingFrames).size).toBe(18);
    expect(openingFrames.filter((id) => !seeded.has(id))).toEqual([]);
    const placed = seedable(committed.photos, heldOut.ids)
      .map((photo) => ({
        id: photo.id,
        place: placeOf(photo.tier, photo.id, openingFrames),
      }))
      .sort((a, b) => a.place - b.place);
    expect(new Set(placed.map((photo) => photo.place)).size).toBe(3850);
    expect(placed.slice(0, 18).map((photo) => photo.id)).toEqual(openingFrames);
    expect(placed[18]?.place).toBeGreaterThan(2 ** 48);
  });

  it("keeps the ingestion's selection order as the gallery order", () => {
    const positions = committed.photos.map((photo) =>
      positionOf(photo.tier, photo.id),
    );
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(new Set(positions).size).toBe(positions.length);
    expect(Math.max(...positions)).toBeLessThan(Number.MAX_SAFE_INTEGER);
  });

  it("seeds every photo the golden queries and RAG cases point at, and no query photo", () => {
    const pointedAt = ["label-queries", "paraphrase-queries", "rag"].flatMap(
      (name) => goldenLines(name).flatMap(photoIdsIn),
    );
    const imageQueries = goldenLines("image-queries");
    const relevantToImages = imageQueries.flatMap((query) =>
      photoIdsIn(query.relevant),
    );
    expect(pointedAt.length).toBeGreaterThan(1000);
    expect(pointedAt.filter((id) => !seeded.has(id))).toEqual([]);
    expect(relevantToImages.filter((id) => !seeded.has(id))).toEqual([]);
    expect(
      imageQueries
        .map((query) => query.queryImageId)
        .filter((id) => seeded.has(id as string)),
    ).toEqual([]);
  });
});
