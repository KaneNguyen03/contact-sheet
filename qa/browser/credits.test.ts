import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readHeldOut } from "../../seed/manifest.ts";

const repository = resolve(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(join(repository, path), "utf8");

describe("the reference pictures' credits", () => {
  it("credit every photo the browser seed stores, beside the pictures that show it", () => {
    const heldOut = readHeldOut(read("evals/golden/data/held-out-photos.txt"));
    const seeded = readdirSync(join(repository, "docs/design/mockups/photos"))
      .filter((name) => name.endsWith(".jpg"))
      .map((name) => name.slice(0, -".jpg".length))
      .filter((id) => !heldOut.ids.has(id));
    const credits = read("docs/design/mockups/CREDITS.md");
    const beside = read("qa/browser/pictures/CREDITS.md");
    expect(seeded).toHaveLength(27);
    expect(
      seeded.filter(
        (id) =>
          !credits.includes(`[\`photos/${id}.jpg\`](photos/${id}.jpg): “[`),
      ),
    ).toEqual([]);
    expect(beside).toContain(
      "[the mock-ups' credits](../../../docs/design/mockups/CREDITS.md)",
    );
  });
});
