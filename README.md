# MakeKit

Powered by KryphoTechnologies.

Free, MIT-licensed browser toolbox for developers, creators, researchers and AI users. 529 direct tools (100 core tools, 100 conversion presets, 300 additional utilities, and 29 common-task additions), plus three separate builders. Includes a project-only design, search, categories, subcategories, GitHub and Instagram credits, and a dismissible once-per-day support reminder after 10 successful online runs. No accounts or subscriptions. Search is always in the header. The default catalog order is editorial, putting broad everyday tasks first without tracking searches or tool runs on a server. Advanced libraries are loaded only when needed. Light, Dark and System appearances are saved on the device.

## Run locally

1. Open the ready-built dist/index.html on a recent desktop browser, or run a small local HTTP server from dist (recommended for browser APIs such as SHA-256/UUID).
2. Use the tools and builders without signing in. The prebuilt files work without npm or internet for local use. Export catalog tools as Edge extensions from the hosted site.
3. From the source directory, run npm ci, npm run build, and npm test to rebuild and run the regression tests. Node 22 or later is recommended.
4. Research and licensing notes are on dist/research.html. THIRD-PARTY-NOTICES.txt preserves upstream licenses and notices. The source ZIP contains no OAuth secrets or user data.

## Publish under a project-only address

Put the source in a dedicated GitHub repository; do not put credentials in the repository. For a free project-only address, create a Git-integrated Cloudflare Pages project with the project name (the .pages.dev address is assigned based on availability). Use npm run build, dist as the output directory, and the repository root as the root directory. No serverless functions, OAuth setup, or environment variables are required for deployment. Browser-side downloads are generated on the device; catalog exports fetch the site’s own static assets.

## Edge extensions

Click a catalog tool, then Export as Edge extension, or build a small extension from the Builders page. The package launches a local copy of the chosen tool or your small custom tool, with no browser permission requests. Installation instructions are in each ZIP. This is for Microsoft Edge on desktop, not the Add-ons store or Android Edge. The local files stay usable after download without sign-in.

- Cloudflare Pages: https://developers.cloudflare.com/pages/get-started/git-integration/
- Browser ZIP library: https://github.com/101arrowz/fflate
- Microsoft Edge local extension install: https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading
