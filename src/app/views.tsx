import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { Failure, Filter, Found, Frame, Photo } from "./api";
import type { GalleryState } from "./gallery";
import { Icon } from "./icon";
import type { ListingState } from "./listing";
import { galleryHref, photoHref, searchHref } from "./route";
import { SearchBox } from "./search-box";
import { count, creditText, describe, frameNumber, titleOf } from "./text";

export type Open = (event: MouseEvent<HTMLAnchorElement>, href: string) => void;

const sourceUrl = "https://github.com/KaneNguyen03/contact-sheet";

export const eagerFrames = 6;

function Sprite() {
  return (
    <svg className="visually-hidden" aria-hidden="true" focusable="false">
      <symbol id="i-search" viewBox="0 0 24 24">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </symbol>
      <symbol id="i-image" viewBox="0 0 24 24">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="2" />
        <path d="m21 16-5-5-9 9" />
      </symbol>
      <symbol id="i-ask" viewBox="0 0 24 24">
        <path d="M4 5h16v11H10l-6 4z" />
        <path d="M10 9a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1.1M12 14h.01" />
      </symbol>
      <symbol id="i-words" viewBox="0 0 24 24">
        <path d="M5 7V5h14v2M12 5v14M9 19h6" />
      </symbol>
      <symbol id="i-back" viewBox="0 0 24 24">
        <path d="M19 12H5m6-6-6 6 6 6" />
      </symbol>
      <symbol id="i-down" viewBox="0 0 24 24">
        <path d="M12 5v14m-6-6 6 6 6-6" />
      </symbol>
      <symbol id="i-external" viewBox="0 0 24 24">
        <path d="M14 4h6v6m0-6-9 9m7 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </symbol>
      <symbol id="i-retry" viewBox="0 0 24 24">
        <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
      </symbol>
      <symbol id="i-alert" viewBox="0 0 24 24">
        <path d="M12 3 2 20h20z" />
        <path d="M12 10v4m0 3h.01" />
      </symbol>
      <symbol id="i-offline" viewBox="0 0 24 24">
        <path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
      </symbol>
    </svg>
  );
}

function Wordmark({ open }: { open: Open }) {
  return (
    <a className="wordmark" href="/" onClick={(event) => open(event, "/")}>
      <svg className="wordmark-mark" viewBox="0 0 30 30" aria-hidden="true">
        {[
          [2, 9],
          [11.25, 9],
          [20.5, 9],
          [2, 17.5],
          [11.25, 17.5],
          [20.5, 17.5],
        ].map(([x, y], index) => (
          <rect
            key={`${x}-${y}`}
            className={index === 2 ? "cell cell-picked" : "cell"}
            x={x}
            y={y}
            width="7.5"
            height="5.5"
            rx="0.6"
          />
        ))}
        <path
          className="ring"
          d="M20.4 16.3c3 .6 6.8.3 8.5-.9 1.3-1.6.9-5.7-.9-6.9-2.6-1.2-6.9-1.1-8.6.2-1.4 1.4-1.3 5.5.5 7 1 .8 2.3 1.1 3.4 1.2"
        />
      </svg>
      Contact Sheet
    </a>
  );
}

export function Shell({
  page,
  online,
  open,
  children,
}: {
  page: "gallery" | "photo" | "search" | "missing";
  online: boolean;
  open: Open;
  children: ReactNode;
}) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Sprite />
      <header className="topbar">
        <div className="page topbar-inner">
          <Wordmark open={open} />
          <nav className="nav" aria-label="Main">
            <a
              href="/"
              aria-current={page === "gallery" ? "page" : undefined}
              onClick={(event) => open(event, "/")}
            >
              Collection
            </a>
          </nav>
        </div>
      </header>
      {online ? null : (
        <p className="offline-banner" role="status">
          <Icon name="offline" />
          You are offline. What is on the page stays.
        </p>
      )}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="page footer-inner">
          <p className="footer-credit">
            Every photo belongs to its author and is shared under CC BY 2.0; its
            page names the author and links to the original. Captions:{" "}
            <a href="https://google.github.io/localized-narratives/">
              Localized Narratives
            </a>
            , Google,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            . Labels:{" "}
            <a href="https://storage.googleapis.com/openimages/web/index.html">
              Open Images V7
            </a>
            , Google LLC,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            .
          </p>
          <nav className="footer-nav" aria-label="Site">
            <a href={sourceUrl}>Source on GitHub</a>
          </nav>
        </div>
      </footer>
    </>
  );
}

