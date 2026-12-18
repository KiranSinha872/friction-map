# Friction Map

[Open the workspace](https://friction-map-kiran.vercel.app/) · [Developer portfolio](https://kiransinha-portfolio.vercel.app/)

Friction Map helps small teams turn scattered process notes into a prioritized list of bottlenecks. Each finding links to the notes behind it and suggests a next step the team can review.

## Startup research

Sona8 publicly launched through Y Combinator's Fall 2026 batch, within the six-month assignment window ending 18 December 2026. The problem it addresses is that frontline employees understand how work actually happens, but the people deciding what to fix can rarely interview everyone. Sona8 targets consulting, corporate development, and transformation teams. Its model is B2B hosted software sold through demos and order forms. These sources establish the offering and buying process. They give no standard public price schedule.

- [Y Combinator company profile and launch](https://www.ycombinator.com/companies/sona8)
- [Sona8 product workflow](https://sona8.com/how-it-works), [demo](https://sona8.com/book-demo), and [SaaS agreement](https://sona8.com/legal/msa)

Friction Map adapts the workflow-discovery problem for student teams, small operations teams, and consultants who already have text observations. The product combines manual impact ratings, an evidence-linked ranked backlog, and browser-side embeddings. Its UI, example dataset, theme taxonomy, and reporting flow were written for this project.

## Features

- Add, edit, remove, and filter up to 60 process notes. The first visit opens a fictional nine-note example.
- Analyze notes semantically in a Web Worker. Use Quick scan for local keyword-based grouping when the model is unavailable.
- Open original evidence, view a chart of leading themes, and export the report as Markdown.
- Explicitly create a seven-day read-only snapshot stored in SQLite or Cloudflare D1.

![The example workspace and its ranked findings](docs/workspace.jpg)

## Stack and AI

The frontend uses HTML, CSS, and browser modules. A Fetch API Worker serves the UI and report API. Local development runs the same Worker behind Node with SQLite. Vercel Hobby serves the public frontend and a small same-origin reports API proxy. A Cloudflare Worker with D1 stores report snapshots.

The semantic classifier uses [Transformers.js](https://github.com/huggingface/transformers.js) and [the quantized MiniLM model](https://huggingface.co/Xenova/all-MiniLM-L6-v2), both Apache-2.0. It embeds each note and five theme descriptions as normalized 384-dimensional vectors, then compares them by cosine similarity. Scores below 0.25 or with a top-two margin below 0.025 go to **Needs review**. Impact points sum the user-selected ratings, using 3 for high, 2 for medium, and 1 for low. Suggested actions come from a fixed theme library. The included data is illustrative and the score thresholds have not been validated on a production dataset.

Model loading happens only when the user selects **Analyze with AI**. The first run downloads public weights. The Worker processes small batches and caches embeddings for unchanged note text during the session. Drafts stay in browser storage. Shared snapshots include the original notes and are accessible to anyone holding the link until expiry. Each new snapshot prunes up to four expired records.

## Run locally

Requires Node 22.13 or later. The project has no npm installation step.

```sh
npm start
# Open http://127.0.0.1:4173
npm run build
npm test
```

The semantic feature needs network access for the first model download. Quick scan works without that download. SQLite data lives under .data/. The build emits a Worker and D1 migrations in dist/.

## Developer tools and credits

- [Ponytail](https://github.com/dietrichgebert/ponytail) by Dietrich Gebert, MIT. Used for implementation and dependency decisions.
- [Unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky, CC BY 4.0. Used for the interface redesign. Both are installed under [.agents/skills](.agents/skills).

## Future scope

Validate theme assignments against labeled notes from different industries, add report deletion and rate limits before broader use, and let teams maintain their own theme definitions.

[Demo recording outline](docs/demo-outline.md) · [Assignment brief](https://groovy-harbor-371.notion.site/Assignment-8-AI-Powered-Startup-Replication-Challenge-432aad0730f180a999ace6331c6c8db1)
