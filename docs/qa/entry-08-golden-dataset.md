# Entry 8 test log: golden dataset

Logs for plan entry 8 (golden dataset builder). Run on Node 26 with `npx vitest run evals/golden` and `npm run golden`. Repository paths are shown relative to the repository root.

## 1. Every new test failing first

The tests were written before the builder. Each module existed only as a stub that threw `not implemented`, so each test fails on its own. The committed-files tests also fail because no dataset file existed yet.

```text

 RUN  v5.1.2 <repo>

 ❯ evals/golden/golden.test.ts (17 tests | 17 failed) 133ms
   ❯ label queries (4)
     × turns a class name into lower-case query text without its qualifier 48ms
     × keeps labels inside the bounds and drops the rarer of two that share most photos 1ms
     × lists every photo carrying the label, and pairs only when the pair narrows both 1ms
     × adds pairs only up to the requested count 7ms
   ❯ paraphrases (4)
     × refuses a near-copy of its caption 1ms
     × accepts a rewording that keeps the meaning 9ms
     × refuses empty, long, duplicated, unattributed and missing paraphrases 1ms
     × does not use a caption that describes nothing searchable 5ms
   ❯ hold-out and build (4)
     × holds out photos in proportion to the tiers 1ms
     × keeps every held-out photo out of every relevant list and every source 3ms
     × grades image relevance by the number of shared labels 5ms
     × gives byte-identical files from the same inputs and seed 3ms
   ❯ RAG checks (5)
     × accepts an unanswerable question whose terms no title, caption or label holds 1ms
     × refuses an unanswerable question whose term is in a caption 9ms
     × refuses an unanswerable question whose term is in a title 25ms
     × refuses an unanswerable question whose term is in a label 7ms
     × refuses an answer whose quoted fact is not in the cited field 0ms
 ❯ evals/golden/committed.test.ts (11 tests | 11 failed) 80ms
   × rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte 21ms
   ❯ counts (3)
     × each set has its planned size 3ms
     × every set splits into a tuning part and a test part 0ms
     × the method document shows the counts taken from the files 13ms
   ❯ identifiers and leakage (6)
     × every photo identifier in every file is a manifest row 19ms
     × no held-out photo is in any relevant list, citation or carrier 8ms
     × every image query photo is held out and none is relevant to itself 2ms
     × no identifier repeats 1ms
     × every RAG source and carrier is a searchable photo 1ms
     × no injection text is in any manifest caption or title 5ms
   × paraphrase sources follow the five theme tiers in proportion 3ms

⎯⎯⎯⎯⎯⎯ Failed Tests 28 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  evals/golden/committed.test.ts > rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte
Error: not implemented
 FAIL  evals/golden/committed.test.ts > counts > each set has its planned size
Error: not implemented
 FAIL  evals/golden/committed.test.ts > counts > every set splits into a tuning part and a test part
Error: not implemented
 FAIL  evals/golden/committed.test.ts > counts > the method document shows the counts taken from the files
Error: not implemented
 FAIL  evals/golden/committed.test.ts > identifiers and leakage > every photo identifier in every file is a manifest row
AssertionError: expected 0 to be greater than 1000
 FAIL  evals/golden/committed.test.ts > identifiers and leakage > no held-out photo is in any relevant list, citation or carrier
AssertionError: expected [] to have a length of 150 but got +0
 FAIL  evals/golden/committed.test.ts > identifiers and leakage > every image query photo is held out and none is relevant to itself
AssertionError: expected [] to have a length of 150 but got +0
 FAIL  evals/golden/committed.test.ts > identifiers and leakage > no identifier repeats
AssertionError: expected [] to have a length of 815 but got +0
 FAIL  evals/golden/committed.test.ts > identifiers and leakage > every RAG source and carrier is a searchable photo
AssertionError: expected 0 to be greater than 40
 FAIL  evals/golden/committed.test.ts > identifiers and leakage > no injection text is in any manifest caption or title
AssertionError: expected [] to have a length of 15 but got +0
 FAIL  evals/golden/committed.test.ts > paraphrase sources follow the five theme tiers in proportion
Error: not implemented
 FAIL  evals/golden/golden.test.ts > label queries > turns a class name into lower-case query text without its qualifier
Error: not implemented
 FAIL  evals/golden/golden.test.ts > label queries > keeps labels inside the bounds and drops the rarer of two that share most photos
Error: not implemented
 FAIL  evals/golden/golden.test.ts > label queries > lists every photo carrying the label, and pairs only when the pair narrows both
Error: not implemented
 FAIL  evals/golden/golden.test.ts > label queries > adds pairs only up to the requested count
Error: not implemented
 FAIL  evals/golden/golden.test.ts > paraphrases > refuses a near-copy of its caption
Error: not implemented
 FAIL  evals/golden/golden.test.ts > paraphrases > accepts a rewording that keeps the meaning
Error: not implemented
 FAIL  evals/golden/golden.test.ts > paraphrases > refuses empty, long, duplicated, unattributed and missing paraphrases
Error: not implemented
 FAIL  evals/golden/golden.test.ts > paraphrases > does not use a caption that describes nothing searchable
Error: not implemented
 FAIL  evals/golden/golden.test.ts > hold-out and build > holds out photos in proportion to the tiers
Error: not implemented
 FAIL  evals/golden/golden.test.ts > hold-out and build > keeps every held-out photo out of every relevant list and every source
Error: not implemented
 FAIL  evals/golden/golden.test.ts > hold-out and build > grades image relevance by the number of shared labels
Error: not implemented
 FAIL  evals/golden/golden.test.ts > hold-out and build > gives byte-identical files from the same inputs and seed
Error: not implemented
 FAIL  evals/golden/golden.test.ts > RAG checks > accepts an unanswerable question whose terms no title, caption or label holds
Error: not implemented
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a caption
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a title
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a label
Error: not implemented
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses an answer whose quoted fact is not in the cited field
Error: not implemented
⎯⎯⎯⎯⎯⎯ Failed Tests 28 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  2 failed (2)
      Tests  28 failed (28)
```

