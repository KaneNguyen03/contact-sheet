/**
 * Keeps an author's name or a title on the credit line: a line or paragraph
 * separator becomes a space, and a combining mark that would join the quote
 * before it gets the dotted circle Unicode shows for a mark on its own.
 * Direction marks are isolated where the text is drawn, in `<bdi>`.
 */
export const creditText = (text: string) =>
  text.replace(/[\u2028\u2029\r\n]+/gu, " ").replace(/^\p{M}/u, "\u25cc$&");

const opening =
  /^(?:in this (?:image|picture|photo|pic)|this is (?:an? )?(?:image|picture|photo)(?: of)?|in the (?:image|picture|photo))[,.]?\s*(?:(?:we|i) (?:can )?(?:see|observe) )?(?:that )?(?:there (?:is|are) )?/iu;

const longest = 160;

/**
 * The text alternative of a frame: the caption's first sentence, without the
 * annotator's "In this image we can see", cut at a word near 160 characters.
 */
export function describe(caption: string) {
  const sentence = (caption.trim().split(/(?<=[.!?])\s+/u)[0] ?? "")
    .replace(opening, "")
    .trim();
  const cut = sentence.lastIndexOf(" ", longest);
  const short =
    sentence.length <= longest
      ? sentence
      : `${sentence.slice(0, cut > 0 ? cut : longest)}…`;
  return short
    ? short.charAt(0).toLocaleUpperCase("en") + short.slice(1)
    : "A photo of street food";
}

export const frameNumber = (index: number) =>
  String(index + 1).padStart(3, "0");

/** The most characters a search holds; the API refuses more, and `text.test.ts` holds this to its limit. */
export const longestSearch = 200;

const undivided =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Whether a word is of a writing the search does not divide into words, where a longer run can hold it unfound. */
export const isUndivided = (word: string) => undivided.test(word);

export const count = (value: number) => value.toLocaleString("en-US");

/** A photo's heading and page title: its title on the credit line, or "Untitled photo". */
export const titleOf = (photo: { readonly title: string }) =>
  creditText(photo.title) || "Untitled photo";

export const pageTitle = (name: string) =>
  name ? `${name} · Contact Sheet` : "Contact Sheet";
