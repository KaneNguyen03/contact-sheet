import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { photoIdPattern } from "./catalogue";

export const refusal = (
  status: ContentfulStatusCode,
  sentence: string,
  headers: Record<string, string> = {},
) =>
  new HTTPException(status, {
    res: Response.json(
      { error: sentence },
      {
        status,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          ...headers,
        },
      },
    ),
  });

export function queryOf<Name extends string>(
  url: string,
  names: readonly Name[],
): Partial<Record<Name, string>> {
  const query: Partial<Record<Name, string>> = {};
  for (const [name, value] of new URL(url).searchParams) {
    if (!names.includes(name as Name)) {
      throw refusal(
        400,
        names.length
          ? `This address takes only these parameters: ${names.join(", ")}.`
          : "This address takes no parameters.",
      );
    }
    if (query[name as Name] !== undefined) {
      throw refusal(400, "Each parameter may appear only once.");
    }
    query[name as Name] = value;
  }
  return query;
}

export function photoIdOf(id: string): string {
  if (!photoIdPattern.test(id)) {
    throw refusal(
      400,
      "A photo id is 16 characters, each a digit or a lower-case letter from a to f.",
    );
  }
  return id;
}

export function logRowsRead(
  route: string,
  results: readonly D1Result<unknown>[],
): void {
  const rowsRead = results.reduce(
    (sum, result) => sum + result.meta.rows_read,
    0,
  );
  console.log(JSON.stringify({ event: "d1", route, rowsRead }));
}