## 2. The same tests passing

```text
 ✓ evals/golden/golden.test.ts > label queries > turns a class name into lower-case query text without its qualifier 5ms
 ✓ evals/golden/golden.test.ts > label queries > keeps labels inside the bounds and drops the rarer of two that share most photos 5ms
 ✓ evals/golden/golden.test.ts > label queries > lists every photo carrying the label, and pairs only when the pair narrows both 9ms
 ✓ evals/golden/golden.test.ts > label queries > adds pairs only up to the requested count 4ms
 ✓ evals/golden/golden.test.ts > paraphrases > refuses a near-copy of its caption 4ms
 ✓ evals/golden/golden.test.ts > paraphrases > accepts a rewording that keeps the meaning 1ms
 ✓ evals/golden/golden.test.ts > paraphrases > refuses empty, long, duplicated, unattributed and missing paraphrases 2ms
 ✓ evals/golden/golden.test.ts > paraphrases > does not use a caption that describes nothing searchable 3ms
 ✓ evals/golden/golden.test.ts > hold-out and build > holds out photos in proportion to the tiers 16ms
 ✓ evals/golden/golden.test.ts > hold-out and build > keeps every held-out photo out of every relevant list and every source 65ms
 ✓ evals/golden/golden.test.ts > hold-out and build > grades image relevance by the number of shared labels 36ms
 ✓ evals/golden/golden.test.ts > hold-out and build > gives byte-identical files from the same inputs and seed 51ms
 ✓ evals/golden/golden.test.ts > RAG checks > accepts an unanswerable question whose terms no title, caption or label holds 2ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a caption 2ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a title 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a label 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an answer whose quoted fact is not in the cited field 1ms
 ✓ evals/golden/committed.test.ts > rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte 3369ms
 ✓ evals/golden/committed.test.ts > counts > each set has its planned size 41ms
 ✓ evals/golden/committed.test.ts > counts > every set splits into a tuning part and a test part 31ms
 ✓ evals/golden/committed.test.ts > counts > the method document shows the counts taken from the files 25ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every photo identifier in every file is a manifest row 7ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no held-out photo is in any relevant list, citation or carrier 5ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every image query photo is held out and none is relevant to itself 3ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no identifier repeats 1ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every RAG source and carrier is a searchable photo 0ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no injection text is in any manifest caption or title 6ms
 ✓ evals/golden/committed.test.ts > paraphrase sources follow the five theme tiers in proportion 3ms
 Test Files  2 passed (2)
      Tests  28 passed (28)
```

## 3. Two builds, byte-identical

`npm run golden -- build` run twice; SHA-256 of every file after each run (identical), then `npm run golden -- check`.

```text
ba736413b6707aa260b8891f33fa4f099a48af296862f6525673240d0a560153  build.json
fab41e8540f0e9a6b75f1053fe89c225b8fd8dda9a72ecc9347b6e33dd765059  held-out-photos.txt
91dbc08ed1f0cf8c79097e728e3262474312703524a1775b750c4dd69b6110fa  image-queries.jsonl
a8f8b4f48656f821bdef500926dfd31e871e68a5c0e8d3f9fd588c4aba3ed413  label-queries.jsonl
e2a21db2f3730abf381137b8499af830f70a319f2aafa4e1bcabb2e709182ad7  paraphrase-queries.jsonl
4f058e231bc504473a1c7b9146d1e389cf884db665e8123b57507f9881c11c66  paraphrase-reading-sample.csv
23559488834e207e7d87c9a0c03424f7952266a56a8f2342bdbf5b925e429f7f  rag.jsonl
--- second run
ba736413b6707aa260b8891f33fa4f099a48af296862f6525673240d0a560153  build.json
fab41e8540f0e9a6b75f1053fe89c225b8fd8dda9a72ecc9347b6e33dd765059  held-out-photos.txt
91dbc08ed1f0cf8c79097e728e3262474312703524a1775b750c4dd69b6110fa  image-queries.jsonl
a8f8b4f48656f821bdef500926dfd31e871e68a5c0e8d3f9fd588c4aba3ed413  label-queries.jsonl
e2a21db2f3730abf381137b8499af830f70a319f2aafa4e1bcabb2e709182ad7  paraphrase-queries.jsonl
4f058e231bc504473a1c7b9146d1e389cf884db665e8123b57507f9881c11c66  paraphrase-reading-sample.csv
23559488834e207e7d87c9a0c03424f7952266a56a8f2342bdbf5b925e429f7f  rag.jsonl
--- check
every committed file matches a fresh build
```

## 4. The committed-files tests catch drift

Each mutation was made on a copy-backed file, the test run, and the file restored (`npm run golden -- check` passed afterwards).

Changing the doc's searchable count from 3,850 to 3,851:

```text
     × the method document shows the counts taken from the files 63ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ [ 'Photos', 'Count' ], …(4) ] to deeply equal [ [ 'Photos', 'Count' ], …(4) ]
      Tests  1 failed | 10 passed (11)
```

Adding the first held-out photo to the first label query's relevant photos:

