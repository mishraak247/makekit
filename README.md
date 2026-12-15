# MakeKit

Powered by KryphoTechnologies.

Free, MIT-licensed browser toolbox for developers, creators, researchers and AI users. 729 direct tools (100 core tools, 100 conversion presets, 300 additional utilities, and 29 common-task additions, and 200 advanced lab utilities), plus three separate builders. Includes a project-only design, search, categories, subcategories, GitHub and Instagram credits, and an optional nonblocking support card after successful online tool use. No accounts or subscriptions. Search is always in the header. The default catalog order is editorial, putting broad everyday tasks first without tracking searches or tool runs on a server. Advanced libraries are loaded only when needed. Light, Dark and System appearances are saved on the device.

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
