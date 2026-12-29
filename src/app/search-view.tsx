import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type { Failure } from "./api";
import { Icon } from "./icon";
import { SearchBox } from "./search-box";
import type { SearchState } from "./search";
import { count, isUndivided, longestSearch } from "./text";
import { FrameView, More, nextRange, Skeletons, type Open } from "./views";

const searchFailure: Record<Exclude<Failure, "refused">, string> = {
  offline: "The site could not be reached; you may be offline.",
  missing: "The search did not answer at its address.",
  server: "Something failed on the site’s side.",
};

const reasonOf = (failure: Failure | null) =>
  searchFailure[failure === "refused" || !failure ? "server" : failure];

const listed = (words: readonly string[], last: string) =>
  words.map((word, index) => (
    <Fragment key={word}>
      {index === 0 ? "“" : index === words.length - 1 ? ` ${last} “` : ", “"}
      <bdi>{word}</bdi>”
    </Fragment>
  ));

const startsAgain =
  "The next page could not go on from there, so the results start again.";

const wholeRuns =
  "Text such as Chinese, Japanese, Korean or Thai is not divided into words here: type the whole run of letters, as a title or caption has it.";

const formsShown = 3;

const otherForms = (state: SearchState, words: readonly string[]) =>
  [
    ...new Set(
      state.photos.flatMap((photo) =>
        (photo.found?.runs ?? [])
          .filter((_, index) => index % 2)
          .map((form) => form.normalize("NFC").toLowerCase()),
      ),
    ),
  ]
    .filter((form) => !words.includes(form))
    .slice(0, formsShown);

function LeftOut({ words, why }: { words: readonly string[]; why: string }) {
  return words.length ? (
    <>
      {listed(words, "and")} {words.length === 1 ? "is" : "are"} left out:{" "}
      {why}{" "}
    </>
  ) : null;
}

/** The one sentence a search's live region says for its state, so a screen reader hears each result, page and failure once. */
export function searchAnnouncement(state: SearchState, query: string) {
  if (!query) return "";
  if (
    state.query !== query ||
    state.status === "loading" ||
    state.status === "idle"
  ) {
    return `Searching for “${query}”.`;
  }
  if (state.status === "failed") {
    return state.failure === "refused"
      ? `This search is longer than ${longestSearch} characters.`
      : `The search for “${query}” did not work. ${reasonOf(state.failure)}`;
  }
  const total = state.answered?.total ?? 0;
  if (state.more === "loading") {
    return `Loading frames ${nextRange(state, total)}.`;
  }
  if (state.more === "failed") {
    return `Frames ${nextRange(state, total)} did not load. ${reasonOf(state.moreFailure)}`;
  }
  if (state.answered?.words.length === 0) {
    return `Nothing in “${query}” is a word to search.`;
  }
  if (total === 0) return `No photos found for “${query}”.`;
  const restart = state.restarted ? `${startsAgain} ` : "";
  return `${restart}${count(total)} ${total === 1 ? "photo" : "photos"} found for “${query}”; ${count(state.photos.length)} shown.`;
}

function Panel({
  icon,
  title,
  error,
  children,
  actions,
}: {
  icon: string;
  title: ReactNode;
  error?: boolean;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="panel state-panel">
      <span className={error ? "empty-mark error-mark" : "empty-mark"}>
        <Icon name={icon} />
      </span>
      <h2 className="panel-title">{title}</h2>
      <p className="panel-text">{children}</p>
      <div className="panel-actions">{actions}</div>
    </div>
  );
}

function Browse({ open }: { open: Open }) {
  return (
    <a
      className="button button-secondary"
      href="/"
      onClick={(event) => open(event, "/")}
    >
      Browse the collection
    </a>
  );
}

