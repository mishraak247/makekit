# MakeKit

Powered by KryphoTechnologies.

Free, MIT-licensed browser toolbox for developers, creators, researchers and AI users. 1,018 built-in catalog entries, plus Workbench workflows and three separate builders. Repo Finder is an independent open-source project directory. Includes a project-only design, search, categories, subcategories, GitHub and Instagram credits, and an optional nonblocking support card after successful online tool use. No accounts or subscriptions. Search is always in the header. The default catalog order is editorial, putting broad everyday tasks first without tracking searches or tool runs on a server. Advanced libraries are loaded only when needed. Light, Dark and System appearances are saved on the device.

## Run locally

1. Open the ready-built dist/index.html on a recent desktop browser, or run a small local HTTP server from dist (recommended for browser APIs such as SHA-256/UUID).
2. Use the tools and builders without signing in. The prebuilt files work without npm or internet for local use. Export catalog tools as Edge extensions from the hosted site.
3. From the source directory, run npm ci, npm run build, and npm test to rebuild and run the regression tests. Node 22 or later is recommended.
4. Research and licensing notes are on dist/research.html. THIRD-PARTY-NOTICES.txt preserves upstream licenses and notices. The source ZIP contains no OAuth secrets or user data.

## Publish under a project-only address

Put the source in a dedicated GitHub repository; do not put credentials in the repository. For a free project-only address, create a Git-integrated Cloudflare Pages project with the project name (the .pages.dev address is assigned based on availability). Use npm run build, dist as the output directory, and the repository root as the root directory. Core tools don’t require login, a database, or environment variables. Browser-side downloads are generated on the device. Public catalog submissions require a Cloudflare Pages D1 binding, see below.

## Edge extensions

Click a catalog tool, then Export as Edge extension, or build a small extension from the Builders page. The package launches a local copy of the chosen tool or your small custom tool, with no browser permission requests. Installation instructions are in each ZIP. This is for Microsoft Edge on desktop, not the Add-ons store or Android Edge. The local files stay usable after download without sign-in.

- Cloudflare Pages: https://developers.cloudflare.com/pages/get-started/git-integration/
- Browser ZIP library: https://github.com/101arrowz/fflate
- Microsoft Edge local extension install: https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading

## Generators and public submissions

Tool Generator runs a list of built-in operations only. Private tools stay in the current browser; share links encode the tool name and steps, not inputs. The Skill Generator produces editable SKILL.md and a setup ZIP for a chosen agent, using local workflow templates. Prompt Generator measures visual details locally; semantic suggestions are optional and depend on an already-installed compatible browser model. No hosted model or account is required.

To enable public submission on Cloudflare Pages, create a dedicated D1 database and apply community-schema.sql. Bind it as COMMUNITY_DB on the MakeKit Pages project and set a private, randomly generated COMMUNITY_RATE_SALT in production. Deploy again. Visitors can submit only a name and allowlisted Operations, not scripts or sample input. Review pending rows in the authenticated Cloudflare dashboard and approve only the selected IDs using the example query. Approved entries appear in Community. The API throttles submission using a daily pseudonymous hash and caps the pending queue; avoid retaining rejected records indefinitely.


## Repo Finder

The directory is an external repository index, separate from the built-in tool count. It uses publicly reported GitHub license identifiers; review each project's current license, source, and provenance before reusing anything. Directory entries do not run in MakeKit. The prepared index is committed under `repo-data/` so Pages builds do not depend on GitHub's search endpoint or private tokens. Refresh it deliberately: `python3 scripts/build-repo-index.py` and then `node scripts/pack-repo-index.mjs` when the full data passes validation.


## Ask MakeKit (optional Gemini)
The private tool finder uses the MIT-licensed [MiniSearch](https://github.com/lucaong/minisearch) engine and works without a key. It sends no prompt to a server. The corner chat uses the open-source [Vercel AI SDK](https://github.com/vercel/ai) Google provider. Gemini is optional and is never called by default. If you want to enable it, use a new, restricted Gemini API key, apply `assistant-schema.sql` to the already-bound D1 database, and set `GEMINI_API_KEY` as a **Cloudflare secret**. Set `GEMINI_MODEL` to a currently supported Gemini model on your Google project, `ASSISTANT_DAILY_LIMIT` to the budget you choose (default 15, maximum 30 requests per UTC day), and `ASSISTANT_GEMINI_ENABLED=1` only when ready. Check Google billing separately; this request cap is not a monetary spending guarantee. Visitors must opt in to send a question to Google. MakeKit never puts your key in its frontend, database, or source, and does not store questions in D1. No AI action can run a MakeKit tool on the visitor’s behalf.
