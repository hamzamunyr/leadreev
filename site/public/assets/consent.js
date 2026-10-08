// Cookie consent: analytics (GA + PostHog) stay off until the visitor accepts.
(function () {
  var KEY = "lr_consent", saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  function grant() {
    try { if (window.gtag) window.gtag("consent", "update", { analytics_storage: "granted" }); } catch (e) {}
    try { if (window.posthog && window.posthog.opt_in_capturing) window.posthog.opt_in_capturing(); } catch (e) {}
  }
  if (saved === "yes") return grant();
  if (saved === "no") return;
  var bar = document.createElement("div");
  bar.className = "cc";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Cookie consent");
  bar.innerHTML = '<p>We use cookies for analytics to improve the site. See our <a href="/cookies">Cookie Policy</a>.</p><button type="button" data-v="no">Decline</button><button type="button" data-v="yes">Accept</button>';
  bar.addEventListener("click", function (e) {
    var v = e.target.getAttribute && e.target.getAttribute("data-v");
    if (!v) return;
    try { localStorage.setItem(KEY, v); } catch (x) {}
    if (v === "yes") grant();
    bar.remove();
  });
  document.body.appendChild(bar);
})();
