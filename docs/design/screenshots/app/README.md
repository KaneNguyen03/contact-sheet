# Screenshots of the application, entries 6 and 11

Real pages, not mock-ups: the built application served by `vite preview` on the local `workerd` runtime, with the collection seeded from the data folder (3,850 photos), taken in headless Chrome through the DevTools protocol at one device pixel per CSS pixel. Pictures marked "whole page" show the page from top to bottom; the others show one screen of it. Each is stored as a palette PNG. [CREDITS.md](CREDITS.md) gives the credit line of every photo they show.

The gallery at 1,440 pixels and the search pages were taken in entry 11, on the seed as it is now; the others are of entry 6. Between them, opening frame 009, candied fruit tagged "Hawker", became pork barbecue skewers tagged "Satay" (entry 7, [data-model.md](../../../data-model.md#tag)), and the dashed panel in the hero gave way to the search box. The pages as they are now, on the browser checks' 27 photos, are the reference pictures in [`qa/browser/pictures/`](../../../../qa/browser/pictures), which every pull request compares with.

The states that need a fault were made by answering one request in the browser instead of the Worker; the request and the answer are named under each picture. Nothing else was changed.

## Gallery

### Phone, 390 pixels, light and dark (whole page)

![Gallery at 390 pixels, light scheme](gallery-390-light.png)

![Gallery at 390 pixels, dark scheme](gallery-390-dark.png)

### Tablet, 768 pixels, light and dark (whole page)

![Gallery at 768 pixels, light scheme](gallery-768-light.png)

![Gallery at 768 pixels, dark scheme](gallery-768-dark.png)

### Desktop, 1,440 pixels, light and dark (whole page)

![Gallery at 1,440 pixels, light scheme](gallery-1440-light.png)

![Gallery at 1,440 pixels, dark scheme](gallery-1440-dark.png)

### A filter: Noodle, 1,440 pixels (whole page)

The address is `/?filter=noodle`; the chip carries `aria-current="page"` and the frames are numbered from 001 within the filter.

![Gallery filtered to Noodle at 1,440 pixels](gallery-filter-noodle-1440-light.png)

## Search, entry 11

Light scheme, whole page, at 390 and 1,440 pixels.

### Results: “grilled skewers at night”

Of these eighteen, only frame 006 has the word "night", in its title; the others are found by "grilled" or "skewers".

![Search results at 1,440 pixels](search-results-1440-light.png)

![Search results at 390 pixels](search-results-390-light.png)

### One word: “ramen”

![One word at 1,440 pixels](search-one-word-1440-light.png)

![One word at 390 pixels](search-one-word-390-light.png)

### Nothing found: “snowboard”

![Nothing found at 1,440 pixels](search-nothing-1440-light.png)

![Nothing found at 390 pixels](search-nothing-390-light.png)

### A search that fails: “noodle soup”

Every `/api/search` request answered 500.

![Search failed at 1,440 pixels](search-failed-1440-light.png)

![Search failed at 390 pixels](search-failed-390-light.png)

## Photo page

Photo `e0e5c230fce75698`, frame 001 of the collection, with its credit line, facts, caption and its own credit, labels and the comments state.

![Photo page at 390 pixels, light scheme](photo-390-light.png)

![Photo page at 390 pixels, dark scheme](photo-390-dark.png)

![Photo page at 1,440 pixels, light scheme](photo-1440-light.png)

![Photo page at 1,440 pixels, dark scheme](photo-1440-dark.png)

## States

### Loading

The first page request of the gallery was held without an answer.

![Gallery loading at 1,440 pixels](state-loading-1440.png)

### A filter with no photo

No filter of the seed is empty, so the answer to `/api/photos?filter=market` was the real one with no photo, no next page and the chip's count set to 0.

![Empty filter at 1,440 pixels](state-empty-filter-1440.png)

### Error, with a way back

Every `/api/photos` request answered 500.

![Gallery error at 1,440 pixels](state-error-1440.png)

### A later page fails while the first stays

After the first page loaded, the next page's request (the one with `cursor=`) answered 500. Frames 001 to 018 stay; the panel offers to try again.

![Next page failed at 1,440 pixels](state-page-failed-1440.png)

### The cursor no longer points

The next page's request answered 400 once, with the Worker's own refusal of a stale cursor. The gallery starts again from frame 001 and says why.

![Gallery started again at 1,440 pixels](state-cursor-restarted-1440.png)

### Photo not there

The real address `/photo/ffffffffffffffff`, which no photo has; the Worker answered 404.

![Missing photo at 1,440 pixels](state-photo-missing-1440.png)

### A picture does not load

The second thumbnail request answered 404. The gallery asked the Worker for that photo once, got the same address back, and drew frame 014 as a dashed box with words.

![Picture not available at 1,440 pixels](state-picture-failed-1440.png)

### Offline

After the first page loaded, the browser was set offline and the next page asked for. The banner says the visitor is offline; the frames already shown stay.

![Offline at 390 pixels](state-offline-390.png)