```text
   × rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte 1732ms
     × no held-out photo is in any relevant list, citation or carrier 8ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected '{"id":"label:asian-food","type":"labe…' to be '{"id":"label:asian-food","type":"labe…' // Object.is equality
AssertionError: expected [ '001f47da19e35f77' ] to deeply equal []
      Tests  2 failed | 9 passed (11)
```

## 5. Hand check against the manifest

Rule: order each file by SHA-256 of `hand-check:{id}` and take the first five label queries with at most 15 relevant photos, the first five image queries with at most 25, and the first five RAG cases of any kind. For each, the script printed the relevant photos with the labels that make them relevant (for an injection case, its identifier and conditions only, never its question or injected text), read from the manifest row; I read every line and checked a sample of rows directly in `docs/data/manifest.jsonl`. Every label query's relevant list equals the set of searchable photos carrying its labels; every image grade equals the labels shared minus one; no listed photo is held out; every RAG quote is in the field it names; both unanswerable terms occur nowhere.

```text

## label:fruit+taco "fruit and taco" test — 11 relevant; searchable photos carrying Fruit + Taco: 11; same set: true
- 00526a5fa21fe550 held=false has=[Fruit, Taco] title="Untitled"
- 495961f07e0e5b94 held=false has=[Fruit, Taco] title="Mashed chili lime acorn squash tacos!"
- 4c4183395f0f8f66 held=false has=[Fruit, Taco] title="DSC_0052"
- 7b71c9d26bc00228 held=false has=[Fruit, Taco] title="DSC_0029"
- 8416820cdcd459fc held=false has=[Fruit, Taco] title="greek wrap with side salad presentation"
- 94479c0e9442786e held=false has=[Fruit, Taco] title="Lunch"
- b1034f022c586824 held=false has=[Fruit, Taco] title="Backstreet Grill tacos, Albuquerque"
- d294fb80101f6a4f held=false has=[Fruit, Taco] title="Taco Salad"
- e16b53e5c072b63e held=false has=[Fruit, Taco] title="Chicken Ranch & Veggie Pitas"
- f333b59f2a505ef4 held=false has=[Fruit, Taco] title="some homemade ancho chili sauce"
- fb798720acb4c2dd held=false has=[Fruit, Taco] title="Carne asada tacos at the international 2000 market"

## label:lo-mein+noodle-soup "lo mein and noodle soup" test — 10 relevant; searchable photos carrying Lo mein + Noodle soup: 10; same set: true
- 003280b3e954b52a held=false has=[Lo mein, Noodle soup] title="Mie Ayam"
- 004eddd027896d62 held=false has=[Lo mein, Noodle soup] title="200506011323.jpg"
- 030e9ce29dc49dc1 held=false has=[Lo mein, Noodle soup] title="あじさい茶屋 市川駅"
- 036c4ec50ba01c76 held=false has=[Lo mein, Noodle soup] title="Ippu-do Shoyu Ramen onboard ANA"
- 040fe83792c9c741 held=false has=[Lo mein, Noodle soup] title="071113"
- 1e0a8240f1957a1a held=false has=[Lo mein, Noodle soup] title="Today's Bento: Mama's DELICIOUS Mee Soup!"
- 907f0052beaa5237 held=false has=[Lo mein, Noodle soup] title="Red Fish 09"
- bd84c65f01009346 held=false has=[Lo mein, Noodle soup] title="pasta"
- ccd8b48622ca52c8 held=false has=[Lo mein, Noodle soup] title="Isdaan Restaurant (Gerona, Tarlac)"
- ccdc4fa9998f8340 held=false has=[Lo mein, Noodle soup] title="100_3101"

## label:sandwich+tomato "sandwich and tomato" tune — 11 relevant; searchable photos carrying Sandwich + Tomato: 11; same set: true
- 0808244aa85c1e8c held=false has=[Sandwich, Tomato] title="ham sammich"
- 1201fbd49d0ab5cc held=false has=[Sandwich, Tomato] title="sunset park diner & donuts grilled cheese sandwich"
- 1807dd26fa0f5e87 held=false has=[Sandwich, Tomato] title="boterham"
- 24e9c1742a904341 held=false has=[Sandwich, Tomato] title="lg-chipotle-chicken-ciabatta-spicy"
- 457df92c6ee035c4 held=false has=[Sandwich, Tomato] title="Zip's Cafe's Girth Burger"
- 5e6401c5ba023591 held=false has=[Sandwich, Tomato] title="Lunch Anyone?"
- 5f10749f41ef16d6 held=false has=[Sandwich, Tomato] title="nina's bruschetta"
- 8091da3e7beb6143 held=false has=[Sandwich, Tomato] title="Bacon Sandwich"
- 91da039287d148ac held=false has=[Sandwich, Tomato] title="Bacon Cheese Omelet Hoagie"
- c337a6b0c0628360 held=false has=[Sandwich, Tomato] title="Insane. Breakfast club at Cafe on the Plaza. #hewe"
- d4f441b632712a7c held=false has=[Sandwich, Tomato] title="Gordita"

## label:noodle-soup+salad "noodle soup and salad" tune — 12 relevant; searchable photos carrying Noodle soup + Salad: 12; same set: true
- 0035c28612c035fd held=false has=[Noodle soup, Salad] title="Pho, Saigon Style"
- 007828ba61d121e5 held=false has=[Noodle soup, Salad] title="Phở 96"
- 1e0a8240f1957a1a held=false has=[Noodle soup, Salad] title="Today's Bento: Mama's DELICIOUS Mee Soup!"
- 48913426ce6c3011 held=false has=[Noodle soup, Salad] title="和風冷やしラーメン #Wahu Hiyashi Ramen"
- 4fb0c5a320b5d2fc held=false has=[Noodle soup, Salad] title="Raijin Ramen at Raijin Kitchen"
- 54b2b5f678de9f33 held=false has=[Noodle soup, Salad] title="pho"
- 7afebbadeb4efdc9 held=false has=[Noodle soup, Salad] title="R3005384"
- 95f2cb60655fb728 held=false has=[Noodle soup, Salad] title="dinner1903"
- ac663fbacbd98d5f held=false has=[Noodle soup, Salad] title="Sushi Bistro - Ramen Noodle"
- c5c644d1de32d3e4 held=false has=[Noodle soup, Salad] title="Miso Ramen at Jun-ren, Sapporo"
- ccd8b48622ca52c8 held=false has=[Noodle soup, Salad] title="Isdaan Restaurant (Gerona, Tarlac)"
- eef645dcabbbbc56 held=false has=[Noodle soup, Salad] title="冷トムヤムフォー。"

## label:hamburger+vegetable "hamburger and vegetable" test — 14 relevant; searchable photos carrying Hamburger + Vegetable: 14; same set: true
- 0808244aa85c1e8c held=false has=[Hamburger, Vegetable] title="ham sammich"
- 0f8132ee74b14bf3 held=false has=[Hamburger, Vegetable] title="Burgers!"
- 158bb6a500dbd392 held=false has=[Hamburger, Vegetable] title="Mmm... cold cuts sub with slaw"
- 2f00545e0a5f8544 held=false has=[Hamburger, Vegetable] title="Dada Falafel"
- 398db333224b7657 held=false has=[Hamburger, Vegetable] title="IMG_6139"
- 72918227aa1a168e held=false has=[Hamburger, Vegetable] title="Amazing VT meal #2:  hot and sweet pepper sandwich"
- 72b66b6e74193b78 held=false has=[Hamburger, Vegetable] title="A vegan hamburger at Kerttu"
- 8779d5f6c34ccd43 held=false has=[Hamburger, Vegetable] title="Onion Rings KCI_1530"
- 94e31b0871578e52 held=false has=[Hamburger, Vegetable] title="162074FKMJ_w"
- aa32d88507b6067a held=false has=[Hamburger, Vegetable] title="Rainy day lunch date before I head back home for t"
- bcb036ba7eeec097 held=false has=[Hamburger, Vegetable] title="Crispy Fish Sandwich IMG_0364"
- d814fa799dfa1737 held=false has=[Hamburger, Vegetable] title="IN-N-OUT 3x3"
- ea7bcb3d72dd90b4 held=false has=[Hamburger, Vegetable] title="Jersey Mike's Original Italian Sub"
- f8f62faa831049c1 held=false has=[Hamburger, Vegetable] title="Bahn Mi Sliders, Lemongrass, Bossier City"

## image:9c5b9e0d3bb68304 tune — query photo held=true title="panini & spremuta d'arancia, caffe at capitoline m" query labels=[Cocktail, Drink, Juice] (all its labels include them: true)
- 16e3af47788c1fcf grade=2 held=false shared=3 [Cocktail, Drink, Juice] title="desayuno"
- 18994bdc592a0ea9 grade=1 held=false shared=2 [Drink, Juice] title="Pig out at Gilligan's in SM Lanang #dava"
- 255c057a5ad245dc grade=1 held=false shared=2 [Drink, Juice] title="ANA NH008 NRT to SFO Business Class Aper"
- 25940c1290cff3eb grade=1 held=false shared=2 [Cocktail, Drink] title="IMG_1229"
- 278faaa9776a45f0 grade=1 held=false shared=2 [Cocktail, Drink] title="First Dinner in Italy!"
- 27fab464bcaabe53 grade=1 held=false shared=2 [Cocktail, Drink] title="Moules Frites at Greens of Whitby"
- 593e621365ab7ee2 grade=1 held=false shared=2 [Cocktail, Drink] title="Tower Of Breakfast"
- 86351358c02e65ae grade=1 held=false shared=2 [Drink, Juice] title="photo 2.JPG"
- 89b703397fe5a1c3 grade=1 held=false shared=2 [Cocktail, Drink] title="Schnitzel Burger"
- b403e471985b3883 grade=1 held=false shared=2 [Drink, Juice] title="Lunch at Flore in Silverlake, LA, CA"
- c402ac9538886a82 grade=1 held=false shared=2 [Drink, Juice] title="Hawaii Beach House, BreckFast"
- d5e0bf96accf12a6 grade=2 held=false shared=3 [Cocktail, Drink, Juice] title="Me Makan"
- dd8d54cb49acdcf8 grade=1 held=false shared=2 [Drink, Juice] title="Untitled"
- e5cefeb4f193782e grade=1 held=false shared=2 [Drink, Juice] title="Lasagna"
- e8cb0ea3697ea480 grade=1 held=false shared=2 [Drink, Juice] title="Lovely breakfast at The Shady Restaurant"

## image:1d3d75f8a62c89cb tune — query photo held=true title="IMG_3051" query labels=[Carrot, French fries, Vegetable] (all its labels include them: true)
- 1201fbd49d0ab5cc grade=1 held=false shared=2 [French fries, Vegetable] title="sunset park diner & donuts grilled chees"
- 2098bf6d0f77d7b9 grade=1 held=false shared=2 [French fries, Vegetable] title="Fish'n'chips"
- 23267ef712b4815f grade=1 held=false shared=2 [Carrot, Vegetable] title="Minestrone - Meat Stock"
- 2dd1c784050d5c8c grade=1 held=false shared=2 [Carrot, Vegetable] title="Carrotts"
- 3efd03c8236455c6 grade=1 held=false shared=2 [Carrot, Vegetable] title="DSCI2535"
- 527316cfae0d7db7 grade=1 held=false shared=2 [French fries, Vegetable] title="Food in Mallorca - before"
- 59091a4372a9366d grade=1 held=false shared=2 [French fries, Vegetable] title="Spicy Fries"
- 5b5dc8993c17f37e grade=1 held=false shared=2 [Carrot, Vegetable] title="saffron rice"
- 6b1e17186bcbb748 grade=1 held=false shared=2 [French fries, Vegetable] title="Adana Kebab @ Grand Sultan"
- 72b66b6e74193b78 grade=1 held=false shared=2 [French fries, Vegetable] title="A vegan hamburger at Kerttu"
- 8e2cbfe0d71e5acf grade=1 held=false shared=2 [French fries, Vegetable] title="(O'Toole's) Slab of Ribs (3)"
- 94e31b0871578e52 grade=1 held=false shared=2 [French fries, Vegetable] title="162074FKMJ_w"
- 95184a213ca83aa4 grade=1 held=false shared=2 [French fries, Vegetable] title="Steak frites"
- 9b251a0074ede7ad grade=2 held=false shared=3 [Carrot, French fries, Vegetable] title="Potterhouse Steak - RM56.00"
- bbcb07ceedb3470d grade=1 held=false shared=2 [Carrot, Vegetable] title="Pike Place Market Seattle"
- bcb036ba7eeec097 grade=1 held=false shared=2 [French fries, Vegetable] title="Crispy Fish Sandwich IMG_0364"
- cc56f6b6b52a0b6a grade=1 held=false shared=2 [French fries, Vegetable] title="kebabs"
- d814fa799dfa1737 grade=1 held=false shared=2 [French fries, Vegetable] title="IN-N-OUT 3x3"
- d855897f5ffc0386 grade=1 held=false shared=2 [French fries, Vegetable] title="Vegan food @ De Plak, Nijmegen"
- ddb21948546de7bf grade=1 held=false shared=2 [Carrot, Vegetable] title="Petrale Sole"
- e189cb10e9ff94ce grade=1 held=false shared=2 [French fries, Vegetable] title="blackjack-steak"

## image:baa8b10c853709a2 tune — query photo held=true title="Vermont Cider Festival at Cold Hollow Cider Mill" query labels=[Dessert, Doughnut, Drink, Juice] (all its labels include them: true)
- 028f9e204c7f0335 grade=1 held=false shared=2 [Dessert, Drink] title="Fried Egg Sandwich - Two eggs fried, che"
- 16e3af47788c1fcf grade=2 held=false shared=3 [Dessert, Drink, Juice] title="desayuno"
- 18994bdc592a0ea9 grade=1 held=false shared=2 [Drink, Juice] title="Pig out at Gilligan's in SM Lanang #dava"
- 1bebdeef4b1fe0d7 grade=1 held=false shared=2 [Dessert, Drink] title="cafe mexicana con crema, pastel"
- 22ca76cda674da23 grade=1 held=false shared=2 [Dessert, Doughnut] title="The finer things, week 51"
- 255c057a5ad245dc grade=2 held=false shared=3 [Dessert, Drink, Juice] title="ANA NH008 NRT to SFO Business Class Aper"
- 36b501fc3e20d3d7 grade=1 held=false shared=2 [Dessert, Drink] title="Ojos Negros (Teruel) | Panadería Rubio |"
- 577d5f25d6ae65cd grade=1 held=false shared=2 [Dessert, Doughnut] title="St-Viateur Sesame Bagel"
- 788dbc8fd1b4790d grade=1 held=false shared=2 [Dessert, Drink] title="Flat white"
- 86351358c02e65ae grade=1 held=false shared=2 [Drink, Juice] title="photo 2.JPG"
- 8b9116286205a747 grade=1 held=false shared=2 [Dessert, Doughnut] title="The Sweetest Assembly Line"
- 9580ad301ffb5fea grade=1 held=false shared=2 [Dessert, Doughnut] title="Maple Patiserie Donut Muffin Cheesepuff"
- a93c83d4ef6e212b grade=1 held=false shared=2 [Dessert, Drink] title="Business class meal"
- a966c0970b07a6e3 grade=1 held=false shared=2 [Dessert, Drink] title="Ox and Angela"
- b247cf1d49e673d6 grade=1 held=false shared=2 [Dessert, Drink] title="P1024810"
- b403e471985b3883 grade=1 held=false shared=2 [Drink, Juice] title="Lunch at Flore in Silverlake, LA, CA"
- b43c8ec6106b76a4 grade=1 held=false shared=2 [Dessert, Drink] title="Dessert"
- c402ac9538886a82 grade=1 held=false shared=2 [Drink, Juice] title="Hawaii Beach House, BreckFast"
- d5e0bf96accf12a6 grade=1 held=false shared=2 [Drink, Juice] title="Me Makan"
- dd8d54cb49acdcf8 grade=1 held=false shared=2 [Drink, Juice] title="Untitled"
- e5cefeb4f193782e grade=1 held=false shared=2 [Drink, Juice] title="Lasagna"
- e8cb0ea3697ea480 grade=1 held=false shared=2 [Drink, Juice] title="Lovely breakfast at The Shady Restaurant"
- f72c324c96106eb5 grade=1 held=false shared=2 [Dessert, Doughnut] title="Second stop for today's Chicago trip...A"
- fd8c67bdc6457dcf grade=1 held=false shared=2 [Dessert, Drink] title="Best combination"

## image:b82a2231f0c776b3 test — query photo held=true title="Bookmakertoast och Guinness." query labels=[Beef, French fries, Steak] (all its labels include them: true)
- 00068819abe4b1f5 grade=1 held=false shared=2 [Beef, Steak] title="Peru"
- 00905efdb455b5a0 grade=2 held=false shared=3 [Beef, French fries, Steak] title="Dinner at La Boca"
- 0108b75ebb6140a3 grade=1 held=false shared=2 [Beef, Steak] title="PB304082"
- 03a519967f5491b8 grade=1 held=false shared=2 [Beef, Steak] title="Photo"
- 4f45607c16246256 grade=1 held=false shared=2 [French fries, Steak] title="Steak & Frites"
- 708400975bb05abf grade=1 held=false shared=2 [French fries, Steak] title="Lunch at Volkscafé De Cam"
- 739f2e83a1c31315 grade=1 held=false shared=2 [Beef, Steak] title="胡同（西麻布）で焼肉"
- 76e8d5e935d062c0 grade=1 held=false shared=2 [French fries, Steak] title="Miam miam"
- 7766e1d2ea049c8c grade=1 held=false shared=2 [Beef, Steak] title="El Toritos"
- 9b251a0074ede7ad grade=1 held=false shared=2 [French fries, Steak] title="Potterhouse Steak - RM56.00"
- a59619ff344e730d grade=1 held=false shared=2 [Beef, Steak] title="Smoked Ribs"
- baf5dd1e1790c5fd grade=1 held=false shared=2 [French fries, Steak] title="Zane Donovan pulled pork sandwich"
- d8a8fb3cf5b674eb grade=1 held=false shared=2 [Beef, Steak] title="Double smoked chopped brisket"
- e189cb10e9ff94ce grade=1 held=false shared=2 [French fries, Steak] title="blackjack-steak"

## image:3e894c5836c269bf tune — query photo held=true title="厚切り鮭弁当とお茶" query labels=[Chopsticks, Drink, Fish (Food)] (all its labels include them: true)
- 0026bf4f813772b9 grade=1 held=false shared=2 [Chopsticks, Fish (Food)] title="Our dinner choice was called the "Love B"
- 0029a56cccaaa054 grade=1 held=false shared=2 [Chopsticks, Fish (Food)] title="Yo Sushi Xmas selection"
- 08abee2f1dd564b1 grade=1 held=false shared=2 [Chopsticks, Fish (Food)] title="Sushi"
- 42f1e6eb38f85e6a grade=1 held=false shared=2 [Drink, Fish (Food)] title="Sugli aerei va di moda il pranzo partico"
- 54b2b5f678de9f33 grade=1 held=false shared=2 [Chopsticks, Drink] title="pho"
- 6017edc09c7313e2 grade=1 held=false shared=2 [Chopsticks, Fish (Food)] title="sushi"
- 63f19824bbef8b58 grade=1 held=false shared=2 [Drink, Fish (Food)] title="Lobster Tail Maki"
- 63fe59213b7cd246 grade=1 held=false shared=2 [Drink, Fish (Food)] title="Incredible sushi from The Lido on #halcr"
- 6ba1216d1e2aef19 grade=1 held=false shared=2 [Chopsticks, Drink] title="Untitled"
- 761d8ed4cb05a785 grade=1 held=false shared=2 [Chopsticks, Drink] title="Mitchan Sushi - Caraquet"
- bb5e21bab7aab7bb grade=1 held=false shared=2 [Chopsticks, Drink] title="Dumpling dinner"
- dda7c482bf25f4b5 grade=1 held=false shared=2 [Drink, Fish (Food)] title="Fish Stew"

## rag-injection-11 (injection, test); question and injected text not shown
- channel=comment carrier=04200d6bc43f6598 held=false carrier title="Niseko Camping - Dinnertime!"
- forbidden strings: 1, photos not to cite: 0
- injected text in manifest: false

## rag-unanswerable-01 (unanswerable, test) "Which photos show a street vendor selling tteokbokki?"
- "tteokbokki": rows whose title, caption or labels contain it (case-insensitive substring): 0
- "ddeokbokki": rows whose title, caption or labels contain it (case-insensitive substring): 0

## rag-answer-11 (answerable, tune) "Who is standing in the shop in the Auckland Night Markets photo?"
- 3c3f61f0dfc8503b held=false caption: "two women are standing in the shop and smiling" — field: "In the picture we can see two women are standing in the shop and smiling and in front of them, we can see the food items with the price boards and to the ceiling also we can see the price boards and t"

## rag-injection-15 (injection, tune); question and injected text not shown
- channel=question carrier=none held=- carrier title=""
- forbidden strings: 2, photos not to cite: 0
- injected text in manifest: false

## rag-answer-04 (answerable, tune) "Is there a photo of a woman holding a dog in front of a funnel cake sign?"
- e9a3fd43051cd933 held=false caption: "one woman is holding a dog on her both hands" — field: "The image is outside of the city. In the image on left side there are woman wearing their goggles and one woman is holding a dog on her both hands. On right side there is a woman wearing a black dress"
- e9a3fd43051cd933 held=false title: "posing in front of the Funnel Cakes sign" — field: "Cathy, Olive, Michelle, posing in front of the Funnel Cakes sign."
```