/** A search's page: the box with its words, what was found as frames, or why nothing is shown and what still works. */
export function SearchView({
  query,
  state,
  open,
  onSearch,
  onMore,
  onRetry,
  onBroken,
}: {
  query: string;
  state: SearchState;
  open: Open;
  onSearch: (words: string) => void;
  onMore: () => void;
  onRetry: () => void;
  onBroken: (id: string) => void;
}) {
  const [words, setWords] = useState(query);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setWords(query), [query]);
  const clear = () => {
    setWords("");
    input.current?.focus();
  };
  const clearButton = (
    <button className="button button-quiet" type="button" onClick={clear}>
      Clear the words
    </button>
  );
  const current = state.query === query && state.status !== "idle";
  const loading = Boolean(query) && (!current || state.status === "loading");
  const answered = current ? state.answered : null;
  const photos = current ? state.photos : [];
  const failed = current && state.status === "failed";
  const forms = answered ? otherForms(state, answered.words) : [];
  const undivided = answered?.words.some(isUndivided) ?? false;
  return (
    <>
      <section className="page results-head" aria-labelledby="results-title">
        <SearchBox
          words={words}
          onWords={setWords}
          onSearch={onSearch}
          input={input}
        />
        <h1 className="results-title" id="results-title" tabIndex={-1}>
          {query ? (
            <>
              “<bdi>{query}</bdi>”
            </>
          ) : (
            "Search the collection"
          )}
        </h1>
        {answered && answered.total > 0 ? (
          <p className="section-meta">
            {count(answered.total)}{" "}
            {answered.total === 1 ? "photo matches" : "photos match"}{" "}
            {listed(answered.words, "or")}
            {forms.length ? <>, counting {listed(forms, "and")} too</> : null}
            {answered.ignored.length ? (
              <> · Not searched: {listed(answered.ignored, "and")}</>
            ) : null}
          </p>
        ) : null}
        {answered && answered.total > 0 && undivided ? (
          <p className="section-meta">{wholeRuns}</p>
        ) : null}
        {query ? null : (
          <p className="panel-text">
            Type a dish or an ingredient. The words are looked up in each
            photo’s title, caption and comments.
          </p>
        )}
      </section>
      <section className="page results" aria-label="Results">
        <p className="visually-hidden" role="status" aria-atomic="true">
          {searchAnnouncement(state, query)}
        </p>
        {current && state.restarted ? (
          <p className="notice">
            <Icon name="alert" />
            {startsAgain}
          </p>
        ) : null}
        {loading ? (
          <>
            <p className="loading-line">
              <span className="spinner" aria-hidden="true" />
              Searching
            </p>
            <Skeletons frames={18} />
          </>
        ) : null}
        {failed && state.failure === "refused" ? (
          <Panel
            icon="alert"
            error
            title="This search is too long."
            actions={
              <>
                {clearButton}
                <Browse open={open} />
              </>
            }
          >
            A search holds at most {longestSearch} characters; this one has{" "}
            {count([...query].length)}.
          </Panel>
        ) : null}
        {failed && state.failure !== "refused" ? (
          <Panel
            icon="alert"
            error
            title="The search did not work."
            actions={
              <>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={onRetry}
                >
                  <Icon name="retry" />
                  Try again
                </button>
                <Browse open={open} />
              </>
            }
          >
            {reasonOf(state.failure)} No answer came, so this does not say
            whether a photo matches.
          </Panel>
        ) : null}
        {answered && answered.words.length === 0 ? (
          <Panel
            icon="search"
            title={
              <>
                Nothing in “<bdi>{query}</bdi>” is a word to search.
              </>
            }
            actions={
              <>
                {clearButton}
                <Browse open={open} />
              </>
            }
          >
            <LeftOut
              words={answered.ignored.filter((word) => word.length > 1)}
              why="everyday English words are not searched."
            />
            <LeftOut
              words={answered.ignored.filter((word) => word.length === 1)}
              why="a single letter is not searched."
            />
            Type a dish or an ingredient.
          </Panel>
        ) : null}
        {answered && answered.words.length > 0 && answered.total === 0 ? (
          <Panel
            icon="search"
            title={
              <>
                No photos found for “<bdi>{query}</bdi>”.
              </>
            }
            actions={
              <>
                <Browse open={open} />
                {clearButton}
              </>
            }
          >
            {undivided ? (
              <>
                Nothing matches {listed(answered.words, "or")} as a whole word.{" "}
                {wholeRuns}
              </>
            ) : (
              <>
                No title, caption or comment has{" "}
                {answered.words.length === 1 ? "the word" : "any of the words"}{" "}
                {listed(answered.words, "or")}. A slip in a word is not
                corrected.
              </>
            )}
            {answered.ignored.length ? (
              <> Not searched: {listed(answered.ignored, "and")}.</>
            ) : null}
          </Panel>
        ) : null}
        {photos.length ? (
          <ul className="sheet sheet-home" aria-label="Photos found">
            {photos.map((frame, index) => (
              <FrameView
                key={frame.id}
                frame={frame}
                index={index}
                broken={state.broken[frame.id]}
                open={open}
                onBroken={onBroken}
              />
            ))}
          </ul>
        ) : null}
        {photos.length ? (
          <More
            state={state}
            total={answered?.total}
            reason={reasonOf(state.moreFailure)}
            onMore={onMore}
          />
        ) : null}
      </section>
    </>
  );
}