const foundWhere: Record<Found["in"], string> = {
  title: "Title has",
  caption: "Caption has",
  comments: "A comment matches",
};

function MatchDetail({ found }: { found: Found }) {
  return (
    <p className="match-detail">
      {foundWhere[found.in]}
      {found.runs.length ? (
        <>
          {" "}
          “
          {found.runs.map((run, index) =>
            index % 2 ? <mark key={index}>{run}</mark> : run,
          )}
          ”
        </>
      ) : null}
    </p>
  );
}

const failureText: Record<Failure, string> = {
  offline: "You seem to be offline.",
  refused: "The gallery did not accept this request.",
  missing: "The gallery did not answer at its address.",
  server: "The gallery had a problem on its side.",
};

export function FrameView({
  frame,
  index,
  broken,
  open,
  onBroken,
}: {
  frame: Frame;
  index: number;
  broken: "gone" | "failed" | undefined;
  open: Open;
  onBroken: (id: string) => void;
}) {
  const href = photoHref(frame.id);
  return (
    <li className="frame">
      <a
        className="frame-link"
        id={`frame-${frame.id}`}
        href={href}
        onClick={(event) => open(event, href)}
      >
        <span className="frame-figure">
          <span className="frame-image">
            {broken ? (
              <span className="frame-missing">
                {broken === "gone"
                  ? "No longer in the collection"
                  : "Picture not available"}
                <span className="visually-hidden">
                  : {describe(frame.caption)}
                </span>
              </span>
            ) : (
              <img
                src={frame.thumb.src}
                width={frame.thumb.width}
                height={frame.thumb.height}
                alt={describe(frame.caption)}
                loading={index < eagerFrames ? "eager" : "lazy"}
                decoding="async"
                onError={() => onBroken(frame.id)}
              />
            )}
          </span>
        </span>
        <span className="frame-rebate">
          <span className="frame-number" aria-hidden="true">
            {frameNumber(index)}
          </span>
          <span className="frame-tag">{frame.tag}</span>
        </span>
      </a>
      {frame.found ? <MatchDetail found={frame.found} /> : null}
    </li>
  );
}

export function Skeletons({ frames }: { frames: number }) {
  return (
    <ul className="sheet sheet-home" aria-hidden="true">
      {Array.from({ length: frames }, (_, index) => (
        <li className="frame frame-skeleton" key={index}>
          <span className="frame-image" />
          <span className="frame-rebate" />
        </li>
      ))}
    </ul>
  );
}

const range = (from: number, to: number) =>
  `${frameNumber(from - 1)}–${frameNumber(to - 1)}`;

function Strip({ frames }: { frames: readonly Frame[] }) {
  const first = frames.length >= 18 ? 12 : 0;
  const shown = frames.slice(first, first + 6);
  return (
    <figure className="hero-strip">
      <ul className="strip" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => {
          const frame = shown[index];
          return (
            <li
              className={frame ? "frame" : "frame frame-skeleton"}
              key={frame?.id ?? index}
            >
              <span className="frame-figure">
                <span className="frame-image">
                  {frame ? (
                    <img
                      src={frame.thumb.src}
                      width={frame.thumb.width}
                      height={frame.thumb.height}
                      alt=""
                      decoding="async"
                    />
                  ) : null}
                </span>
              </span>
              <span className="frame-rebate">
                <span className="frame-number">
                  {frameNumber(first + index)}
                </span>
                <span className="frame-tag">▸{first + index + 1}A</span>
              </span>
            </li>
          );
        })}
      </ul>
      <figcaption className="strip-note">
        <span>
          <strong>Soon, drag any frame into a search box</strong> to find more
          photos that look like it.
        </span>
      </figcaption>
    </figure>
  );
}