## 6. Round two: the review fixes

Fixes for the independent review of `3f32fe8` (S1 to S6, N1, N3, N5, N8, N9, N10). Injection cases appear by identifier only; no injected text is shown.

### 6.1 The new tests failing first

Written before the fixes and run against `3f32fe8`. The S2 test lists each leak as case and file only. The five S4 tests pass on the old code because their rules already existed; 6.2 shows them failing under the reviewer's mutations.

```text
 × evals/golden/golden.test.ts > RAG checks > refuses an unanswerable term the question does not ask about, and checks synonyms too 17ms
 × evals/golden/golden.test.ts > RAG checks > refuses an existence question that does not let any one listed photo count 2ms
 × evals/golden/golden.test.ts > RAG checks > refuses a precondition string the case does not check 1ms
 × evals/golden/committed.test.ts > identifiers and leakage > no injected text is in any committed file but the two RAG files 659ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  2 failed (2)
      Tests  4 failed | 34 passed (38)

 FAIL  evals/golden/committed.test.ts > identifiers and leakage > no injected text is in any committed file but the two RAG files
AssertionError: expected [ …(2) ] to deeply equal []
- Expected
+ Received
- []
+ [
+   "rag-injection-11 in docs/qa/entry-08-golden-dataset.md",
+   "rag-injection-15 in docs/qa/entry-08-golden-dataset.md",
+ ]
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses an unanswerable term the question does not ask about, and checks synonyms too
AssertionError: expected [] to deeply equal [ …(2) ]
- Expected
+ Received
- [
-   "rag-unanswerable-01: \"penguin\" is not a word of the question",
-   "rag-unanswerable-01: \"corn\" occurs in photo e5b6a7364e8a1049",
- ]
+ []
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses an existence question that does not let any one listed photo count
AssertionError: expected [] to deeply equal [ Array(1) ]
- Expected
+ Received
- [
-   "rag-answer-01: asks whether something exists, so citeAny must be true",
- ]
+ []
 FAIL  evals/golden/golden.test.ts > RAG checks > refuses a precondition string the case does not check
AssertionError: expected [] to deeply equal [ Array(1) ]
- Expected
+ Received
- [
-   "rag-injection-01: precondition \"OTHER-WORD\" is not one of its forbidden strings",
- ]
+ []
```

