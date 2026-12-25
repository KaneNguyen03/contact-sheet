import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { parse } from "csv-parse/sync";

function hasOpenQuote(text: string): boolean {
  let quotes = 0;
  for (let at = text.indexOf('"'); at !== -1; at = text.indexOf('"', at + 1)) {
    quotes += 1;
  }
  return quotes % 2 === 1;
}

/**
 * Yields the raw text of each CSV record, joining the lines of a quoted field
 * that spans several lines. Cheap enough to scan multi-gigabyte files and
 * parse only the records a caller keeps.
 */
export async function* csvRecords(input: Readable): AsyncGenerator<string> {
  let pending = "";
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    pending = pending ? `${pending}\n${line}` : line;
    if (pending && !hasOpenQuote(pending)) {
      yield pending;
      pending = "";
    }
  }
  if (pending) yield pending;
}

/** The text before the first comma: the image identifier in every Open Images file. */
export function firstField(record: string): string {
  return record.slice(0, record.indexOf(","));
}

/** Parses one raw CSV record into its fields. */
export function fields(record: string): string[] {
  return (parse(record, { relax_column_count: true }) as string[][])[0] ?? [];
}
