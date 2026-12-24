# Contact Sheet

A public photo collection that anyone can search by words, by an example image, or by both, and can question in natural language. Search fuses a keyword index with image-and-text embeddings; answers use retrieval-augmented generation and cite the photos and comments they draw on. The project publishes its retrieval quality numbers and shows, for every result, how it was found.

## Status

Scaffold only: a Cloudflare Worker with a health route at `/api/health` and a page that shows the application name. Nothing is deployed. The build plan is in [docs/plan.md](docs/plan.md), and all documentation is indexed in [docs/README.md](docs/README.md).

## Run the checks

Needs Node 26 and npm.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

[AGENTS.md](AGENTS.md) lists the commands and the rules every pull request follows.

## Licence

[MIT](LICENSE)
