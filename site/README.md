# Leadreev marketing site

The public marketing site is static HTML and assets served by a Cloudflare Worker. Source content
is in `content/`, the build scripts are in this directory, and generated pages are written under
`public/`.

## Rebuild generated pages

Run from the repository root:

```sh
node site/build-home.mjs
```

The script generates the home and demos pages, blog index and posts, sitemap, and `llms.txt`.
Review the generated diff before committing so unrelated generated output is not included.

## Blog content

- `content/home.json` provides home-page content and site settings.
- `content/blog.json` provides blog index content and metadata.
- `content/blog/<slug>.json` provides individual posts.

The expected blog fields and supported body block types are documented at the top of
`blog.mjs`. Build-generated blog pages live in `public/blog/`.

## Cloudflare

Worker and asset configuration is in `wrangler.jsonc`. A Wrangler deploy command publishes to
Cloudflare and can affect the live site; confirm the account and deployment target before running
it.
