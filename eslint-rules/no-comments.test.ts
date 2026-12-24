import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();

const lint = async (filePath: string, code: string) => {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages;
};

const firstLintLoadsTypeScript = { timeout: 30_000 };

describe("local/no-comments", firstLintLoadsTypeScript, () => {
  it.each([
    ["src/narration.ts", "export const total = 1; // add one\n"],
    ["src/banner.ts", "/* ===== helpers ===== */\nexport const total = 1;\n"],
    [
      "src/jsx-comment.tsx",
      "export const View = () => <div>{/* the main view */}</div>;\n",
    ],
    [
      "src/commented-out.tsx",
      "// export const Old = () => <p>old</p>;\nexport const New = () => <p>new</p>;\n",
    ],
    [
      "src/unjustified-suppression.ts",
      "// eslint-disable-next-line @typescript-eslint/no-explicit-any\nexport const parse = (input: any) => input;\n",
    ],
    [
      "src/private-doc.ts",
      "/** Adds one. */\nconst addOne = (n: number) => n + 1;\nexport const two = addOne(1);\n",
    ],
    [
      "src/narration-with-link.ts",
      "// add one to the total, see https://example.com\nexport const total = 1;\n",
    ],
    [
      "src/commented-out-url.ts",
      '// const api = "https://example.com/v1";\nexport const total = 1;\n',
    ],
    [
      "src/bare-link.ts",
      "// https://example.com/blog/post\nexport const total = 1;\n",
    ],
  ])("rejects the comment in %s", async (filePath, code) => {
    const messages = await lint(filePath, code);

    expect(messages.map((message) => message.ruleId)).toContain(
      "local/no-comments",
    );
  });

  it.each([
    [
      "src/licence.ts",
      "// SPDX-License-Identifier: MIT\nexport const total = 1;\n",
    ],
    [
      "src/vendor-limit.ts",
      "// Workers Free allows 50 subrequests: https://developers.cloudflare.com/workers/platform/limits/\nexport const maxSubrequests = 50;\n",
    ],
    [
      "src/pull-request-link.ts",
      "// Tracked in https://github.com/KaneNguyen03/contact-sheet/pull/1\nexport const total = 1;\n",
    ],
    [
      "src/rfc-link.ts",
      "// Status codes follow https://www.rfc-editor.org/rfc/rfc9110\nexport const ok = 200;\n",
    ],
    [
      "src/justified-suppression.ts",
      "// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the vendor callback is untyped\nexport const parse = (input: any) => input;\n",
    ],
    [
      "src/public-doc.ts",
      "/** Adds one to a count. */\nexport const addOne = (n: number) => n + 1;\n",
    ],
    [
      "src/public-doc.tsx",
      "/** Shows the application name. */\nexport const Title = () => <h1>Contact Sheet</h1>;\n",
    ],
  ])("accepts the comment in %s", async (filePath, code) => {
    expect(await lint(filePath, code)).toEqual([]);
  });
});
