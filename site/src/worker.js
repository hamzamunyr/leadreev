// Sends www.leadreev.com to leadreev.com with a permanent redirect (one hop, path and query kept),
// so Google sees a single version of every page. Everything else is served from the static files.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "www.leadreev.com") {
      url.hostname = "leadreev.com";
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
