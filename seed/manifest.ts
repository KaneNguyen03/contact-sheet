import { ccBy20, foodLabels, themeTiers } from "../ingest/theme.ts";
import { photoIdPattern, sha256Pattern } from "../worker/catalogue.ts";

/** A label a photo carries, as the manifest gives it. */
export interface SeedLabel {
  readonly id: string;
  readonly name: string;
}

/** One manifest line that passed every check the database also makes, and those it cannot. */
export interface SeedPhoto {
  readonly line: number;
  readonly id: string;
  readonly tier: number;
  readonly title: string;
  readonly caption: string;
  readonly author: string;
  readonly authorProfileUrl: string;
  readonly landingUrl: string;
  readonly rotation: number;
  readonly labels: readonly SeedLabel[];
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
}

/** The longest text each field may hold, in characters; the migration checks the same limits. */
export const textLimits = {
  author: 200,
  title: 300,
  caption: 2000,
  labelName: 60,
  link: 500,
} as const;

/**
 * The classes that name a theme tier, such as Street food, Market, Skewer or
 * Noodle, without the plain food labels every tier also asks for; a photo's
 * tag is the rarest of these it carries.
 */
export const tagClassIds: ReadonlySet<string> = new Set(
  themeTiers
    .flatMap((tier) => tier.requiresOneOfEach[0] ?? [])
    .map((label) => label.id),
);

/** The plain food labels every tier asks for; of the tier-naming classes, Street food and Fast food are among them. */
export const plainFoodClassIds: ReadonlySet<string> = new Set(
  foodLabels.map((label) => label.id),
);

const labelIdPattern = /^\/[a-z]+\/[0-9a-z_]+$/;

function textProblem(
  value: unknown,
  fewest: number,
  most: number,
): string | undefined {
  if (typeof value !== "string") return "is missing or is not text";
  if (/\p{Cs}/u.test(value)) {
    return "is not well-formed Unicode text: it holds a lone surrogate";
  }
  if (/\p{Cc}/u.test(value)) {
    return "holds a control character, such as a line break";
  }
  if (/<[A-Za-z/!?]/.test(value)) {
    return "holds markup, and the manifest stores plain text";
  }
  const length = [...value].length;
  const visible = value.replace(
    /[\p{Default_Ignorable_Code_Point}\p{Z}\u2800]/gu,
    "",
  );
  if ([...visible].length < fewest) return "is empty";
  if (length > most) {
    return `is ${length} characters long, over the limit of ${most}`;
  }
  return undefined;
}

function linkProblem(value: unknown): string | undefined {
  if (typeof value !== "string") return "is missing or is not text";
  if (value.length > textLimits.link || !/^[!-~]+$/.test(value)) {
    return `holds a space or a character outside printable ASCII, or is over ${textLimits.link} characters`;
  }
  if (!/^https?:\/\/./.test(value) || !URL.canParse(value)) {
    return "is not an http or https link";
  }
  const url = new URL(value);
  if (url.username || url.password) return "carries a user name or password";
  return undefined;
}

const isWhole = (value: unknown, fewest: number, most: number) =>
  Number.isInteger(value) &&
  (value as number) >= fewest &&
  (value as number) <= most;

