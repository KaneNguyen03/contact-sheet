import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Frame, SearchPage } from "./api";
import { createSearch, type SearchState } from "./search";
import { searchAnnouncement, SearchView } from "./search-view";

const nothing = () => undefined;

const frame = (index: number, found: Frame["found"]): Frame => ({
  id: index.toString(16).padStart(16, "0"),
  title: `Stall ${index}`,
  tag: "Skewer",
  caption: "In this image we can see skewers.",
  thumb: { src: `/api/photos/${index}/thumb.jpg?v=0`, width: 640, height: 480 },
  found,
});

const found = {
  in: "title",
  runs: ["Kitchen at Bangkok ", "Market", ""],
} as const;

const state = (fields: Partial<SearchState> = {}): SearchState => ({
  query: "market",
  answered: { total: 40, words: ["market"], ignored: ["the"] },
  photos: Array.from({ length: 18 }, (_, index) => frame(index, found)),
  next: "c1",
  pages: 1,
  status: "ready",
  failure: null,
  more: "idle",
  moreFailure: null,
  restarted: false,
  broken: {},
  ...fields,
});

const view = (given: SearchState, query = given.query) =>
  renderToStaticMarkup(
    <SearchView
      query={query}
      state={given}
      open={nothing}
      onSearch={nothing}
      onMore={nothing}
      onRetry={nothing}
      onBroken={nothing}
    />,
  );

const none = (query: string, words: string[], ignored: string[] = []) =>
  state({
    query,
    photos: [],
    next: null,
    answered: { total: 0, words, ignored },
  });

describe("the search page", () => {
  it("shows the words, the number found, the words left out, and each photo as a frame with where its words are", () => {
    const html = view(state());
    expect(html).toMatch(
      /<h1 class="results-title" id="results-title" tabindex="-1">“<bdi>market<\/bdi>”<\/h1>/u,
    );
    expect(html).toContain('value="market"');
    expect(html).toMatch(
      /40 photos have the word “<bdi>market<\/bdi>” · Not searched: “<bdi>the<\/bdi>”/su,
    );
    expect(html.match(/<li class="frame">/gu)).toHaveLength(18);
    expect(html).toContain(
      '<p class="match-detail">Title has “Kitchen at Bangkok <mark>Market</mark>”</p>',
    );
    expect(html).toContain(">Show frames 019–036</button>");
    expect(html).toContain("40 photos found for “market”; 18 shown.");
  });

  it("says where a word was found: in the caption, or in a comment without its text", () => {
    const html = view(
      state({
        photos: [
          frame(1, { in: "caption", runs: ["…on a ", "grill", "."] }),
          frame(2, { in: "comments", runs: [] }),
        ],
      }),
    );
    expect(html).toContain("Caption has “…on a <mark>grill</mark>.”");
    expect(html).toContain("A comment has one of the words</p>");
  });

  it("says that nothing was found, names the words, and offers ways on", () => {
    const html = view(none("snowboard alps", ["snowboard", "alps"]));
    expect(html).toContain("No photos for “<bdi>snowboard alps</bdi>”.");
    expect(html).toMatch(
      /any of the words\s*“<bdi>snowboard<\/bdi>” or “<bdi>alps<\/bdi>”/u,
    );
    expect(html).toContain('href="/"');
    expect(html).toContain("Clear the words</button>");
    expect(html).not.toContain("Try again");
    expect(html).toContain("No photos found for “snowboard alps”.");
  });

  it("says when no word was searched, and does not call it an empty result", () => {
    const html = view(none("the and", [], ["the", "and"]));
    expect(html).toContain(
      "Nothing in “<bdi>the and</bdi>” is a word to search.",
    );
    expect(html).toMatch(
      /“<bdi>the<\/bdi>” and “<bdi>and<\/bdi>”\s*are too common/u,
    );
    expect(html).not.toContain("No photos for");
  });

  it("says a failure as a failure, with what still works, never as an empty result", () => {
    const html = view(
      state({
        photos: [],
        next: null,
        answered: null,
        status: "failed",
        failure: "server",
      }),
    );
    expect(html).toContain("The search did not work.");
    expect(html).toContain("The search had a problem on its side.");
    expect(html).toContain("The collection and every photo’s page still work.");
    expect(html).toContain("Try again</button>");
    expect(html).not.toContain("No photos");
    expect(html).toContain("The search for “market” did not work.");
  });

  it("says a search that is too long, and shows its length", () => {
    const long = "x".repeat(5_000);
    const html = view(
      state({
        query: long,
        photos: [],
        next: null,
        answered: null,
        status: "failed",
        failure: "refused",
      }),
      long,
    );
    expect(html).toContain("This search is too long.");
    expect(html).toContain("at most 200 characters; this one has 5,000");
    expect(html).not.toContain("Try again");
  });

  it("shows loading for new words before the old answer is replaced", () => {
    const html = view(state(), "night");
    expect(html).toContain("Searching");
    expect(html).not.toContain("Kitchen at Bangkok");
    expect(html).toContain("Searching for “night”.");
  });

  it("asks for words when there are none", () => {
    const html = view(
      state({ query: "", photos: [], answered: null, status: "idle" }),
      "",
    );
    expect(html).toContain("Search the collection</h1>");
    expect(html).not.toContain("Searching");
    expect(searchAnnouncement(state(), "")).toBe("");
  });

  it("escapes what a visitor typed", () => {
    const html = view(none('<img src=x onerror="alert(1)">', []));
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
  });
});

describe("createSearch", () => {
  it("asks once for each submitted search, keeps its total and words, and pages by the cursor", async () => {
    const asked: string[] = [];
    const page = (query: string, next: string | null): SearchPage => ({
      query,
      words: [query],
      ignored: [],
      total: 2,
      photos: [frame(asked.length, found)],
      next,
    });
    const search = createSearch(async (url) => {
      asked.push(url);
      return Response.json(page("taco", asked.length === 1 ? "c1" : null));
    });
    await search.show("taco");
    await search.show("taco");
    expect(search.snapshot().answered).toEqual({
      total: 2,
      words: ["taco"],
      ignored: [],
    });
    await search.more();
    expect(asked).toEqual([
      "/api/search?q=taco",
      "/api/search?q=taco&cursor=c1",
    ]);
    expect(search.snapshot().photos).toHaveLength(2);
    expect(search.snapshot().next).toBeNull();
  });
});