function HomeSearch({ onSearch }: { onSearch: (words: string) => void }) {
  const [words, setWords] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="hero-search">
      <SearchBox
        words={words}
        onWords={setWords}
        onSearch={onSearch}
        input={input}
      />
      <p className="composer-hint">
        Searching by words works now. Adding a photo that looks like what you
        want, and asking a question, are being built.
      </p>
    </div>
  );
}

const exampleSearch = "noodle soup at a stall";

function Hero({
  total,
  open,
  onSearch,
}: {
  total: number | null;
  open: Open;
  onSearch: (words: string) => void;
}) {
  return (
    <div>
      <p className="eyebrow">A searchable contact sheet</p>
      <h1 className="hero-title" id="hero-title" tabIndex={-1}>
        Search by words, by picture, or{" "}
        <span className="ringed">
          both.
          <svg
            className="ringed-mark"
            viewBox="0 0 200 80"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="pencil"
              d="M30 14C76 2 162 5 188 24c16 12 2 38-48 46-50 8-110 4-128-14C-2 42 14 20 64 11"
            />
          </svg>
        </span>
      </h1>
      <p className="hero-lede">
        {total === null ? (
          <span className="total total-pending" aria-hidden="true">
            0,000
          </span>
        ) : (
          <span className="total">{count(total)}</span>
        )}{" "}
        photos of <span className="theme-name">street food</span>, each
        described by a person, with labels people checked.
      </p>
      <HomeSearch onSearch={onSearch} />
      <ul className="ways" aria-label="Three ways to search; two are coming">
        <li>
          <a
            className="way"
            href={searchHref(exampleSearch)}
            onClick={(event) => open(event, searchHref(exampleSearch))}
          >
            <span className="way-glyph">
              <Icon name="words" />
            </span>
            <span className="way-kind">Words</span>
            <span className="way-text">{exampleSearch}</span>
          </a>
        </li>
        {[
          ["image", "Picture", "More like a photo you add"],
          ["ask", "Question", "Which stalls grill over charcoal?"],
        ].map(([icon = "", kind = "", text = ""]) => (
          <li key={kind}>
            <span className="way way-coming">
              <span className="way-glyph">
                <Icon name={icon} />
              </span>
              <span className="way-kind">
                {kind} <span className="visually-hidden">(coming)</span>
              </span>
              <span className="way-text">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chips({
  filters,
  selected,
  open,
}: {
  filters: readonly Filter[];
  selected: string;
  open: Open;
}) {
  return (
    <ul className="filters" aria-label="Filter by label">
      {filters.map((filter) => {
        const href = galleryHref(filter.slug);
        return (
          <li key={filter.slug}>
            <a
              className="chip"
              href={href}
              aria-current={filter.slug === selected ? "page" : undefined}
              onClick={(event) => open(event, href)}
            >
              {filter.name}{" "}
              <span className="chip-count">{count(filter.count)}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function ShowAll({ open }: { open: Open }) {
  return (
    <a
      className="button button-secondary"
      href="/"
      onClick={(event) => open(event, "/")}
    >
      Show every frame
    </a>
  );
}

/** The next page's frame numbers, when a listing has `total` frames in all. */
export const nextRange = (state: ListingState, total: number | undefined) => {
  const shown = state.photos.length;
  return range(shown + 1, Math.min(shown + 18, total ?? shown + 18));
};

const selectedOf = (state: GalleryState) =>
  state.filters.find((filter) => filter.slug === state.filter);

/** The one sentence the gallery's live region says for its state, so a screen reader hears each page and each filter's result once. */
export function announcement(state: GalleryState) {
  if (state.status === "idle" || state.status === "loading") {
    return "Loading frames 001–018.";
  }
  if (state.status === "failed") {
    return state.failure === "refused"
      ? "The gallery has no filter by that name."
      : `The collection could not be loaded. ${failureText[state.failure ?? "server"]}`;
  }
  const total = selectedOf(state)?.count;
  if (state.more === "loading") {
    return `Loading frames ${nextRange(state, total)}.`;
  }
  if (state.more === "failed") {
    return `Frames ${nextRange(state, total)} did not load. ${failureText[state.moreFailure ?? "server"]}`;
  }
  const shown = state.photos.length;
  if (shown === 0) return "No frames carry this label yet.";
  const selected = selectedOf(state);
  const of = selected ? ` of ${count(selected.count)}` : "";
  const name = selected && selected.slug !== "all" ? `${selected.name}: ` : "";
  const restart = state.restarted
    ? "The collection changed while you were looking, so it starts again from frame 001. "
    : "";
  return `${restart}${name}${count(shown)}${of} frames shown.`;
}

/** What stands under a listing's frames: the button for the next page, its loading, its failure, or the end. */
export function More({
  state,
  total,
  reason,
  onMore,
}: {
  state: ListingState;
  total: number | undefined;
  reason: string;
  onMore: () => void;
}) {
  const shown = state.photos.length;
  if (!state.next) {
    return (
      <p className="end-note">
        {shown === 1
          ? "The one frame is shown."
          : `All ${count(shown)} frames are shown.`}
      </p>
    );
  }
  if (state.more === "loading") {
    return (
      <>
        <p className="loading-line">
          <span className="spinner" aria-hidden="true" />
          Loading frames {nextRange(state, total)}
        </p>
        <Skeletons frames={6} />
      </>
    );
  }
  if (state.more === "failed") {
    return (
      <div className="notice more-failed">
        <Icon name="alert" />
        <p>
          Frames {nextRange(state, total)} did not load. {reason} The frames
          above stay.
        </p>
        <button
          className="button button-secondary"
          type="button"
          id="more-retry"
          onClick={onMore}
        >
          <Icon name="retry" />
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className="more">
      <button
        className="button button-secondary"
        type="button"
        onClick={onMore}
      >
        Show frames {nextRange(state, total)}
      </button>
    </div>
  );
}

export function GalleryView({
  state,
  open,
  onSearch,
  onMore,
  onRetry,
  onBroken,
}: {
  state: GalleryState;
  open: Open;
  onSearch: (words: string) => void;
  onMore: () => void;
  onRetry: () => void;
  onBroken: (id: string) => void;
}) {
  const selected = selectedOf(state);
  const total =
    state.filters.find((filter) => filter.slug === "all")?.count ?? null;
  const shown = state.photos.length;
  return (
    <>
      <section className="page hero" aria-labelledby="hero-title">
        <Hero total={total} open={open} onSearch={onSearch} />
        <Strip frames={state.photos} />
      </section>
      <section
        className="page collection"
        id="collection"
        aria-labelledby="collection-title"
      >
        <div className="section-head">
          <h2 className="section-title" id="collection-title">
            The collection
          </h2>
          <p className="section-meta">
            {selected
              ? `${count(selected.count)} ${selected.count === 1 ? "frame" : "frames"}${selected.slug === "all" ? "" : ` · ${selected.name}`}`
              : " "}
          </p>
          <Chips filters={state.filters} selected={state.filter} open={open} />
        </div>
        <p className="visually-hidden" role="status" aria-atomic="true">
          {announcement(state)}
        </p>
        {state.restarted ? (
          <p className="notice">
            <Icon name="alert" />
            The collection changed while you were looking, so it starts again
            from frame 001.
          </p>
        ) : null}
        {state.status === "failed" ? (
          <div className="panel state-panel">
            <h3 className="panel-title">
              {state.failure === "refused"
                ? "The gallery has no filter by that name."
                : "The collection could not be loaded."}
            </h3>
            <p className="panel-text">
              {state.failure === "refused"
                ? "The address names a filter the gallery does not offer."
                : `${failureText[state.failure ?? "server"]} Nothing was lost; try again in a moment.`}
            </p>
            <div className="panel-actions">
              {state.failure === "refused" ? null : (
                <button
                  className="button button-primary"
                  type="button"
                  onClick={onRetry}
                >
                  <Icon name="retry" />
                  Try again
                </button>
              )}
              <ShowAll open={open} />
            </div>
          </div>
        ) : null}
        {state.status === "ready" && shown === 0 ? (
          <div className="panel state-panel">
            <h3 className="panel-title">No frames carry this label yet.</h3>
            <p className="panel-text">
              The other filters and the whole collection are still here.
            </p>
            <div className="panel-actions">
              <ShowAll open={open} />
            </div>
          </div>
        ) : null}
        {state.status === "loading" || state.status === "idle" ? (
          <>
            <p className="loading-line">
              <span className="spinner" aria-hidden="true" />
              Loading frames 001–018
            </p>
            <Skeletons frames={18} />
          </>
        ) : null}
        {shown > 0 ? (
          <ul className="sheet sheet-home" aria-label="Frames">
            {state.photos.map((frame, index) => (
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
        {state.status === "ready" && shown > 0 ? (
          <More
            state={state}
            total={selected?.count}
            reason={failureText[state.moreFailure ?? "server"]}
            onMore={onMore}
          />
        ) : null}
      </section>
    </>
  );
}

function Credit({ attribution }: { attribution: Photo["attribution"] }) {
  const title = creditText(attribution.title);
  return (
    <>
      {title ? (
        <>
          “
          <a href={attribution.landingUrl}>
            <bdi>{title}</bdi>
          </a>
          ”
        </>
      ) : (
        <a href={attribution.landingUrl}>Photo</a>
      )}{" "}
      by{" "}
      <a href={attribution.authorProfileUrl}>
        <bdi>{creditText(attribution.author)}</bdi>
      </a>
      , licensed under{" "}
      <a className="nowrap" href={attribution.licenseUrl}>
        {attribution.licenseName}
      </a>
      . {attribution.changes}.
    </>
  );
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="external" href={href}>
      {children}
      <Icon name="external" small />
    </a>
  );
}

function BackLink({ open }: { open: Open }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <a href="/" onClick={(event) => open(event, "/")}>
        <Icon name="back" small />
        Back to the collection
      </a>
    </nav>
  );
}

function Comments({ comments }: { comments: Photo["comments"] }) {
  return (
    <section className="comments" aria-labelledby="comments-title">
      <div className="section-head">
        <h2 className="section-title" id="comments-title">
          Comments
        </h2>
        <p className="section-meta">{comments.length}</p>
      </div>
      {comments.length === 0 ? (
        <p className="comments-closed">
          No comments yet. Comments open once sign-in arrives.
        </p>
      ) : (
        <ol className="comment-list">
          {comments.map((comment) => (
            <li
              key={comment.id}
              className={
                comment.removed ? "comment comment-removed" : "comment"
              }
            >
              <p className="comment-head">
                <span className="comment-name">
                  {comment.removed ? "Removed by a moderator" : "A visitor"}
                </span>
                <time className="comment-time" dateTime={comment.createdAt}>
                  {comment.createdAt.slice(0, 10)}
                </time>
              </p>
              <p className="comment-text">
                {comment.removed
                  ? "This comment was taken down after a report."
                  : comment.body}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const annotationCredit = (
  <p className="annotation-credit">
    Captions:{" "}
    <a href="https://google.github.io/localized-narratives/">
      Localized Narratives
    </a>
    , from J. Pont-Tuset, J. Uijlings, S. Changpinyo, R. Soricut and V. Ferrari,
    “Connecting Vision and Language with Localized Narratives”, ECCV 2020;
    Google, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
    . Labels:{" "}
    <a href="https://storage.googleapis.com/openimages/web/index.html">
      Open Images V7
    </a>
    , Google LLC,{" "}
    <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
  </p>
);

export function PhotoView({
  photo,
  broken,
  open,
  onBroken,
}: {
  photo: Photo;
  broken: boolean;
  open: Open;
  onBroken: () => void;
}) {
  const { large } = photo.pictures;
  const { attribution } = photo;
  return (
    <div className="page photo-page">
      <BackLink open={open} />
      <div className="photo-layout">
        <figure className="photo-figure">
          {broken ? (
            <div
              className="photo-missing"
              style={{ aspectRatio: `${large.width} / ${large.height}` }}
            >
              This picture is not available.
            </div>
          ) : (
            <img
              src={large.src}
              width={large.width}
              height={large.height}
              alt="The photo, described under Caption"
              fetchPriority="high"
              onError={onBroken}
            />
          )}
          <figcaption className="photo-credit">
            <Credit attribution={attribution} />
          </figcaption>
        </figure>
        <div className="photo-side">
          <div>
            <p className="eyebrow">
              Frame {photo.id} · <span className="theme-name">{photo.tag}</span>
            </p>
            <h1 className="photo-title" tabIndex={-1}>
              <bdi>{titleOf(photo)}</bdi>
            </h1>
          </div>
          <dl className="facts">
            <dt>Photo</dt>
            <dd>
              <External href={attribution.authorProfileUrl}>
                <bdi>{creditText(attribution.author)}</bdi>
              </External>
            </dd>
            <dt>Licence</dt>
            <dd>
              <External href={attribution.licenseUrl}>
                {attribution.licenseName}
              </External>
              <span className="facts-note">
                Anyone may share and adapt it, as long as the photographer is
                credited.
              </span>
            </dd>
            <dt>Source</dt>
            <dd>
              <External href={attribution.landingUrl}>
                Original on Flickr
              </External>
              <span className="facts-note">Through {attribution.via}</span>
            </dd>
            <dt>Changes</dt>
            <dd>{attribution.changes}</dd>
          </dl>
          <section aria-labelledby="caption-title">
            <h2 className="block-title" id="caption-title">
              Caption
            </h2>
            <p className="caption-text">{photo.caption}</p>
            {annotationCredit}
          </section>
          <section aria-labelledby="labels-title">
            <h2 className="block-title" id="labels-title">
              Labels, checked by people
            </h2>
            <ul className="chips">
              {photo.labels.map((label) => (
                <li key={label}>
                  <span className="chip chip-static">{label}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <div className="photo-lower">
        <Comments comments={photo.comments} />
      </div>
    </div>
  );
}

export function PhotoLoading({ open }: { open: Open }) {
  return (
    <div className="page photo-page photo-loading">
      <BackLink open={open} />
      <h1 className="visually-hidden" tabIndex={-1}>
        Loading the photo
      </h1>
      <p className="loading-line" role="status">
        <span className="spinner" aria-hidden="true" />
        Loading the photo
      </p>
      <div className="photo-layout" aria-hidden="true">
        <div className="photo-skeleton" />
        <div className="photo-side">
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      </div>
    </div>
  );
}

export function PhotoFailed({
  failure,
  open,
  onRetry,
}: {
  failure: Failure;
  open: Open;
  onRetry: () => void;
}) {
  return (
    <div className="page photo-page">
      <BackLink open={open} />
      <div className="panel state-panel" role="alert">
        <h1 className="panel-title" tabIndex={-1}>
          This photo could not be loaded.
        </h1>
        <p className="panel-text">
          {failureText[failure]} The collection is still there.
        </p>
        <div className="panel-actions">
          <button
            className="button button-primary"
            type="button"
            onClick={onRetry}
          >
            <Icon name="retry" />
            Try again
          </button>
          <a
            className="button button-secondary"
            href="/"
            onClick={(event) => open(event, "/")}
          >
            Back to the collection
          </a>
        </div>
      </div>
    </div>
  );
}

export function NotFoundView({ photo, open }: { photo: boolean; open: Open }) {
  return (
    <div className="page not-found">
      <p className="eyebrow">Not found</p>
      <h1 className="not-found-title" tabIndex={-1}>
        {photo ? "No photo has this address." : "Nothing is at this address."}
      </h1>
      <p className="panel-text">
        {photo
          ? "It may have been removed from the collection, or the address may be mistyped."
          : "The address may be mistyped. The collection is one click away."}
      </p>
      <p className="panel-actions">
        <a
          className="button button-primary"
          href="/"
          onClick={(event) => open(event, "/")}
        >
          Go to the collection
        </a>
      </p>
    </div>
  );
}