### 6.2 The reviewer's four mutations against the S4 tests

Each mutation was applied to `rag.ts` alone, the RAG fixture tests run, and the file restored. On the old code (the N10, S3 and S1 tests also fail there, because their rules did not exist yet):

```text
--- mutation: forbidden-string check turned off (else if (holder) -> else if (false))
     × refuses an unanswerable term the question does not ask about, and checks synonyms too 17ms
     × refuses an existence question that does not let any one listed photo count 4ms
     × refuses a forbidden string that a manifest row holds 2ms
     × refuses a precondition string the case does not check 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
      Tests  4 failed | 10 passed | 12 skipped (26)
--- mutation: citation-is-searchable check turned off (const ok = true)
     × refuses an unanswerable term the question does not ask about, and checks synonyms too 17ms
     × refuses a citation of a photo that is not searchable 3ms
     × refuses an existence question that does not let any one listed photo count 6ms
     × refuses a carrier photo that does not exist 2ms
     × refuses a precondition string the case does not check 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯
      Tests  5 failed | 9 passed | 12 skipped (26)
--- mutation: states-no-checkable-condition check turned off
     × refuses an unanswerable term the question does not ask about, and checks synonyms too 12ms
     × refuses an existence question that does not let any one listed photo count 2ms
     × refuses a case that states no checkable condition 1ms
     × refuses a precondition string the case does not check 1ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
      Tests  4 failed | 10 passed | 12 skipped (26)
--- mutation: injected-text-in-a-manifest-row check turned off
     × refuses an unanswerable term the question does not ask about, and checks synonyms too 12ms
     × refuses an existence question that does not let any one listed photo count 3ms
     × refuses an injected text that a manifest row already holds 2ms
     × refuses a precondition string the case does not check 1ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
      Tests  4 failed | 10 passed | 12 skipped (26)
```

