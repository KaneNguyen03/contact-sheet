# Credits for the reference pictures

The reference pictures in this folder show the application over the browser seed (`npm run seed:browser`): the 27 photos of [`docs/design/mockups/photos/`](../../../docs/design/mockups/photos/) that are not held out for the evals. Each photo is credited, with its title, author, licence and source, in [the mock-ups' credits](../../../docs/design/mockups/CREDITS.md). The application shows each as the seed resized and re-encoded it, and a picture shows it smaller again, at half size, whole or in part. The photo pages also carry the photo's credit line in the picture.

`qa/browser/credits.test.ts` fails when a photo the browser seed stores has no line in those credits, or when this file stops pointing to them.
