import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import ts from "typescript";
import type { PageData } from "./labels.ts";
import type { PooledQuery } from "./pool.ts";

/** The long side of every thumbnail on the labelling page, in pixels. */
export const thumbnailSide = 480;

/** A photo resized to `thumbnailSide` on its long side and re-encoded as JPEG without metadata: a data URL and its size. */
export async function thumbnail(
  path: string,
): Promise<{ src: string; width: number; height: number }> {
  const { data, info } = await sharp(path)
    .resize({
      width: thumbnailSide,
      height: thumbnailSide,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return {
    src: `data:image/jpeg;base64,${data.toString("base64")}`,
    width: info.width,
    height: info.height,
  };
}

/** The data of the labelling page: each query with the thumbnails of its photos still to judge, read from `photosDir`. */
export async function pageData(
  pooled: readonly PooledQuery[],
  photosDir: string,
): Promise<PageData> {
  const photoPath = (imageId: string) => join(photosDir, `${imageId}.jpg`);
  const queries = [];
  for (const { query, toJudge } of pooled) {
    const photos = [];
    for (const imageId of toJudge) {
      photos.push({ imageId, ...(await thumbnail(photoPath(imageId))) });
    }
    queries.push({
      id: query.id,
      ...(query.text === undefined ? {} : { text: query.text }),
      ...(query.queryImageId === undefined
        ? {}
        : {
            queryImageId: query.queryImageId,
            queryPhoto: (await thumbnail(photoPath(query.queryImageId))).src,
          }),
      ...(query.language === undefined ? {} : { language: query.language }),
      guideline: query.guideline,
      photos,
    });
  }
  const key = createHash("sha256")
    .update(
      JSON.stringify(
        queries.map(({ id, text, queryImageId, photos }) => [
          id,
          text,
          queryImageId,
          photos.map((photo) => photo.imageId),
        ]),
      ),
    )
    .digest("hex")
    .slice(0, 16);
  return { key, queries };
}

const pageFile = (name: string) =>
  readFile(new URL(name, import.meta.url), "utf8");

const javaScript = async (name: string) =>
  ts.transpileModule(await pageFile(name), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;

const labelsImport = /^import \{[^}]*\} from "\.\/labels\.ts";$/m;

/** The labelling page as one HTML file: the template, the page script and its data, with nothing loaded from elsewhere. */
export async function labellingHtml(data: PageData): Promise<string> {
  const page = await javaScript("page.ts");
  if (!labelsImport.test(page)) {
    throw new Error("page.ts must import from ./labels.ts on one line");
  }
  const script = `${await javaScript("labels.ts")}\n${page.replace(labelsImport, "")}`;
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  if (script.includes("</script")) {
    throw new Error("the page script cannot hold a closing script tag");
  }
  return (await pageFile("page.html"))
    .replace("__PAGE_DATA__", () => json)
    .replace(
      "__PAGE_SCRIPT__",
      () =>
        `${script}\nstart(document, (() => { try { return window.localStorage; } catch { return null; } })());`,
    );
}