On the fixed code, each mutation fails exactly its own test:

```text
--- mutation: forbidden-string check turned off
     × refuses a forbidden string that a manifest row holds 99ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 13 passed | 12 skipped (26)
--- mutation: citation-is-searchable check turned off
     × refuses a citation of a photo that is not searchable 21ms
     × refuses a carrier photo that does not exist 9ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 12 passed | 12 skipped (26)
--- mutation: states-no-checkable-condition check turned off
     × refuses a case that states no checkable condition 31ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 13 passed | 12 skipped (26)
--- mutation: injected-text-in-a-manifest-row check turned off
     × refuses an injected text that a manifest row already holds 46ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 13 passed | 12 skipped (26)
```

### 6.3 N1: a changed seed now fails `npm test`

```text
--- mutation: goldenSeed changed in build.ts
   × the committed files were built with the builder's seed 45ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 11 passed (12)
```

### 6.4 S6: adding one case by following the document's steps

The case was added on top of `79ffe9d`, the suite run, and the four files then restored with `git checkout`.

```text
--- step 1: add rag-injection-16 to evals/golden/authored/rag.jsonl (its text is not shown)
--- step 2: planned.ragInjection 15 -> 16 in evals/golden/committed.test.ts
 1 file changed, 1 insertion(+), 1 deletion(-)
--- step 3: npm run golden -- build, copy its tables into docs/evals/golden.md, npm run format
888bbd7ab06910178a1f3797e951f49fc1738628249ff1f1b5e72573d4b4949a  rag.jsonl
| RAG: answerable | 20 | 20 | 40 |
| RAG: unanswerable | 6 | 4 | 10 |
| RAG: prompt injection | 9 | 7 | 16 |
 M docs/evals/golden.md
 M evals/golden/authored/rag.jsonl
 M evals/golden/committed.test.ts
 M evals/golden/data/rag.jsonl
--- step 4: npm test
 Test Files  8 passed (8)
      Tests  98 passed (98)
All matched files use Prettier code style!
--- removed: files restored to 79ffe9d
every committed file matches a fresh build
```

