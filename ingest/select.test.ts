import { createHash } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { selectCandidates } from "./select.ts";
import { sourceFiles } from "./sources.ts";
import { ccBy20, namedClasses } from "./theme.ts";

const streetFood = "/m/05xnqg";
const market = "/m/09y4pm";
const dish = "/m/02q08p0";
const kebab = "/m/022n8y";
const noodle = "/m/0mfnf";
const humanFace = "/m/0dzct";
const dog = "/m/0bt9lr";

const labelRows: Record<string, [string, string, number][]> = {
  validation: [
    ["v-street", streetFood, 1],
    ["v-market-food", market, 1],
    ["v-market-food", dish, 1],
    ["v-market-only", market, 1],
    ["v-kebab", kebab, 1],
    ["v-kebab", dog, 1],
    ["v-noodle", noodle, 1],
    ["v-no-caption", streetFood, 1],
    ["v-share-alike", streetFood, 1],
    ["v-face", streetFood, 1],
    ["v-face", humanFace, 1],
    ["v-verified-absent", streetFood, 0],
    ["v-no-author", streetFood, 1],
    ["v-two-captions", streetFood, 1],
    ["v-removed", streetFood, 1],
  ],
  test: [["t-street", streetFood, 1]],
};

const captions: Record<string, [string, number, string][]> = {
  validation: [
    ["v-street", 4, "A vendor grills corn at a night stall."],
    ["v-market-food", 4, "Baskets of fried snacks on a market table."],
    ["v-market-only", 4, "A clothes market."],
    ["v-kebab", 4, "Kebabs on a grill, a dog waits nearby."],
    ["v-noodle", 4, "A bowl of noodles."],
    ["v-share-alike", 4, "A food cart."],
    ["v-face", 4, "A cook smiles at the camera."],
    ["v-verified-absent", 4, "An empty street."],
    ["v-no-author", 4, "A hawker centre."],
    ["v-two-captions", 7, "Later caption."],
    ["v-two-captions", 3, "Earlier annotator's caption."],
    ["v-no-caption", 5, "   "],
    ["v-removed", 4, "A rights holder asked for removal."],
  ],
  test: [["t-street", 9, "Skewers over charcoal."]],
};

const shareAlike = "https://creativecommons.org/licenses/by-sa/2.0/";

const imageRows: Record<string, [string, string, string, string][]> = {
  validation: [
    ["v-street", ccBy20.url, "Ana", '"Night market, ""best"" corn"'],
    ["v-market-food", ccBy20.url, "Binh", ""],
    ["v-market-only", ccBy20.url, "Chi", ""],
    ["v-kebab", ccBy20.url, "Dara", ""],
    ["v-noodle", ccBy20.url, "Eli", ""],
    ["v-no-caption", ccBy20.url, "Fay", ""],
    ["v-share-alike", shareAlike, "Gus", ""],
    ["v-face", ccBy20.url, "Hai", ""],
    ["v-verified-absent", ccBy20.url, "Ivo", ""],
    ["v-no-author", ccBy20.url, "", ""],
    ["v-two-captions", ccBy20.url, "Jun", ""],
    ["v-removed", ccBy20.url, "Lan", ""],
  ],
  test: [["t-street", ccBy20.url, "Kim", ""]],
};

let sourcesDir = "";

