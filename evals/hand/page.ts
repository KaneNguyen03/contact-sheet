import {
  firstOpen,
  inSight,
  keyAction,
  labelsDownload,
  progressOf,
  restoredState,
  stateText,
  storageKeyOf,
  type Mark,
  type PageData,
  type PageQuery,
} from "./labels.ts";

const choices: readonly { mark: Mark; key: string; label: string }[] = [
  { mark: 0, key: "0", label: "Not relevant" },
  { mark: 1, key: "1", label: "Relevant" },
  { mark: 2, key: "2", label: "Exactly" },
  { mark: "skip", key: "S", label: "Unsure, skip" },
];

const kindOf = (query: PageQuery) =>
  [
    query.text !== undefined && query.queryPhoto !== undefined
      ? "Photo + words"
      : query.queryPhoto !== undefined
        ? "Photo"
        : "Words",
    ...(query.language === "vi" ? ["Tiếng Việt"] : []),
  ].join(" · ");

/** Runs the labelling page in `doc`, saving progress to `storage` when the browser allows it. */
export function start(doc: Document, storage: Storage | null): void {
  const element = <T extends HTMLElement>(id: string) =>
    doc.getElementById(id) as T;
  const data = JSON.parse(element("page-data").textContent ?? "{}") as PageData;
  const storageKey = storageKeyOf(data);
  const warn = () => {
    element("storage-warning").hidden = false;
  };
  const saved = restoredState(
    (() => {
      try {
        if (!storage) throw new Error("no storage");
        return storage.getItem(storageKey);
      } catch {
        warn();
        return null;
      }
    })(),
    data,
  );
  const marks = saved.marks;
  let queryIndex = saved.query;
  let sinceDownload = saved.sinceDownload;
  let photoIndex = 0;
  const cards: HTMLElement[] = [];

  const save = () => {
    try {
      if (!storage) throw new Error("no storage");
      storage.setItem(
        storageKey,
        stateText({ marks, query: queryIndex, sinceDownload }),
      );
    } catch {
      warn();
    }
  };
  const query = () => data.queries[queryIndex] as PageQuery;
  const markOf = (index: number) =>
    marks[query().id]?.[query().photos[index]?.imageId ?? ""];
  const headerBottom = () => element("query").getBoundingClientRect().bottom;

  const updateCounts = () => {
    const all = progressOf(data.queries, marks);
    element("left").textContent =
      `${all.left} of ${all.total} left · ${all.skipped} unsure · ${sinceDownload} not downloaded`;
    const bar = element<HTMLProgressElement>("progress");
    bar.max = Math.max(all.total, 1);
    bar.value = all.graded + all.skipped;
    const jump = element<HTMLSelectElement>("jump");
    data.queries.forEach((item, index) => {
      const own = progressOf([item], marks);
      const option = jump.options[index];
      if (option) {
        option.textContent = `${index + 1}. ${item.text ?? "(photo)"}: ${own.left === 0 ? "done" : `${own.left} left`}`;
      }
    });
    const own = progressOf([query()], marks);
    element("query-left").textContent =
      own.left === 0
        ? `Query ${queryIndex + 1} of ${data.queries.length} is done.`
        : `Query ${queryIndex + 1} of ${data.queries.length}: ${own.left} of ${own.total} photos left.`;
    element("next-end").classList.toggle("ready", own.left === 0);
  };

  const reveal = (target: HTMLElement) => {
    doc.documentElement.style.setProperty(
      "--sticky-height",
      `${element("query").offsetHeight + 8}px`,
    );
    target.scrollIntoView({ block: "nearest" });
    if (target.getBoundingClientRect().top < headerBottom()) {
      target.scrollIntoView({ block: "start" });
    }
  };

  const showCurrent = (focus: boolean) => {
    cards.forEach((card, index) =>
      card.classList.toggle("current", index === photoIndex),
    );
    const card = cards[photoIndex];
    if (card && focus) {
      card.focus({ preventScroll: true });
      reveal(card);
    }
  };

  const paintCard = (index: number) => {
    const card = cards[index];
    const mark = markOf(index);
    if (!card) return;
    card.dataset.mark = mark === undefined ? "" : String(mark);
    card.querySelectorAll("button").forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.mark === String(mark)),
      );
    });
  };

  const mark = (index: number, value: Mark) => {
    const current = query();
    const photo = current.photos[index];
    if (!photo) return;
    marks[current.id] = { ...marks[current.id], [photo.imageId]: value };
    sinceDownload += 1;
    element("saved").hidden = true;
    save();
    paintCard(index);
    updateCounts();
    const next = cards.findIndex(
      (_, later) => later > index && markOf(later) === undefined,
    );
    if (next !== -1) {
      photoIndex = next;
      showCurrent(true);
    } else if (progressOf([current], marks).left === 0) {
      photoIndex = index;
      showCurrent(false);
      element("next-end").focus();
    } else {
      photoIndex = Math.min(index + 1, cards.length - 1);
      showCurrent(true);
    }
  };

  const renderQuery = () => {
    const current = query();
    element("kind").textContent = kindOf(current);
    const text = element("query-text");
    text.textContent = current.text ?? "Photos like this one";
    text.lang = current.language ?? "en";
    element("guideline").textContent = current.guideline;
    const queryPhoto = element<HTMLImageElement>("query-photo");
    queryPhoto.hidden = current.queryPhoto === undefined;
    queryPhoto.src = current.queryPhoto ?? "";
    queryPhoto.classList.remove("large");
    element<HTMLSelectElement>("jump").selectedIndex = queryIndex;
    const list = element("photos");
    list.replaceChildren();
    cards.length = 0;
    current.photos.forEach((photo, index) => {
      const card = doc.createElement("li");
      card.className = "card";
      card.tabIndex = -1;
      const label = `Photo ${index + 1} of ${current.photos.length}`;
      card.setAttribute("aria-label", label);
      const image = doc.createElement("img");
      image.src = photo.src;
      image.alt = label;
      if (photo.width && photo.height) {
        image.width = photo.width;
        image.height = photo.height;
      }
      image.decoding = "async";
      image.loading = "lazy";
      const group = doc.createElement("div");
      group.className = "choices";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", `Grade of photo ${index + 1}`);
      for (const choice of choices) {
        const button = doc.createElement("button");
        button.type = "button";
        button.dataset.mark = String(choice.mark);
        const key = doc.createElement("kbd");
        key.textContent = choice.key;
        const name = doc.createElement("span");
        name.textContent = choice.label;
        button.append(key, name);
        button.addEventListener("click", () => {
          photoIndex = index;
          mark(index, choice.mark);
        });
        group.append(button);
      }
      card.append(image, group);
      card.addEventListener("focusin", () => {
        photoIndex = index;
        showCurrent(false);
      });
      list.append(card);
      cards.push(card);
      paintCard(index);
    });
    photoIndex = firstOpen(current, marks);
    showCurrent(false);
    updateCounts();
  };

  const goTo = (index: number) => {
    if (index < 0 || index >= data.queries.length) return;
    queryIndex = index;
    save();
    renderQuery();
    showCurrent(true);
  };

  const move = (step: number) => {
    photoIndex = Math.min(Math.max(photoIndex + step, 0), cards.length - 1);
    showCurrent(true);
  };

  const jump = element<HTMLSelectElement>("jump");
  data.queries.forEach(() => jump.append(doc.createElement("option")));
  jump.addEventListener("change", () => goTo(jump.selectedIndex));
  element("previous").addEventListener("click", () => goTo(queryIndex - 1));
  element("next").addEventListener("click", () => goTo(queryIndex + 1));
  element("next-end").addEventListener("click", () => goTo(queryIndex + 1));
  element("query-photo").addEventListener("click", () =>
    element("query-photo").classList.toggle("large"),
  );
  element("download").addEventListener("click", () => {
    const file = labelsDownload(data, marks);
    const link = doc.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([file.text], { type: "application/json" }),
    );
    link.download = file.name;
    doc.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    sinceDownload = 0;
    save();
    updateCounts();
    const all = progressOf(data.queries, marks);
    element("saved-name").textContent =
      `Sent to your downloads: ${file.name} (${all.graded} grades, ${all.skipped} unsure) at ${new Date().toLocaleTimeString()}.`;
    element("saved").hidden = false;
    element<HTMLTextAreaElement>("fallback-text").value = file.text;
  });
  element("show-text").addEventListener("click", () => {
    element("fallback").hidden = false;
    const text = element<HTMLTextAreaElement>("fallback-text");
    reveal(text);
    text.select();
  });

  doc.addEventListener("keydown", (event) => {
    const action = keyAction(event.key);
    if (
      !action ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target instanceof HTMLSelectElement ||
      event.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    event.preventDefault();
    if ("query" in action) return goTo(queryIndex + action.query);
    if ("move" in action) return move(action.move);
    const card = cards[photoIndex];
    if (!card) return;
    if (
      !inSight(
        card.getBoundingClientRect().top,
        headerBottom(),
        doc.documentElement.clientHeight,
      )
    ) {
      return showCurrent(true);
    }
    mark(photoIndex, action.mark);
  });

  element<HTMLDetailsElement>("help").open = Object.keys(marks).length === 0;
  save();
  renderQuery();
}