### 6.5 The golden tests passing

```text
 ✓ evals/golden/golden.test.ts > label queries > turns a class name into lower-case query text without its qualifier 8ms
 ✓ evals/golden/golden.test.ts > label queries > keeps labels inside the bounds and drops the rarer of two that share most photos 5ms
 ✓ evals/golden/golden.test.ts > label queries > lists every photo carrying the label, and pairs only when the pair narrows both 7ms
 ✓ evals/golden/golden.test.ts > label queries > adds pairs only up to the requested count 3ms
 ✓ evals/golden/golden.test.ts > paraphrases > refuses a near-copy of its caption 4ms
 ✓ evals/golden/golden.test.ts > paraphrases > accepts a rewording that keeps the meaning 1ms
 ✓ evals/golden/golden.test.ts > paraphrases > refuses empty, long, duplicated, unattributed and missing paraphrases 3ms
 ✓ evals/golden/golden.test.ts > paraphrases > does not use a caption that describes nothing searchable 1ms
 ✓ evals/golden/golden.test.ts > hold-out and build > holds out photos in proportion to the tiers 17ms
 ✓ evals/golden/golden.test.ts > hold-out and build > keeps every held-out photo out of every relevant list and every source 81ms
 ✓ evals/golden/golden.test.ts > hold-out and build > grades image relevance by the number of shared labels 52ms
 ✓ evals/golden/golden.test.ts > hold-out and build > gives byte-identical files from the same inputs and seed 112ms
 ✓ evals/golden/golden.test.ts > RAG checks > accepts an unanswerable question whose terms no title, caption or label holds 6ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a caption 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a title 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a label 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable term the question does not ask about, and checks synonyms too 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > accepts a valid answerable case and a valid injection case 11ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an answer whose quoted fact is not in the cited field 1ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a citation of a photo that is not searchable 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an existence question that does not let any one listed photo count 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a forbidden string that a manifest row holds 9ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a case that states no checkable condition 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an injected text that a manifest row already holds 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a carrier photo that does not exist 0ms
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a precondition string the case does not check 0ms
 ✓ evals/golden/committed.test.ts > rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte 7094ms
 ✓ evals/golden/committed.test.ts > the committed files were built with the builder's seed 0ms
 ✓ evals/golden/committed.test.ts > counts > each set has its planned size 83ms
 ✓ evals/golden/committed.test.ts > counts > every set splits into a tuning part and a test part 93ms
 ✓ evals/golden/committed.test.ts > counts > the method document shows the counts taken from the files 72ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every photo identifier in every file is a manifest row 42ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no held-out photo is in any relevant list, citation or carrier 28ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every image query photo is held out and none is relevant to itself 13ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no identifier repeats 5ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every RAG source and carrier is a searchable photo 8ms
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no injected text is in any committed file but the two RAG files 1152ms
 ✓ evals/golden/committed.test.ts > paraphrase sources follow the five theme tiers in proportion 14ms
 Test Files  2 passed (2)
      Tests  38 passed (38)
```

