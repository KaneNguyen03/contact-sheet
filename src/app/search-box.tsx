import { type RefObject } from "react";
import { Icon } from "./icon";
import { longestSearch } from "./text";

/** The search box of the mock-ups, for words only: it searches on Enter or on its button, never while the visitor types. */
export function SearchBox({
  words,
  onWords,
  onSearch,
  input,
}: {
  words: string;
  onWords: (words: string) => void;
  onSearch: (words: string) => void;
  input: RefObject<HTMLInputElement | null>;
}) {
  return (
    <form
      className="composer"
      role="search"
      action="/search"
      method="get"
      onSubmit={(event) => {
        event.preventDefault();
        const typed = words.trim();
        if (typed) onSearch(typed);
        else input.current?.focus();
      }}
    >
      <label className="composer-field">
        <span className="visually-hidden">Words to search</span>
        <input
          ref={input}
          type="search"
          name="q"
          value={words}
          maxLength={longestSearch}
          placeholder="A dish, a place, a colour"
          autoComplete="off"
          onChange={(event) => onWords(event.target.value)}
        />
      </label>
      <button className="button button-primary" type="submit">
        <Icon name="search" />
        <span className="composer-submit-label">Search</span>
      </button>
    </form>
  );
}
