// Entry point for self-hosted copies (see docs/self-hosting.md). Serves the Next.js app and passes
// /backend/* to the API Worker, so the whole product runs on one free workers.dev address.
import app from "./.open-next/worker.js";

export * from "./.open-next/worker.js";

const PREFIX = "/backend";

const worker = {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(`${PREFIX}/`)) return app.fetch(request, env, ctx);
    url.pathname = url.pathname.slice(PREFIX.length);
    return env.API.fetch(new Request(url, request));
  },
};

export default worker;