beforeAll(async () => {
  sourcesDir = await mkdtemp(join(tmpdir(), "select-"));
  const classes = [...namedClasses, { id: dog, name: "Dog" }];
  await writeFile(
    join(sourcesDir, sourceFiles.classDescriptions),
    `LabelName,DisplayName\n${classes.map((c) => `${c.id},${c.name}`).join("\n")}\n`,
  );
  for (const split of ["validation", "test"] as const) {
    await writeFile(
      join(sourcesDir, sourceFiles.labels(split)),
      `ImageID,Source,LabelName,Confidence\n${(labelRows[split] ?? [])
        .map(
          ([id, label, confidence]) =>
            `${id},verification,${label},${confidence}`,
        )
        .join("\n")}\n`,
    );
    await writeFile(
      join(sourcesDir, sourceFiles.captions(split)),
      (captions[split] ?? [])
        .map(([id, annotator, caption]) =>
          JSON.stringify({ image_id: id, annotator_id: annotator, caption }),
        )
        .join("\n"),
    );
    await writeFile(
      join(sourcesDir, sourceFiles.images(split)),
      `ImageID,Subset,OriginalURL,OriginalLandingURL,License,AuthorProfileURL,Author,Title,OriginalSize,OriginalMD5,Thumbnail300KURL,Rotation\n${(
        imageRows[split] ?? []
      )
        .map(
          ([id, licence, author, title]) =>
            `${id},${split},https://photos.example/${id}.jpg,https://photos.example/page/${id},${licence},https://photos.example/people/${author},${author},${title},1,x,,${id === "v-kebab" ? "270.0" : id === "v-noodle" ? "" : "0.0"}`,
        )
        .join("\n")}\n`,
    );
  }
});

const select = (seed = "contact-sheet") =>
  selectCandidates(sourcesDir, {
    splits: ["validation", "test"],
    seed,
    removedOnRequest: new Set(["v-removed"]),
  });

describe("selectCandidates", () => {
  test("keeps themed, captioned, CC BY 2.0, attributed photos without an excluded label or a removal request", async () => {
    const { candidates, counts } = await select();

    expect(candidates.map((candidate) => candidate.imageId).sort()).toEqual([
      "t-street",
      "v-kebab",
      "v-market-food",
      "v-noodle",
      "v-street",
      "v-two-captions",
    ]);
    expect(counts).toEqual({
      themed: 11,
      excludedByClass: { "Human face": 1 },
      withoutCaption: 1,
      withoutLicenceOrAttribution: 2,
      removedOnRequest: 1,
    });
  });

  test("orders by tier, then by the seeded hash, the same on every run", async () => {
    const first = await select();
    const second = await select();
    const hash = (seed: string, id: string) =>
      createHash("sha256").update(`${seed}:${id}`).digest("hex");
    const expectedTierOne = ["v-street", "v-two-captions", "t-street"].sort(
      (a, b) => (hash("contact-sheet", a) < hash("contact-sheet", b) ? -1 : 1),
    );

    expect(JSON.stringify(second.candidates)).toBe(
      JSON.stringify(first.candidates),
    );
    expect(
      first.candidates.map((candidate) => [candidate.tier, candidate.imageId]),
    ).toEqual([
      ...expectedTierOne.map((id) => [1, id]),
      [2, "v-market-food"],
      [3, "v-kebab"],
      [4, "v-noodle"],
    ]);
  });

  test("records attribution, the lowest annotator's caption, every verified label and the rotation", async () => {
    const { candidates } = await select();
    const byId = new Map(
      candidates.map((candidate) => [candidate.imageId, candidate]),
    );

    expect(byId.get("v-street")).toMatchObject({
      split: "validation",
      author: "Ana",
      authorProfileUrl: "https://photos.example/people/Ana",
      landingUrl: "https://photos.example/page/v-street",
      originalUrl: "https://photos.example/v-street.jpg",
      licenseName: "CC BY 2.0",
      licenseUrl: ccBy20.url,
      title: 'Night market, "best" corn',
    });
    expect(byId.get("v-two-captions")).toMatchObject({
      caption: "Earlier annotator's caption.",
      captionAnnotatorId: 3,
    });
    expect(
      ["v-kebab", "v-noodle", "v-street"].map((id) => byId.get(id)?.rotation),
    ).toEqual([270, 0, 0]);
    expect(byId.get("v-kebab")?.labels).toEqual([
      { id: kebab, name: "Kebab" },
      { id: dog, name: "Dog" },
    ]);
  });
});
