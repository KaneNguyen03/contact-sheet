/** One of the shapes in the page's sprite, hidden from screen readers: the words beside it name it. */
export function Icon({ name, small }: { name: string; small?: boolean }) {
  return (
    <svg className={small ? "icon icon-sm" : "icon"} aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  );
}
