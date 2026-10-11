// Behavior for the leadreev.com home page: menu, reveal, accordion, pricing dropdown, and the lead form.
(function () {
  var body = document.body;
  var calUrl = body.getAttribute("data-cal");
  var apiUrl = body.getAttribute("data-api");

  document.querySelectorAll("[data-year]").forEach(function (e) { e.textContent = new Date().getFullYear(); });

  // Mobile menu
  var nav = document.getElementById("nav");
  var burger = document.getElementById("burger");
  function setMenu(open) {
    nav.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  burger.addEventListener("click", function () { setMenu(!nav.classList.contains("open")); });
  document.querySelectorAll(".mlinks a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });

  // Reveal on scroll
  var els = document.querySelectorAll(".rv");
  if (!("IntersectionObserver" in window)) {
    els.forEach(function (e) { e.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.1 });
    els.forEach(function (e) { io.observe(e); });
  }

  // Final band: build the screenshot tiles in rows (CSS makes the rows drift left and right), in a
  // random order each visit. A tile never matches its neighbour, the row above, or the other end of its row.
  var gallery = document.querySelector(".band-gallery");
  function buildGallery() {
    var pool = (gallery.getAttribute("data-images") || "").split("|").filter(Boolean);
    var alts = (gallery.getAttribute("data-alts") || "").split("|");
    var rowCount = parseInt(gallery.getAttribute("data-rows"), 10) || 8;
    var perRow = parseInt(gallery.getAttribute("data-tiles"), 10) || 14;
    var previousRow = [];
    for (var r = 0; pool.length && r < rowCount; r++) {
      var row = [];
      for (var i = 0; i < perRow; i++) {
        var blocked = [row[i - 1], previousRow[i]];
        if (i === perRow - 1) blocked.push(row[0]);
        var options = pool.length > 1 ? pool.filter(function (p) { return blocked.indexOf(p) === -1; }) : pool;
        row.push(options[Math.floor(Math.random() * options.length)] || pool[0]);
      }
      var track = document.createElement("div");
      track.className = "g-track";
      track.style.setProperty("--dur", 64 + (r % 3) * 8 + "s");
      track.style.setProperty("--delay", "-" + ((r * 11) % 50) + "s");
      row.concat(row).forEach(function (src) {
        var img = new Image();
        img.src = src;
        img.alt = alts[pool.indexOf(src)] || "";
        img.width = 360;
        img.height = 270;
        img.loading = "lazy";
        img.decoding = "async";
        track.appendChild(img);
      });
      var rowEl = document.createElement("div");
      rowEl.className = "g-row";
      rowEl.appendChild(track);
      gallery.appendChild(rowEl);
      previousRow = row;
    }
  }
  // Built only when the band is close to the screen, so it costs nothing on first paint.
  if (gallery) {
    if ("IntersectionObserver" in window) {
      var gio = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { gio.disconnect(); buildGallery(); }
      }, { rootMargin: "800px 0px" });
      gio.observe(gallery);
    } else buildGallery();
  }

  // Demo page: filter the cards by business type (the chips stay hidden without JavaScript).
  var bar = document.querySelector("[data-filters]");
  if (bar) {
    var cards = document.querySelectorAll(".demo[data-trade]");
    var chips = bar.querySelectorAll(".chip");
    var apply = function (trade) {
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-trade") === trade)); });
      cards.forEach(function (card) { card.hidden = !!trade && card.getAttribute("data-trade") !== trade; });
      try { history.replaceState(null, "", trade ? "#" + trade.toLowerCase() : location.pathname); } catch (e) {}
    };
    chips.forEach(function (c) { c.addEventListener("click", function () { apply(c.getAttribute("data-trade")); }); });
    var wanted = decodeURIComponent(location.hash.slice(1)).toLowerCase();
    chips.forEach(function (c) { if (wanted && c.getAttribute("data-trade").toLowerCase() === wanted) apply(c.getAttribute("data-trade")); });
    bar.hidden = false;
  }

  // FAQ accordion
  document.querySelectorAll(".q").forEach(function (q) {
    q.addEventListener("click", function () {
      q.setAttribute("aria-expanded", String(q.getAttribute("aria-expanded") !== "true"));
    });
  });

  // Lead form
  var dialog = document.getElementById("lead-dialog");
  var form = document.getElementById("lead-form");
  var errBox = document.getElementById("lead-err");
  var submit = document.getElementById("lead-submit");
  var lastFocus = null;

  function track(name, props) {
    try { if (window.posthog && window.posthog.capture) window.posthog.capture(name, props); } catch (e) {}
    try { if (window.gtag) window.gtag("event", name, props); } catch (e) {}
  }

  function openForm() {
    lastFocus = document.activeElement;
    errBox.hidden = true;
    setMenu(false);
    if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
    track("local_form_open");
    var first = form.querySelector("input[name=name]");
    if (first) first.focus();
  }
  function closeForm() {
    if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.querySelectorAll("[data-open-form]").forEach(function (b) { b.addEventListener("click", openForm); });
  document.querySelectorAll("[data-close-form]").forEach(function (b) { b.addEventListener("click", closeForm); });
  if (location.hash === "#get-my-free-site") openForm();
  dialog.addEventListener("click", function (e) { if (e.target === dialog) closeForm(); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    errBox.hidden = true;
    var data = {};
    var bad = false;
    ["name", "businessName", "trade", "city", "phone"].forEach(function (k) {
      var field = form.elements[k];
      var v = (field.value || "").trim();
      data[k] = v;
      var invalid = !v || (k === "phone" && v.replace(/\D/g, "").length < 7);
      field.setAttribute("aria-invalid", String(invalid));
      if (invalid && !bad) { bad = true; field.focus(); }
    });
    if (bad) return;
    data.website = form.elements.website.value; // honeypot
    data.source = "local";

    submit.disabled = true;
    submit.textContent = submit.getAttribute("data-sending");

    var controller = "AbortController" in window ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;
    fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error("bad status " + res.status);
      track("local_lead_submitted", { trade: data.trade, city: data.city });
      try { if (window.gtag) window.gtag("event", "generate_lead", { method: "local_form" }); } catch (e) {}
      window.location.href = calUrl;
    }).catch(function () {
      submit.disabled = false;
      submit.textContent = submit.getAttribute("data-label");
      errBox.hidden = false;
    }).then(function () { if (timer) clearTimeout(timer); });
  });
})();
