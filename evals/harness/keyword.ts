import { DatabaseSync } from "node:sqlite";
import { rankedSql, searchTable, searchWords } from "../../worker/keyword.ts";
import { cutoff } from "./metrics.ts";
import type { MethodFactory } from "./method.ts";

/**
 * The application's keyword search as the harness runs it: the Worker's own
 * table definition, words and ranking, over an in-memory copy of `search_fts`
 * and `images` filled with the corpus. No comments, since none exist yet.
 * Takes text only.
 */
export const keywordSearch: MethodFactory = (corpus) => {
  const db = new DatabaseSync(":memory:");
  db.exec(searchTable);
  db.exec(
    "CREATE TABLE images (position INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE)",
  );
  const image = db.prepare("INSERT INTO images (position, id) VALUES (?, ?)");
  const text = db.prepare(
    "INSERT INTO search_fts (rowid, title, caption, comments) VALUES (?, ?, ?, '')",
  );
  corpus.forEach((photo, index) => {
    image.run(index + 1, photo.imageId);
    text.run(index + 1, photo.title, photo.caption);
  });
  const ranked = db.prepare(rankedSql("i.id"));
  return {
    name: "keyword",
    inputs: ["text"],
    search: (query) => {
      const words = searchWords(query.text ?? "");
      if (words.words.length === 0) return [];
      return ranked
        .all(words.any, cutoff, 0)
        .map((row) => ({ imageId: String(row.id) }));
    },
  };
};
