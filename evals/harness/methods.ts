import { randomBaseline, wordOverlapBaseline } from "./baselines.ts";
import { keywordSearch } from "./keyword.ts";
import type { MethodFactory } from "./method.ts";

/**
 * Every method the harness scores. `npm run evals` scores each of them, and
 * `npm run evals -- pool` pools the first ten results of each for the
 * hand-checked set, so a method added here joins both.
 */
export const registeredMethods: readonly MethodFactory[] = [
  randomBaseline,
  wordOverlapBaseline,
  keywordSearch,
];