function lineProblems(row: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const add = (field: string, problem: string | undefined) => {
    if (problem) problems.push(`${field} ${problem}`);
  };
  if (typeof row.imageId !== "string" || !photoIdPattern.test(row.imageId)) {
    add("imageId", "is not 16 lower-case hexadecimal digits");
  }
  if (!isWhole(row.tier, 1, themeTiers.length)) {
    add("tier", `is not a whole number from 1 to ${themeTiers.length}`);
  }
  add("author", textProblem(row.author, 1, textLimits.author));
  add("title", textProblem(row.title, 0, textLimits.title));
  add("caption", textProblem(row.caption, 1, textLimits.caption));
  add("authorProfileUrl", linkProblem(row.authorProfileUrl));
  add("landingUrl", linkProblem(row.landingUrl));
  if (row.licenseName !== ccBy20.name || row.licenseUrl !== ccBy20.url) {
    add("licence", `is not ${ccBy20.name} at ${ccBy20.url}`);
  }
  if (![0, 90, 180, 270].includes(row.rotation as number)) {
    add("rotation", "is not 0, 90, 180 or 270");
  }
  if (!isWhole(row.width, 1, 1600) || !isWhole(row.height, 1, 1600)) {
    add("width or height", "is not a whole number of pixels from 1 to 1,600");
  }
  if (row.file !== `${String(row.imageId)}.jpg`) {
    add("file", "is not the imageId followed by .jpg");
  }
  if (typeof row.sha256 !== "string" || !sha256Pattern.test(row.sha256)) {
    add("sha256", "is not 64 lower-case hexadecimal digits");
  }
  const labels = row.labels;
  if (!Array.isArray(labels) || labels.length < 1 || labels.length > 200) {
    add("labels", "is not a list of 1 to 200 labels");
  } else {
    labels.forEach((label: { id?: unknown; name?: unknown }, index) => {
      if (typeof label?.id !== "string" || !labelIdPattern.test(label.id)) {
        add(`labels[${index}].id`, "is not an Open Images class identifier");
      }
      add(
        `labels[${index}].name`,
        textProblem(label?.name, 1, textLimits.labelName),
      );
    });
    if (
      new Set(labels.map((label: { id?: unknown }) => label?.id)).size !==
      labels.length
    ) {
      add("labels", "name a class more than once");
    }
    if (
      !labels.some((label: { id?: unknown }) =>
        tagClassIds.has(label?.id as string),
      )
    ) {
      add(
        "labels",
        "hold no class that names a theme tier, so the photo has no tag",
      );
    }
  }
  return problems;
}

/**
 * Reads the manifest's JSON Lines and returns the photos that pass every
 * check, or the problems found; a manifest with any problem seeds nothing.
 */
export function readManifest(text: string): {
  photos: SeedPhoto[];
  problems: string[];
} {
  const photos: SeedPhoto[] = [];
  const problems: string[] = [];
  const lineOfId = new Map<string, number>();
  const lineOfPicture = new Map<string, { line: number; id: string }>();
  text.split("\n").forEach((source, index) => {
    const line = index + 1;
    if (!source.trim()) return;
    let row: unknown;
    try {
      row = JSON.parse(source);
    } catch {
      problems.push(
        `line ${line} is not JSON; a line break inside a field would cause this`,
      );
      return;
    }
    if (typeof row !== "object" || row === null || Array.isArray(row)) {
      problems.push(`line ${line} is not a JSON object`);
      return;
    }
    const fields = row as Record<string, unknown>;
    const found = lineProblems(fields);
    if (found.length) {
      problems.push(...found.map((problem) => `line ${line}: ${problem}`));
      return;
    }
    const photo: SeedPhoto = {
      line,
      id: fields.imageId as string,
      tier: fields.tier as number,
      title: fields.title as string,
      caption: fields.caption as string,
      author: fields.author as string,
      authorProfileUrl: fields.authorProfileUrl as string,
      landingUrl: fields.landingUrl as string,
      rotation: fields.rotation as number,
      labels: (fields.labels as SeedLabel[]).map(({ id, name }) => ({
        id,
        name,
      })),
      width: fields.width as number,
      height: fields.height as number,
      sha256: fields.sha256 as string,
    };
    const earlier = lineOfId.get(photo.id);
    if (earlier !== undefined) {
      problems.push(
        `line ${line} repeats photo ${photo.id} from line ${earlier}`,
      );
      return;
    }
    const twin = lineOfPicture.get(photo.sha256);
    if (twin) {
      problems.push(
        `line ${line}: photo ${photo.id} has the same picture as photo ${twin.id} on line ${twin.line}`,
      );
      return;
    }
    lineOfId.set(photo.id, line);
    lineOfPicture.set(photo.sha256, { line, id: photo.id });
    photos.push(photo);
  });
  if (!photos.length && !problems.length) {
    problems.push("the manifest holds no photo");
  }
  return { photos, problems };
}

/** Reads the golden dataset's held-out list: one photo id per line. */
export function readHeldOut(text: string): {
  ids: Set<string>;
  problems: string[];
} {
  const ids = new Set<string>();
  const problems: string[] = [];
  text.split("\n").forEach((source, index) => {
    const id = source.trim();
    if (!id) return;
    if (photoIdPattern.test(id)) ids.add(id);
    else problems.push(`held-out line ${index + 1} is not a photo id`);
  });
  return { ids, problems };
}

/** The photos the gallery holds: every manifest photo except those held out as image queries. */
export const seedable = (
  photos: readonly SeedPhoto[],
  heldOut: ReadonlySet<string>,
) => photos.filter((photo) => !heldOut.has(photo.id));
