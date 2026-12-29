#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  01) sed -i 's|  useEffect(() => keepScroll(), \[\]);||' src/app/App.tsx ;;
  02) sed -i 's|    if (target) document.getElementById(target)?.focus();||' src/app/App.tsx ;;
  03) perl -0pi -e 's|<a href=\{attribution.authorProfileUrl\}>\n(\s*)<bdi>\{creditText\(attribution.author\)\}</bdi>\n(\s*)</a>|<span>\n$1<bdi>{creditText(attribution.author)}</bdi>\n$2</span>|' src/app/views.tsx ;;
  04) sed -i 's|              src={large.src}|              src={large.src.replace("large.jpg", "larg.jpg")}|' src/app/views.tsx ;;
  05) perl -0pi -e 's|const kept =\n\s*state.filter === filter &&\n|const kept =\n|' src/app/gallery.ts ;;
  06) sed -i 's|<p className="loading-line">|<p className="loading-line" role="status">|' src/app/views.tsx ;;
  07) perl -0pi -e 's|\.photo-figure img \{\n  inline-size: 100%;|.photo-figure img {\n  inline-size: auto;|' src/styles/app.css ;;
  08) perl -0pi -e 's|\{filter.name\}\{" "\}\n\s*<span className="chip-count">|<span className="chip-count" aria-hidden="true">|' src/app/views.tsx ;;
  09) sed -i 's|--color-ink-muted: #5d584e;|--color-ink-muted: #b4ad9f;|' src/styles/tokens.css ;;
  10) sed -i 's|          You are offline. What is on the page stays.||' src/app/views.tsx ;;
  11) sed -i 's|^createRoot(container).render(|if (sessionStorage.getItem("seen")) createRoot(container).render(|' src/main.tsx
      printf 'sessionStorage.setItem("seen", "1");\n' >> src/main.tsx ;;
  12) sed -i 's|      if (action.kind === "back") {|      if (action.kind === "back" \&\& false) {|' src/app/App.tsx ;;
  13) perl -0pi -e 's|  useLayoutEffect\(\(\) => \{\n    window.scrollTo\(0, 0\);\n  \}, \[id\]\);\n||' src/app/App.tsx ;;
  14) sed -i 's|href="#main"|href="#mian"|' src/app/views.tsx ;;
  15) sed -i 's|const afterCursor = "coalesce((SELECT position FROM images WHERE id = ?1), 0)";|const afterCursor = "coalesce((SELECT 0 FROM images WHERE id = ?1), 0)";|' worker/gallery.ts ;;
  16) sed -i 's|                alt={describe(frame.caption)}|                alt=""|' src/app/views.tsx ;;
  17) perl -0pi -e 's|              src=\{large.src\}\n              width=\{large.width\}\n              height=\{large.height\}\n|              src={large.src}\n|' src/app/views.tsx ;;
  *) echo "no broken site $1"; exit 2 ;;
esac
git diff --stat
test -n "$(git status --porcelain -- src worker)"
