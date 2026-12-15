# MakeKit

Free, MIT-licensed browser toolbox for developers, creators, researchers and AI users. 500 direct tools (100 core tools, 100 conversion presets, 300 additional utilities), plus three separate builders. Includes a project-only design, search, categories, subcategories, GitHub and Instagram credits, and a once-per-day GitHub reminder after 10 successful online runs. No subscriptions. Light, Dark and System appearances are saved on the device.

## Run locally

1. Open the ready-built dist/index.html on a recent desktop browser, or run a small local HTTP server from dist (recommended for browser APIs such as SHA-256/UUID).
2. Use the tools and builders without signing in. The prebuilt files work without npm or internet; hosted sign-in and exports require a configured deployment.
3. From the source directory, run npm ci, npm run build, and npm test to rebuild and run the regression tests. Node 22 or later is recommended.
4. Research and licensing notes are on dist/research.html. THIRD-PARTY-NOTICES.txt preserves upstream licenses and notices. The source ZIP contains no OAuth secrets or user data.

## Publish under a project-only address

Put the source in a dedicated GitHub repository; do not put credentials in the repository. For a free project-only address, create a Git-integrated Cloudflare Pages project with the project name (the .pages.dev address is assigned based on availability). Use npm run build, dist as the output directory, and the repository root as the root directory. Cloudflare Pages Functions should serve functions/api/export.js on the same origin. GitHub Pages alone cannot run this server-side export endpoint. A static deployment can show the catalog and builders, but protected downloads will not work.

## Turn on free signup and official downloads

Create or choose a Supabase project. Enable Google and GitHub social providers and configure their callbacks and the deployed site and builders redirect URLs using the Supabase docs. In auth-config.js set the project URL on supabase.co and a public sb_publishable_ key only. In Cloudflare Pages set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to matching values for the export function. Never use a service-role key in browser code. Redeploy.

Test a fresh signup, logout, a denied export while signed out, and both download formats. Hosted OAuth was not exercised against a live account in the starter. Visitors can use all tools and test custom tools before signup. Official generated HTML and extension downloads require an authenticated session; the endpoint verifies it with Supabase before packaging. Ordinary PDF/image outputs are not gated. Browser inputs/results are processed locally. The export service receives only the chosen catalog ID or custom name and operation list, not test input. There is no account synchronization.

## Edge extensions

Click a catalog tool, then Export as Edge extension, or build a small extension from the Builders page. The package launches a local copy of the chosen tool or your small custom tool, with no browser permission requests. Installation instructions are in each ZIP. This is for Microsoft Edge on desktop, not the Add-ons store or Android Edge. The local files stay usable after download without sign-in.

- Cloudflare Pages: https://developers.cloudflare.com/pages/get-started/git-integration/
- Supabase social login: https://supabase.com/docs/guides/auth/social-login
- Microsoft Edge local extension install: https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading
