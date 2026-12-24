import type { Rule } from "eslint";

const keptCommentPatterns: readonly RegExp[] = [
  /^[\s*]*(?:SPDX-License-Identifier:|Copyright\b)/,
  /\bhttps?:\/\/\S/,
  /^\s*eslint-disable(?:-next-line|-line)?\s+\S.*\s--\s+\S/,
  /^\s*eslint-enable\b/,
  /^\s*@ts-expect-error\b/,
  /^\/\s*<reference\s/,
];

const rule: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow code comments except the kept kinds listed in AGENTS.md",
    },
    messages: {
      forbidden:
        "Remove this comment and let names, types and structure say it. AGENTS.md lists the comments that may stay.",
    },
    schema: [],
  },
  create(context) {
    const { sourceCode } = context;

    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          const documentsPublicApi =
            comment.type === "Block" &&
            comment.value.startsWith("*") &&
            sourceCode.getTokenAfter(comment)?.value === "export";
          const isKept =
            documentsPublicApi ||
            keptCommentPatterns.some((pattern) => pattern.test(comment.value));

          if (!isKept) {
            context.report({
              loc: sourceCode.getLoc(comment),
              messageId: "forbidden",
            });
          }
        }
      },
    };
  },
};

export default rule;