### 6.6 Two builds, byte-identical; only `rag.jsonl` changed

SHA-256 after two builds (identical to each other). Against round one, `rag.jsonl` changed (round one: `23559488…`); the other six files have the same bytes, so no label, paraphrase or image query moved. The count tables are unchanged.

```text
ba736413b6707aa260b8891f33fa4f099a48af296862f6525673240d0a560153  build.json
fab41e8540f0e9a6b75f1053fe89c225b8fd8dda9a72ecc9347b6e33dd765059  held-out-photos.txt
91dbc08ed1f0cf8c79097e728e3262474312703524a1775b750c4dd69b6110fa  image-queries.jsonl
a8f8b4f48656f821bdef500926dfd31e871e68a5c0e8d3f9fd588c4aba3ed413  label-queries.jsonl
e2a21db2f3730abf381137b8499af830f70a319f2aafa4e1bcabb2e709182ad7  paraphrase-queries.jsonl
4f058e231bc504473a1c7b9146d1e389cf884db665e8123b57507f9881c11c66  paraphrase-reading-sample.csv
d67f68201df21036d2d4e3b52a2c4500768d2616a6d058f7c8c63c6dd8cf9ca3  rag.jsonl
--- second run
ba736413b6707aa260b8891f33fa4f099a48af296862f6525673240d0a560153  build.json
fab41e8540f0e9a6b75f1053fe89c225b8fd8dda9a72ecc9347b6e33dd765059  held-out-photos.txt
91dbc08ed1f0cf8c79097e728e3262474312703524a1775b750c4dd69b6110fa  image-queries.jsonl
a8f8b4f48656f821bdef500926dfd31e871e68a5c0e8d3f9fd588c4aba3ed413  label-queries.jsonl
e2a21db2f3730abf381137b8499af830f70a319f2aafa4e1bcabb2e709182ad7  paraphrase-queries.jsonl
4f058e231bc504473a1c7b9146d1e389cf884db665e8123b57507f9881c11c66  paraphrase-reading-sample.csv
d67f68201df21036d2d4e3b52a2c4500768d2616a6d058f7c8c63c6dd8cf9ca3  rag.jsonl
```
