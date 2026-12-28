# Photo dataset

Contact Sheet holds 4,000 photos of street food and street-food dishes from Open Images V7, each with a human caption from Localized Narratives and the human-verified labels Open Images gives it. The ingestion script in [`ingest/`](../../ingest) selects them, downloads and resizes them, and writes [`manifest.jsonl`](manifest.jsonl): one row per photo with everything needed to credit its author and trace it to its source. The gallery shows 3,850 of them: the other 150 are held out as image queries ([golden.md](../evals/golden.md#the-searchable-collection-is-3850-photos)), and the seed of plan entry 5 leaves them out ([data-model.md](../data-model.md)).

## Source

Read on 24 December 2026 from the addresses on the [Open Images V7 download page](https://storage.googleapis.com/openimages/web/download_v7.html) and the [Localized Narratives page](https://google.github.io/localized-narratives/). The script checks each file's MD5 against the `x-goog-hash` header the host publishes and records it in `sources/sources.json` in the data folder.

| Local file                       | Published file                                                                                          | Bytes         | MD5 (base64)               | Rows kept  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------- | -------------------------- | ---------- |
| `class-descriptions.csv`         | <https://storage.googleapis.com/openimages/v7/oidv7-class-descriptions.csv>                             | 501,178       | `Kqy5GbIHxQ8qCEgipcJzbA==` | whole file |
| `validation-captions.jsonl`      | <https://storage.googleapis.com/localized-narratives/annotations/open_images_validation_captions.jsonl> | 10,125,320    | `yIEX88uvUU/Sx5E0Pxm4EA==` | whole file |
| `validation-positive-labels.csv` | <https://storage.googleapis.com/openimages/v7/oidv7-val-annotations-human-imagelabels.csv>              | 28,392,297    | `hyDnL7h7iaxLrSd+B2vR7A==` | 390,797    |
| `validation-images.csv`          | <https://storage.googleapis.com/openimages/2018_04/validation/validation-images-with-rotation.csv>      | 15,245,485    | `ZDpU5DsLq4rM6IF7SlaXgA==` | 41,620     |
| `test-captions.jsonl`            | <https://storage.googleapis.com/localized-narratives/annotations/open_images_test_captions.jsonl>       | 31,058,347    | `X1BNBImJjXX42qJz5PX+fA==` | whole file |
| `test-positive-labels.csv`       | <https://storage.googleapis.com/openimages/v7/oidv7-test-annotations-human-imagelabels.csv>             | 93,606,939    | `inEaFSCYuY0dnnaHZGMloQ==` | 1,319,751  |
| `test-images.csv`                | <https://storage.googleapis.com/openimages/2018_04/test/test-images-with-rotation.csv>                  | 45,227,339    | `2DL+t3Wzy3gHe/iuNQrc5Q==` | 125,436    |
| `train-captions.jsonl`           | <https://storage.googleapis.com/localized-narratives/annotations/open_images_train_v6_captions.jsonl>   | 138,522,519   | `5hbFYE5HQK9ewiFWZCItNA==` | whole file |
| `train-positive-labels.csv`      | <https://storage.googleapis.com/openimages/v7/oidv7-train-annotations-human-imagelabels.csv>            | 2,735,816,020 | `rICOYIXw6zUBzHoFKDGnsA==` | 3,430,182  |
| `train-images.csv`               | <https://storage.googleapis.com/openimages/v6/oidv6-train-images-with-labels-with-rotation.csv>         | 2,684,720,962 | `00pZNX5T6enOhmscsauwTw==` | 504,413    |

Notes:

- The captions come from the "textual captions only" files, which hold the same captions as the full narratives without voice and mouse traces (about 180 MB in all instead of about 20 GB).
- The train label file and the train image list (2.7 GB each) are streamed and never stored whole: only rows of captioned images are kept, and of the labels only the positive ones (`Confidence` 1).
- **Photo files come from the CVDF mirror**, `https://open-images-dataset.s3.amazonaws.com/{split}/{imageId}.jpg`, which the Open Images download page links for downloading images ([CVDF instructions](https://github.com/cvdfoundation/open-images-dataset#download-images-with-bounding-boxes-annotations)). The mirror holds the dataset's own copies, rescaled to 1,024 pixels on the long side (3,942 of the 4,000; a few are smaller, four were larger). The manifest keeps each photo's Flickr `OriginalURL` and landing page for attribution.
- Why not Flickr: the first runs downloaded from each `OriginalURL` on Flickr. After about 90 requests in one minute Flickr's CDN answered HTTP 429 to the script for about an hour; after it lifted, about 50 more requests at one every three to four seconds brought the 429 back. At that pace 5,000 requests would take a day or more, so the photos come from the mirror, which is built for bulk download. Of 132 photos tried on Flickr, 20 (15 percent) answered HTTP 404 or 410: their authors have deleted them or made them private. The mirror still serves such photos, so the gallery includes some photos that are no longer on Flickr; see "Not verified". Section 7(b) of the [CC BY 2.0 licence](https://creativecommons.org/licenses/by/2.0/legalcode) says that when an author stops distributing a work, the licence is not withdrawn for copies already received; the owner has not yet decided whether to keep these photos.
- **Rotation.** The mirror stores the pixels as uploaded, so the script turns each photo counter-clockwise by the `Rotation` column (0, 90, 180 or 270 degrees; checked by eye on two photos listed with 270). Of 671,469 image rows kept, 6,556 need a turn and 92,153 give no rotation; those are used as stored. Flickr itself now serves photos already upright and capped at 1,024 pixels, so `OriginalSize` and `OriginalMD5` describe files that no longer exist and are not checked.

## Licences

| What                                  | Licence                                                                                                                                                | Holder                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Each photo                            | Listed by Open Images as [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/); the script keeps only rows whose `License` is exactly that address | The author named in the row                                                                                      |
| Image-level labels and the image list | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                                                                                              | Google LLC ([Open Images licences](https://storage.googleapis.com/openimages/web/factsfigures_v7.html#licenses)) |
| Captions (Localized Narratives)       | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                                                                                              | Google LLC ([Localized Narratives licence](https://google.github.io/localized-narratives/))                      |

Open Images says: "while we tried to identify images that are licensed under a Creative Commons Attribution license, we make no representations or warranties regarding the license status of each image and you should verify the license for each image yourself."

## Attribution the application must show

**Per photo**, next to the photo on its own page and in any view that shows it large, built from the manifest row, with the three links:

> "{title}" by {author}, licensed under CC BY 2.0. Resized{, rotated} and re-encoded.

- `{title}` links to `landingUrl`; when `title` is empty, write "Photo" instead of the quoted title.
- `{author}` links to `authorProfileUrl`.
- "CC BY 2.0" links to `licenseUrl`.
- ", rotated" appears only when `rotation` is not 0, since the photo was turned as the dataset says.

The gallery grid may show only the photo, as long as each photo links to its page with that line.

**For the annotations**, once on the attribution page and under every caption block or "ask" answer that quotes a caption:

> Captions: Localized Narratives, from J. Pont-Tuset, J. Uijlings, S. Changpinyo, R. Soricut and V. Ferrari, "Connecting Vision and Language with Localized Narratives", ECCV 2020; Google, CC BY 4.0. Labels: Open Images V7, Google LLC, CC BY 4.0.

Link "Localized Narratives" to <https://google.github.io/localized-narratives/>, "Open Images V7" to <https://storage.googleapis.com/openimages/web/index.html> and each "CC BY 4.0" to <https://creativecommons.org/licenses/by/4.0/>.

## Selection rule

1. **Splits.** Validation, test and train, the three splits Localized Narratives covers. Validation and test alone give 2,198 photos in tiers 1 to 4; train adds 867 more. Tier 5 fills the remaining 935.
2. **Labels.** Only human-verified positive image-level labels (`Source` verification or crowdsource-verification, `Confidence` 1). Machine labels are not used.
3. **Theme.** A photo takes the first of these tiers whose every group it matches with at least one label. Every tier also needs a food label: Food, Dish, Cuisine, Meal, Fast food, Snack, Meat, Recipe, Ingredient, Staple food, Produce or Street food.

   | Tier | Name                                     | Needs a positive label from                                                                                                         | Candidates | Selected |
   | ---- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
   | 1    | Street food and vendors                  | Street food, Hawker, Vendor or Food truck                                                                                           | 142        | 142      |
   | 2    | Prepared food at a market or on a street | Market, Marketplace, Bazaar or Street, **and** Dish, Cuisine, Fast food, Snack, Fried food, Junk food, Meal or Cooking              | 68         | 68       |
   | 3    | Classic street dishes and open cooking   | Satay, Yakitori, Kebab, Skewer, Bánh mì, Taco, Hot dog, Churro, Grilling, Barbecue or Deep frying                                   | 1,233      | 1,233    |
   | 4    | Street-style dishes                      | Dumpling, Pho, Noodle, Ramen, Fried rice, Wok, Asian food, Chinese food, Thai food, Vietnamese food, Mexican food or Indian cuisine | 1,622      | 1,622    |
   | 5    | Fast food                                | Fast food, Junk food, Take-out food, French fries or Hamburger                                                                      | 6,503      | 935      |

   Class identifiers are in [`ingest/theme.ts`](../../ingest/theme.ts); the script stops if a name there no longer matches the dataset's class list.

   Why these classes: tier 1 names street food and its sellers directly. Tier 2 catches stalls and markets, which Open Images labels as a place plus prepared food rather than as street food. Tier 3 lists dishes mostly sold on the street (skewers, kebabs, tacos, hot dogs, bánh mì, churros) and the open cooking seen at stalls (grilling, barbecue, deep frying). Tier 4 adds dishes and cuisines that are street staples in Asia and Mexico but are also eaten at home and in restaurants. Tier 5 is the weakest match and comes last: fries and burgers are sold on the street but just as often in restaurants.

   Tried and dropped, after looking at the photos they brought in: "Food court" in tier 1 (mostly shopping-mall halls and bars); "Food" in tier 2 (fruit and vegetable stalls and a plant nursery); Roasting, Frying and Fried food in tier 4 (Sunday roasts, turkeys, bread); Snack and Finger food in tier 5 (crisps, biscuits, canapés). Dish, Cuisine and Meal count only next to a market or street, since alone they mostly mean a plated meal.

   The food label came after review: without it, 296 selected photos had none, and 173 of the 569 `Grilling` photos were cars, buses and buildings (a verified "Grilling" there probably means a car grille). Requiring it in every tier leaves 0 selected photos without a food label.

4. **Exclusions.** A positive label from any of these classes removes the photo:

   | Why                                                                                       | Class: themed photos that carried it                                                                                                                                                                                                                                                                                      |
   | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | A face or head as the subject; the plan forbids recognisable faces in uploads (section 6) | Human face 849; Human hair 297; Smile 275; Human nose 158; Human head 157; Human mouth 130; Human eye 106; Human ear 77; Lip 26; Forehead 13; Eyebrow 11; Chin 9; Beard 8; Cheek 8; Neck 7; Hairstyle 6; Tooth 5; Tongue 5; Temple (Body Part) 4; Facial hair 2; Moustache 2; Jaw 1; Selfie 1; Portrait, Feathered hair 0 |
   | A person's body as the subject                                                            | Human body 220; Skin 4; Muscle 1; Shoulder (Body Part) 1; Torso 1; Human leg 0                                                                                                                                                                                                                                            |
   | Children, whose data needs extra care (plan section 6)                                    | Girl 353; Toddler 171; Boy 166; Baby 82; Child 55; Youth 15; Adolescent 13                                                                                                                                                                                                                                                |
   | Readable numbers that identify a person                                                   | Credit card 5; Vehicle registration plate 2                                                                                                                                                                                                                                                                               |
   | Adult or intimate content                                                                 | Swimwear 1; Kiss 1; Brassiere, Lingerie, Undergarment, Bikini 0                                                                                                                                                                                                                                                           |
   | Violence and injury                                                                       | Weapon 5; Rifle 1; Blood, Gun, Injury, Death, Firearm, Handgun 0                                                                                                                                                                                                                                                          |
   | Drugs and tobacco                                                                         | Cannabis 5; Cigarette, Drug, Smoking, Tobacco 0                                                                                                                                                                                                                                                                           |
   | Protest, whose participants are identifiable                                              | Protest 0                                                                                                                                                                                                                                                                                                                 |

   Of 11,056 photos that matched a tier, 1,454 carried at least one of these labels and were removed; one photo can carry several. The face, body, child and number classes beyond the first list were added after review, which found them on selected photos; the list was then completed from the class descriptions with every class of the same kinds that appears on a candidate.

5. **Caption.** The photo needs a non-empty Localized Narratives caption. When several annotators described it, the caption of the lowest `annotator_id` is kept.
6. **Licence and attribution.** `License` must be exactly `https://creativecommons.org/licenses/by/2.0/`, and `Author`, `AuthorProfileURL`, `OriginalLandingURL` and `OriginalURL` must be non-empty.
7. **Removed by hand.** Image identifiers listed in [`removed-image-ids.txt`](removed-image-ids.txt), one per line, are dropped, so they stay out even if a label rule would let them back. It holds 48 photos looked at by eye:
   - 33 the first review named as unfit (27 with a recognisable face as the subject, a child in a printed advert, 5 close-ups of readable number plates) and its 2 borderline ones;
   - 3 found in the second 100-photo sample (a man cooking at home and two waiters, faces as the subject);
   - 7 the re-review named as unfit (vendors' and a baker's faces, people eating, a child, a family at a table);
   - 3 with no food in them (a jewellery stall, a graffiti wall with a political slogan, an empty pan).

   Removal requests from rights holders go in the same file. 34 of the 48 still matched a tier.

8. **Order.** Tier first, then the SHA-256 of `{seed}:{imageId}` with the seed `contact-sheet`. The same options and source files give a byte-identical `candidates.jsonl`.
9. **Download.** Photos are fetched from the mirror in that order, four at a time with a one-second pause between batches, until 4,000 are written. Network and server errors are retried with backoff. A photo that does not download or does not decode is written to `failures.jsonl` and replaced by the next candidate. An HTTP 429 is not a failure: the script waits as the host asks and, if the host still refuses after five attempts, stops so the run can resume later.

Each photo is turned upright, resized to at most 1,600 pixels on the long side (never enlarged), converted to sRGB and re-encoded as JPEG at quality 85 without EXIF, XMP, IPTC or ICC metadata.

### What the labels cannot tell

- Labels are verified for only some classes on each photo. A photo without a "Human face" or "Child" label can still show a face or a child; the exclusions remove only what an annotator confirmed. Open Images has no class for nudity or other adult content, so none can be excluded by label.
- A label says something is in the photo, not that it is the subject. A "Street food" photo may be mostly crowd, and a "Noodle" photo may be a home kitchen.
- Captions describe people ("a man in a red cap") and may say more than the photo owner would; they are shown as the annotators wrote them.
- Faces in the remaining photos are not blurred. The plan forbids recognisable faces in uploads (plan section 6); for dataset photos this rule excludes only those labelled with a face, a portrait or a selfie. Several selected photos show people's faces without such a label: a woman drinking at a café, diners at a bar, a man at his grill.
- After the label rule about 1 selected photo in 60 to 1 in 30 is still unfit. Random samples looked at by eye found 1 in 60 of the whole set, 3 in 40 of the tier 5 replacements and 7 in 200 across both reviews and the author's sample; all of those are now removed by hand. Labels cannot find these.
- Labels can be wrong, and plan section 4 turns labels into eval queries, so these need care there:
  - `Pole dance` was verified on 57 earlier selected photos and none shows a dance. 54 lacked food and left with the food rule, 2 left through the exclusions, and the last, `646254bc40ddc4e4` (a graffiti wall), is on the removal list.
  - `Grilling` on photos without food meant a car grille (cars, buses).
  - `Dish` sometimes means a satellite dish: it was the only food label on 6 selected photos, and the 3 of them that show no food are on the removal list.
  - A camper van was labelled `Food truck`.

## Counts

Final run on 25 December 2026: 4,000 photos, 0 download failures, 544,768,642 bytes of photos.

| Split      | Photos |
| ---------- | ------ |
| validation | 627    |
| test       | 1,813  |
| train      | 1,560  |

Photos per theme class (a photo carries several labels): Food 3,293; Dish 2,386; Cuisine 2,309; Fast food 1,554; Meal 982; Noodle 829; Snack 755; Meat 687; Grilling 376; Produce 363; Fried food 291; Taco 233; Chinese food 210; Cooking 186; Deep frying 182; Barbecue 178; Hamburger 175; Dumpling 173; French fries 166; Bánh mì 161; Wok 154; Hot dog 153; Skewer 151; Junk food 150; Asian food 150; Fried rice 137; Kebab 136; Street food 126; Ramen 126; Pho 102; Thai food 96; Market 92; Satay 78; Ingredient 64; Yakitori 63; Staple food 57; Marketplace 56; Recipe 45; Churro 30; Indian cuisine 29; Bazaar 26; Hawker 18; Mexican food 18; Take-out food 14; Vietnamese food 11; Street 7; Vendor 4; Food truck 2.

**How much of it is street food.** In a sample of 100 photos (rows 7, 47, 87 … 3,967 of the set before the re-review's removals), looked at one by one:

- 6 show street food being sold: a street cart, market stalls, a hot-dog cart.
- 48 show a dish people buy as street food (skewers, tacos, hot dogs, fried chicken, dumplings, fried rice, noodle soups, burgers) without any street around it.
- 44 show ordinary home or restaurant meals: ramen, sushi, pasta, pizza, home cooking.
- 2 show no prepared food: a supermarket shelf and a pizza shop sign.

So about half is street food as a person would call it if a typical street dish counts, and 6 percent if only a street scene counts. An earlier sample of the set before review (every 40th row) gave 6, 40, 45 and 9. Open Images labels street context on few photos: across all three splits only 210 captioned CC BY 2.0 photos with a food label, no excluded label and not on the removal list carry a street-food, vendor or market label, and all 210 of them are in the set.

## The manifest

[`manifest.jsonl`](manifest.jsonl) has one JSON object per line, in selection order:

| Field                           | Meaning                                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `imageId`                       | Open Images identifier, 16 hexadecimal digits                                                            |
| `split`                         | Open Images split: `validation`, `test` or `train`                                                       |
| `tier`                          | Theme tier, 1 to 5, from the table above                                                                 |
| `originalUrl`                   | The photo's original address as Open Images lists it (on Flickr); the file itself came from the mirror   |
| `landingUrl`                    | The photo's page at its source                                                                           |
| `author`, `authorProfileUrl`    | Author name as plain text (HTML entities decoded once, markup removed) and profile page                  |
| `licenseName`, `licenseUrl`     | Always `CC BY 2.0` and its deed                                                                          |
| `title`                         | Title at the source as plain text, like the author; empty when none was given or when it was "undefined" |
| `caption`, `captionAnnotatorId` | Localized Narratives caption and its annotator                                                           |
| `labels`                        | Every human-verified positive label: class identifier and class name                                     |
| `rotation`                      | Counter-clockwise turn applied, from the `Rotation` column; 0 when none was given                        |
| `width`, `height`               | Size of the written file in pixels                                                                       |
| `file`                          | File name in the photos folder: `imageId` plus `.jpg`                                                    |
| `sha256`                        | SHA-256 of the written file                                                                              |

Author and title are plain text, but every page must still escape them on output and render them as text, never as HTML. `plainText` decodes `&quot;`, `&amp;`, `&lt;`, `&gt;`, `&apos;`, `&nbsp;`, `&eacute;` and numeric entities once, then removes tags and anything that could open one until nothing changes. Two limits remain: other named entities stay encoded (the sources use none), and text in angle brackets that looks like a tag is removed with them, so `Bob <bob> Smith` becomes `Bob  Smith` (no selected row has one).

The test `ingest/manifest.test.ts` fails in CI when any committed row lacks an attribution field, a caption, a label name or its size, or when its identifier or file name is malformed. `npm run ingest -- verify` also checks every file hash against the photos folder.

## Rerun

Needs Node 26, about 1.3 GB of disk, and a data folder outside the repository. On a shared two-core machine `sources` took 12 minutes, `select` from 20 seconds to 5 minutes depending on load, and a full `photos` run 37 minutes.

```sh
npm ci
npm run ingest -- sources --data <data folder>
npm run ingest -- select  --data <data folder>
npm run ingest -- photos  --data <data folder>
npm run ingest -- verify  --data <data folder>
cp <data folder>/manifest.jsonl docs/data/manifest.jsonl
```

`sources` and `photos` continue where they stopped when run again. `select` takes `--splits` and `--seed`; `photos` takes `--target`. The photos land in `<data folder>/photos/`, beside `manifest.jsonl` and `failures.jsonl`; they are never committed. Which photos fail can change between runs, since it depends on what the mirror still serves; with no failures the manifest is the first 4,000 candidates.

## Removing a photo on request

When a rights holder asks for a photo to be removed:

1. Add its `imageId` to `docs/data/removed-image-ids.txt`.
2. Run `select`, so the photo is no longer a candidate.
3. Run `photos`. It drops every manifest row that is no longer among the first 4,000 candidates and downloads the next candidate to keep 4,000.
4. Delete the photo's file, `<data folder>/photos/<imageId>.jpg`.
5. Run `verify` and copy the manifest to `docs/data/manifest.jsonl`.
6. Drop the photo from every index built from the manifest: its database rows, its stored image, its vectors in both namespaces, its keyword index entry and any golden dataset query that uses it. The entries that build those indexes (plan entries 5, 8 and 12) must keep this path working. For the database rows and the stored pictures, `npm run seed -- --data <data folder>` does it: it removes every photo no longer in the manifest ([data-model.md](../data-model.md#the-seed)).

## Not verified

- The licence of each photo. Open Images gives no warranty (quoted above), and the script did not visit Flickr pages to check that each licence is still CC BY 2.0.
- That each author still offers the photo. About 15 percent of the photos tried on Flickr were gone; the same share of this gallery probably is too, and its landing pages lead nowhere. A slow check against Flickr (it allowed about ten requests a minute) could list them for removal.
- The orientation of the 92,153 images without a `Rotation` value; about 1 percent of those with one need a turn, so a handful of the 4,000 may lie on their side.
- That every unfit photo is out. About 1 in 60 to 1 in 30 may remain after the label rule (from the samples above); labels cannot find them, and only the photos looked at by eye were removed by hand. See "What the labels cannot tell".
- That the mirror files match the authors' originals: they are rescaled copies, and the listed MD5s describe the originals.
- Known limits of `sources`: the MD5 check is skipped when the host sends no `x-goog-hash` header; the MD5s recorded above are not pinned in the code, so a source file that changed together with its published hash would be accepted; and the 2.7 GB train streams have no timeout, so a stalled connection waits.
- Photo downloads are capped at 20 MiB and 60 seconds each.
