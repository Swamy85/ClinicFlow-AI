# SEO configuration

Set `VITE_SITE_URL` in `frontend/.env` or the deployment environment to the
actual production site's origin (scheme and host only; replace the placeholder
with the real host). Do not use a localhost address, reserved
example domain, or a guessed domain. Leave it unset during local development.

When the variable is unset, the SEO component omits canonical and Open Graph
URL tags, and the sitemap generator skips or removes a stale generated sitemap
and removes the sitemap declaration from `robots.txt`. With a valid origin,
`npm run build` generates `public/sitemap.xml` and adds its URL to
`public/robots.txt`. The sitemap includes the public directory pages and only
doctor records explicitly marked `isPublic: true` and not marked as demos.
Current doctor records are fictional demonstrations and are intentionally
excluded from indexing and the sitemap.

Page-specific metadata is updated in the browser during React Router
navigation. Vite currently builds a client-rendered single-page application;
the initial HTML therefore contains homepage defaults for every direct route.
Search crawlers that do not execute the application may not see route-specific
metadata. Server-side rendering or prerendering would be a separate future
change. A successful build or sitemap generation does not guarantee crawling,
indexing, or search placement.

No organization structured data or social-sharing image is configured because
verified organization details and a suitable share-image asset are not
available in the project.
