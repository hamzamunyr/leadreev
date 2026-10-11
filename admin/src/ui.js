// The admin page: one HTML file, no external scripts or fonts. All data is added with textContent,
// never innerHTML, because lead details come from a public form.
export const page = (nonce) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Lead Reev Admin</title>
<style nonce="${nonce}">
/* Matches app/globals.css (the app.leadreev.com design system) so this admin tool reads as the
   same product. No external fonts/scripts, per the file header comment — system-ui stack only. */
:root{--bg:#f8f9fa;--card:#fff;--ink:#111;--muted:#6b7280;--line:#e5e7eb;--success:#10b981;--error:#ef4444}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,system-ui,"Segoe UI",Roboto,sans-serif}
button,input{font:inherit;color:inherit}
.wrap{max-width:1100px;margin:0 auto;padding:20px 16px 60px}
.layout{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:100vh}
.side{background:var(--bg);border-right:1px solid var(--line);padding:20px 14px;display:flex;flex-direction:column;gap:4px;position:sticky;top:0;height:100vh}
.brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:17px;padding:4px 10px 18px}
.brand-dot{position:relative;flex:none;width:26px;height:26px;border-radius:999px;background:var(--ink)}
.brand-dot::after{content:"";position:absolute;inset:0;margin:auto;width:9px;height:9px;border-radius:999px;background:#fff}
.nav{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 12px;border-radius:8px;border:0;background:transparent;cursor:pointer;color:var(--muted);font-weight:500}
.nav:hover{background:rgba(0,0,0,.03)}
.nav[aria-pressed=true]{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.05)}
.nav svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.spacer{flex:1}
.who{font-size:13px;color:var(--muted);padding:6px 10px;word-break:break-all}
.main{min-width:0}
@media(max-width:800px){.layout{grid-template-columns:1fr}.side{position:static;height:auto;flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid var(--line);align-items:center}.brand{padding:4px 8px;width:100%}.nav{width:auto;padding:8px 12px}.spacer,.who{display:none}}
.form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end;margin-bottom:12px}
.form label{margin:0 0 6px}
select{width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
.check{display:flex;gap:8px;align-items:center;margin:0}
.check input{width:auto}
.secret{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:14px;border-radius:12px;border:1px dashed var(--line);background:var(--bg)}
.secret code{font:600 17px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.5px;user-select:all}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px}
.login{max-width:380px;margin:12vh auto 0}
h1{font-size:22px;margin:0 0 6px;font-weight:600;letter-spacing:-.3px}
.muted{color:var(--muted)}
label{display:block;margin:16px 0 6px;font-size:14px}
input{width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:#fff}
.btn{display:inline-block;padding:9px 16px;border-radius:8px;border:0;background:var(--ink);color:#fff;cursor:pointer;font-weight:500}
.btn:hover{background:#242424}
.btn.alt{background:#fff;color:var(--ink);border:1px solid var(--line)}
.btn.alt:hover{background:var(--bg)}
.btn.small{padding:6px 10px;font-size:13px}
.full{width:100%;margin-top:18px}
.err{color:var(--error);margin-top:12px;min-height:1.4em;font-size:14px}
.err.ok{color:inherit}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tab{padding:8px 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);cursor:pointer}
.tab[aria-pressed=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;margin-bottom:18px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.stat b{display:block;font-size:28px;font-weight:600;line-height:1.2;letter-spacing:-.5px}
.stat span{color:var(--muted);font-size:13px;font-weight:500}
.bar{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
.bar input{max-width:320px}
.table{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:12px}
table{width:100%;border-collapse:collapse;white-space:nowrap}
th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line);font-size:14px}
th{color:var(--muted);font-weight:500}
tr:last-child td{border-bottom:0}
tr.clickable{cursor:pointer}
tr.clickable:hover{background:var(--bg)}
h2{font-size:17px;margin:22px 0 10px;font-weight:600;letter-spacing:-.2px}
.empty{padding:22px;color:var(--muted)}
.gap{height:10px}
.narrow{max-width:460px}
.bar2{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.bar2 input[type=search]{max-width:260px}
.bar2 select{width:auto;padding:9px 12px}
.seg{position:relative;display:inline-flex;gap:2px;background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:3px}
.seg button{position:relative;z-index:1;border:0;background:transparent;padding:7px 16px;border-radius:999px;cursor:pointer;font-weight:500;color:var(--muted);transition:color .2s}
.seg button[aria-pressed=true]{color:var(--ink)}
.seg-pill{position:absolute;top:3px;bottom:3px;left:3px;width:0;background:#fff;border-radius:999px;box-shadow:0 1px 2px rgba(0,0,0,.08);transition:left .2s cubic-bezier(.4,0,.2,1),width .2s cubic-bezier(.4,0,.2,1)}
.dsel{position:relative;display:block;width:100%}
.dsel-btn{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:#fff;cursor:pointer;text-align:left;font-size:14px}
.dsel-btn:hover{border-color:#c7cbd1}
.dsel-btn[aria-expanded=true]{border-color:var(--ink)}
.dsel-btn svg{width:13px;height:13px;flex:none;color:var(--muted);transition:transform .15s}
.dsel-btn[aria-expanded=true] svg{transform:rotate(180deg)}
.dsel-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsel-list{position:absolute;z-index:20;top:calc(100% + 4px);left:0;min-width:100%;max-height:260px;overflow-y:auto;background:#fff;border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.1);padding:4px;scrollbar-width:thin}
.dsel-opt{padding:8px 10px;border-radius:6px;cursor:pointer;font-size:14px;white-space:nowrap}
.dsel-opt:hover{background:var(--bg)}
.dsel-opt.sel{background:var(--bg);font-weight:600}
.bar2 .dsel,.row .dsel{width:auto;min-width:140px}
.row .dsel{flex:1}
.search-wrap{position:relative;display:inline-flex;align-items:center}
.search-wrap input[type=search]{padding-right:30px}
.search-wrap input[type=search]::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}
.search-clear{position:absolute;right:6px;top:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;border:0;border-radius:999px;background:transparent;color:var(--muted);cursor:pointer;opacity:0;pointer-events:none;transform:translateY(-50%) scale(.7);transition:opacity .15s,transform .15s}
.search-clear.show{opacity:1;pointer-events:auto;transform:translateY(-50%) scale(1)}
.search-clear:hover{background:var(--bg);color:var(--ink)}
.board{display:flex;gap:12px;overflow-x:auto;align-items:flex-start;padding-bottom:12px;scrollbar-width:thin;scrollbar-color:#d1d5db transparent}
.board::-webkit-scrollbar{height:8px}
.board::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:999px}
.board::-webkit-scrollbar-track{background:transparent}
.table{scrollbar-width:thin;scrollbar-color:#d1d5db transparent}
.col{flex:0 0 288px;background:var(--bg);border-radius:12px;padding:12px;min-height:120px;transition:background-color .15s}
.col.over{background:var(--line)}
.col h3{font-size:16px;margin:4px 6px 10px;display:flex;justify-content:space-between;font-weight:600}
.col h3 span{color:var(--muted);font-weight:500;font-size:13px}
.cardx{background:#fff;border-radius:12px;padding:16px;margin-bottom:8px;cursor:grab;border:1px solid var(--line);transition:box-shadow .15s,border-color .15s,opacity .15s;display:flex;align-items:flex-start;gap:12px;touch-action:none}
.cardx:hover{box-shadow:0 1px 4px rgba(0,0,0,.07);border-color:#d1d5db}
.cardx.dropped{animation:cardDrop .2s ease-out}
.cardx.dragging{opacity:.4}
.ghostcard{position:fixed;z-index:50;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.18);transform:rotate(1deg);margin:0;left:-9999px;top:-9999px}
body.grabbing,body.grabbing *{cursor:grabbing!important;user-select:none!important}
@keyframes cardDrop{from{transform:scale(.96);opacity:.6}to{transform:scale(1);opacity:1}}
.minw0{min-width:0}
.namerow{display:flex;align-items:center;gap:6px}
.leadcell .leadname{font-weight:600;font-size:14px}
.cell-sub{font-size:13px;color:var(--muted)}
.row-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.row-actions input[type=number]{width:110px}
.items-list{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}
.item-row{width:100%}
.item-row input[type=text]{flex:1;min-width:180px}
.avatar{border-radius:999px;background:var(--bg);flex:none;object-fit:cover}
.avatar-36{width:36px;height:36px}
.avatar-32{width:32px;height:32px}
.stagepill{display:inline-block;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:500;color:var(--ink)}
.stagepill.sc0{background:#f5f5f5}.stagepill.sc1{background:#fb923c}.stagepill.sc2{background:#ec4899}.stagepill.sc3{background:#34d399}.stagepill.sc4{background:#e5e7eb}
.cardx b{display:block;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cardx small{display:block;color:var(--muted);font-size:13px;font-weight:500;margin-top:2px}
.leadcell{display:flex;align-items:center;gap:10px;width:100%;padding:0;border:0;background:none;cursor:pointer;text-align:left}
.chips{display:flex;gap:4px;flex-wrap:wrap;margin-top:6px}
.tag{font-size:13px;font-weight:500;padding:2px 8px;border-radius:999px;color:var(--ink);background:#e5e7eb}
.c-red{background:#fecaca}.c-orange{background:#fed7aa}.c-yellow{background:#fef08a}.c-green{background:#bbf7d0}.c-blue{background:#bfdbfe}.c-purple{background:#e9d5ff}.c-pink{background:#fbcfe8}.c-gray{background:#e5e7eb}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:5}
.drawer{position:fixed;top:0;right:0;bottom:0;width:min(520px,100%);background:var(--card);z-index:6;overflow-y:auto;padding:20px;box-shadow:-8px 0 30px rgba(0,0,0,.15)}
.drawer h2{margin-top:18px}
.field-row{margin:14px 0}
.field-row .row-actions{margin-top:6px}
.field-row input[type=datetime-local]{width:auto}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.grid2 label{margin:10px 0 4px;font-size:13px}
.note{padding:10px 12px;border-radius:8px;background:var(--bg);margin-bottom:8px;white-space:pre-wrap;word-break:break-word}
.note small,.tl small{color:var(--muted)}
.tl{padding:6px 0;border-bottom:1px solid var(--line);font-size:14px}
textarea{width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:#fff;font:inherit;color:inherit;min-height:70px}
.row{display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap}
.row input,.row select{width:auto;flex:1;min-width:120px}
.dot{width:12px;height:12px;border-radius:50%;display:inline-block}
.stagelist .row input{max-width:260px}
.tag button{border:0;background:transparent;color:inherit;cursor:pointer;padding:0 0 0 2px;font:inherit}

[hidden]{display:none!important}
</style>
</head>
<body>
<div id="app"></div>
<script nonce="${nonce}">
(function () {
  var app = document.getElementById("app");
  var state = { email: "", tab: "overview" };
  // This page's strict CSP (style-src 'nonce-...', no 'unsafe-inline') blocks every form of
  // inline styling -- style="" attributes AND element.style mutations alike -- so dynamic,
  // per-pixel values (the drag ghost's position) can only be set by rewriting the textContent of
  // a <style> element that itself carries this same nonce. Everything else uses plain CSS classes.
  var CSP_NONCE = document.currentScript && document.currentScript.nonce;
  function nonceStyleEl() {
    var el = document.createElement("style");
    if (CSP_NONCE) el.nonce = CSP_NONCE;
    document.head.appendChild(el);
    return el;
  }
  var dragStyleEl = nonceStyleEl(); // replaced wholesale on every drag move -- one card drags at a time
  var segStyleEl = nonceStyleEl(); // appended to once per segmented-control pill (rare, so growth is fine)

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === "text") e.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function clear() { while (app.firstChild) app.removeChild(app.firstChild); }
  function api(path, opts) {
    opts = opts || {};
    if (opts.body) { opts.headers = { "Content-Type": "application/json" }; opts.body = JSON.stringify(opts.body); }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || "Something went wrong."); e.status = r.status; throw e; } return d; });
    });
  }
  function fmt(ms) { return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); }
  function fmtShort(ms) { return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }
  function dash(v) { return v === null || v === undefined ? "-" : String(v); }
  // Same DiceBear Notionists avatar the app's own Avatar component uses, seeded by name, so a
  // contact looks identical whether you see them in admin or in app.leadreev.com.
  function avatar(name, size) {
    return h("img", {
      src: "https://api.dicebear.com/9.x/notionists/svg?seed=" + encodeURIComponent(name) + "&backgroundColor=f5f5f5",
      alt: name, "class": "avatar " + (size === 32 ? "avatar-32" : "avatar-36")
    });
  }

  // ---- sign in ----
  function loginView() {
    clear();
    var err = h("div", { "class": "err", role: "alert" });
    var email = h("input", { type: "email", autocomplete: "username", required: "", placeholder: "you@example.com" });
    var pass = h("input", { type: "password", autocomplete: "current-password", required: "", placeholder: "Your password" });
    var code = h("input", { inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", placeholder: "6-digit code" });
    var step2 = h("div", { hidden: "" }, [h("label", { text: "Code from your email" }), code]);
    var go = h("button", { "class": "btn full", type: "submit", text: "Continue" });
    var form = h("form", {}, [h("label", { text: "Admin email" }), email, h("label", { text: "Password" }), pass, step2, go, err]);
    var sent = false;
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      err.textContent = "";
      go.disabled = true;
      if (!sent) {
        api("/api/request-code", { method: "POST", body: { email: email.value, password: pass.value } }).then(function () {
          sent = true; step2.hidden = false; email.readOnly = true; pass.readOnly = true; go.textContent = "Sign in"; code.focus();
          err.classList.add("ok"); err.textContent = "A code was sent to your email. It lasts 10 minutes.";
        }).catch(function (e) { err.classList.remove("ok"); err.textContent = e.message; }).then(function () { go.disabled = false; });
      } else {
        api("/api/verify-code", { method: "POST", body: { email: email.value, code: code.value } }).then(function () { start(); })
          .catch(function (e) { err.classList.remove("ok"); err.textContent = e.message; go.disabled = false; });
      }
    });
    app.appendChild(h("div", { "class": "wrap" }, [h("div", { "class": "card login" }, [h("h1", { text: "Lead Reev Admin" }), h("div", { "class": "muted", text: "Staff only. Sign in with your admin email, password and email code." }), form])]));
    email.focus();
  }

  // ---- dashboard shell: sidebar + page ----
  var ICON = {
    overview: "M3 12l9-9 9 9M5 10v10h14V10",
    crm: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
    accounts: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    logins: "M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z",
    settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
    payments: "M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
    clients: "M5 21V5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v16M3 21h18M9 8h1M9 12h1M9 16h1M14 8h1M14 12h1M14 16h1"
  };
  var tabs = [["overview", "Overview"], ["crm", "CRM"], ["payments", "Payment requests"], ["clients", "Active clients"], ["accounts", "Accounts"], ["logins", "Security log"], ["settings", "My password"]];
  // Keep in sync with the PAGE_PATHS set in worker.js, which serves the app shell at each of these.
  var TAB_PATH = { overview: "/", crm: "/crm", payments: "/payments", clients: "/clients", accounts: "/accounts", logins: "/logins", settings: "/settings" };
  function tabForPath(path) {
    for (var k in TAB_PATH) if (TAB_PATH[k] === path) return k;
    return "overview";
  }
  var body;
  var pollTimer = null; // payment history auto-refresh -- cleared on every tab switch, see shell()
  function icon(name) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(ns, "path"); path.setAttribute("d", ICON[name]); svg.appendChild(path);
    return svg;
  }
  function shell() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    clear();
    var side = h("nav", { "class": "side", "aria-label": "Admin" }, [h("div", { "class": "brand" }, [h("span", { "class": "brand-dot" }), h("span", { text: "Leadreev Admin" })])]);
    tabs.forEach(function (t) {
      side.appendChild(h("button", { "class": "nav", type: "button", "aria-pressed": String(state.tab === t[0]), onclick: function () { state.tab = t[0]; history.pushState(null, "", TAB_PATH[t[0]]); shell(); } }, [icon(t[0]), h("span", { text: t[1] })]));
    });
    side.appendChild(h("div", { "class": "spacer" }));
    side.appendChild(h("div", { "class": "who", text: state.email }));
    side.appendChild(h("button", { "class": "nav", type: "button", onclick: function () { api("/api/logout", { method: "POST" }).then(loginView); } }, [h("span", { text: "Sign out" })]));
    body = h("div", { "class": "wrap" }, [h("h1", { text: tabs.filter(function (t) { return t[0] === state.tab; })[0][1] }), h("div", { "class": "gap" })]);
    app.appendChild(h("div", { "class": "layout" }, [side, h("main", { "class": "main" }, [body])]));
    ({ overview: overviewView, crm: crmView, payments: paymentsView, clients: clientsView, accounts: accountsView, logins: loginsView, settings: settingsView })[state.tab]();
  }
  function fail(e) { if (e.status === 401) return loginView(); body.appendChild(h("div", { "class": "empty", text: e.message })); }

  // ---- shared controls: dropdown (replaces <select>), sliding-pill segmented control, search
  //      field with a clear button — same shapes as the app's Select / SegmentedControl / SearchInput ----
  function svgPath(d, w) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", w || "2");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
    var path = document.createElementNS(ns, "path"); path.setAttribute("d", d); svg.appendChild(path);
    return svg;
  }

  // options: [{value,label}] or plain strings. Keeps a .value getter/setter and dispatches a
  // real "change" event, so call sites read/assign it exactly like a native <select>.
  function Dropdown(options, value, ariaLabel) {
    var opts = options.map(function (o) { return typeof o === "string" ? { value: o, label: o } : o; });
    var btn = h("button", { type: "button", "class": "dsel-btn", "aria-haspopup": "listbox", "aria-expanded": "false" });
    if (ariaLabel) btn.setAttribute("aria-label", ariaLabel);
    var label = h("span", { "class": "dsel-label" });
    btn.appendChild(label); btn.appendChild(svgPath("M6 9l6 6 6-6", "2.2"));
    var list = h("div", { "class": "dsel-list", role: "listbox" }); list.hidden = true;
    var root = h("div", { "class": "dsel" }, [btn, list]);
    var val = value;
    function renderLabel() {
      var m = opts.filter(function (o) { return o.value === val; })[0];
      label.textContent = m ? m.label : "";
    }
    function renderList() {
      list.textContent = "";
      opts.forEach(function (o) {
        list.appendChild(h("div", { "class": "dsel-opt" + (o.value === val ? " sel" : ""), role: "option", "aria-selected": String(o.value === val), onclick: function () {
          val = o.value; renderLabel(); renderList(); close(); root.dispatchEvent(new Event("change"));
        } }, [h("span", { text: o.label })]));
      });
    }
    function onDoc(ev) { if (!root.contains(ev.target)) close(); }
    function open() {
      document.querySelectorAll(".dsel-list").forEach(function (l) { l.hidden = true; });
      list.hidden = false; btn.setAttribute("aria-expanded", "true");
      setTimeout(function () { document.addEventListener("click", onDoc); }, 0);
    }
    function close() { list.hidden = true; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", onDoc); }
    btn.addEventListener("click", function (ev) { ev.stopPropagation(); list.hidden ? open() : close(); });
    Object.defineProperty(root, "value", { get: function () { return val; }, set: function (v) { val = v; renderLabel(); renderList(); } });
    renderLabel(); renderList();
    return root;
  }

  var segPillCount = 0;
  // options: [{value,label}]. value === current value, onChange(value) fires on click.
  function segmented(options, value, onChange) {
    var pillId = "segpill" + (++segPillCount);
    var pill = h("div", { "class": "seg-pill", id: pillId });
    var btns = options.map(function (o) {
      return h("button", { type: "button", "aria-pressed": String(o.value === value), onclick: function () { onChange(o.value); } }, [h("span", { text: o.label })]);
    });
    var wrap = h("div", { "class": "seg" }, [pill].concat(btns));
    requestAnimationFrame(function () {
      var i = options.map(function (o) { return o.value; }).indexOf(value);
      var active = btns[i]; if (!active) return;
      // Appended, not replaced: each segmented control instance gets its own id-scoped rule, and
      // a stale rule for a control that's since been removed from the DOM is harmless.
      segStyleEl.textContent += "#" + pillId + "{left:" + active.offsetLeft + "px;width:" + active.offsetWidth + "px}";
    });
    return wrap;
  }

  // opts: {placeholder, value, onInput, ariaLabel}. onInput(value) fires on every keystroke —
  // callers debounce themselves, same as the plain <input type=search> this replaces.
  function searchField(opts) {
    var inp = h("input", { type: "search", placeholder: opts.placeholder, "aria-label": opts.ariaLabel || opts.placeholder, value: opts.value || "" });
    var clearBtn = h("button", { type: "button", "aria-label": "Clear search", "class": "search-clear", onclick: function () { inp.value = ""; update(); opts.onInput(""); inp.focus(); } }, [svgPath("M18 6L6 18M6 6l12 12", "2.5")]);
    function update() { clearBtn.classList.toggle("show", !!inp.value); }
    inp.addEventListener("input", function () { update(); opts.onInput(inp.value); });
    update();
    return h("div", { "class": "search-wrap" }, [inp, clearBtn]);
  }

  function table(cols, rows, emptyText, onRowClick) {
    if (!rows.length) return h("div", { "class": "table" }, [h("div", { "class": "empty", text: emptyText })]);
    return h("div", { "class": "table" }, [h("table", {}, [
      h("thead", {}, [h("tr", {}, cols.map(function (c) { return h("th", { text: c.label }); }))]),
      h("tbody", {}, rows.map(function (r) {
        var tr = h("tr", onRowClick ? { "class": "clickable" } : {}, cols.map(function (c) { var cell = c.render ? c.render(r) : null; return h("td", cell ? {} : { text: dash(r[c.key]) }, cell ? [cell] : []); }));
        if (onRowClick) tr.addEventListener("click", function () { onRowClick(r); });
        return tr;
      }))
    ])]);
  }

  var leadCols = [
    { label: "Name", key: "name" }, { label: "Business", key: "business_name" }, { label: "Trade", key: "trade" },
    { label: "City", key: "city" }, { label: "Phone", key: "phone" },
    { label: "Date", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } }
  ];

  function overviewView() {
    api("/api/overview").then(function (d) {
      var s = [["Free-site leads", d.leads], ["Leads today", d.leadsToday], ["Leads, 7 days", d.leads7], ["App users", d.users], ["New users, 7 days", d.users7],
        ["Organizations", d.organizations], ["Websites built", d.websites], ["Contacts", d.contacts], ["Bookings", d.bookings]];
      body.appendChild(h("div", { "class": "stats" }, s.map(function (x) { return h("div", { "class": "stat" }, [h("b", { text: dash(x[1]) }), h("span", { text: x[0] })]); })));
      body.appendChild(h("h2", { text: "Plans" }));
      body.appendChild(table([{ label: "Plan", key: "plan" }, { label: "Accounts", key: "c" }], d.plans, "No subscriptions yet."));
      body.appendChild(h("h2", { text: "Latest leads" }));
      body.appendChild(table(leadCols, d.recentLeads, "No leads yet."));
    }).catch(fail);
  }

  function searchBar(placeholder, onSearch, extra) {
    var t;
    var q = searchField({ placeholder: placeholder, onInput: function (v) { clearTimeout(t); t = setTimeout(function () { onSearch(v); }, 250); } });
    return h("div", { "class": "bar" }, [q].concat(extra || []));
  }

  function copyBtn(text) {
    return h("button", { "class": "btn alt small", type: "button", text: "Copy", onclick: function (ev) { var b = ev.target; navigator.clipboard.writeText(text).then(function () { b.textContent = "Copied"; }); } });
  }
  function secretBox(box, email, password, note) {
    box.textContent = "";
    box.appendChild(h("div", { "class": "secret" }, [
      h("div", {}, [h("div", { "class": "muted", text: "Login for " + email }), h("code", { text: password })]),
      copyBtn(password),
      h("div", { "class": "muted", text: note })
    ]));
  }

  function accountsView() {
    var holder = h("div");
    var box = h("div");
    var msg = h("div", { "class": "err", role: "alert" });
    var email = h("input", { type: "email", required: "", placeholder: "client@business.com" });
    var biz = h("input", { required: "", placeholder: "Business name", maxlength: "120" });
    var plan = Dropdown([{ value: "free", label: "No active plan" }, { value: "standard", label: "Lead Reev System — $167/mo" }], "free", "Plan");
    var mail = h("input", { type: "checkbox" });
    var go = h("button", { "class": "btn", type: "submit", text: "Create account" });
    var form = h("form", { "class": "card" }, [
      h("h2", { text: "Create an account" }),
      h("div", { "class": "form" }, [
        h("div", {}, [h("label", { text: "Client email" }), email]),
        h("div", {}, [h("label", { text: "Business name" }), biz]),
        h("div", {}, [h("label", { text: "Plan" }), plan]),
        h("label", { "class": "check" }, [mail, h("span", { text: "Email the login details" })])
      ]),
      go, msg, box
    ]);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); msg.textContent = ""; go.disabled = true;
      api("/api/accounts", { method: "POST", body: { email: email.value, businessName: biz.value, plan: plan.value, sendEmail: mail.checked } }).then(function (d) {
        secretBox(box, d.email, d.password, "Shown once. " + (d.emailed ? "The login details were also emailed." : "Send it to the client yourself."));
        email.value = ""; biz.value = ""; load("");
      }).catch(function (e) { if (e.status === 401) return loginView(); msg.textContent = e.message; }).then(function () { go.disabled = false; });
    });
    body.appendChild(form);
    body.appendChild(h("h2", { text: "All accounts" }));

    var current = "";
    function load(q) {
      current = q;
      api("/api/users?q=" + encodeURIComponent(q)).then(function (rows) {
        holder.textContent = "";
        holder.appendChild(table([
          { label: "Email", key: "email" }, { label: "Organization", key: "organization" }, { label: "Role", key: "role" },
          { label: "Plan", key: "plan" }, { label: "Status", key: "status" },
          { label: "Joined", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } },
          { label: "", key: "id", render: function (r) {
            return h("div", { "class": "row-actions" }, [
              h("button", { "class": "btn alt small", type: "button", text: "Reset password", onclick: function () {
                if (!confirm("Reset the password for " + r.email + "? They will be signed out everywhere.")) return;
                api("/api/accounts/reset-password", { method: "POST", body: { email: r.email } }).then(function (d) {
                  secretBox(box, d.email, d.password, "Shown once. Send it to the client yourself.");
                  window.scrollTo(0, 0);
                }).catch(fail);
              } }),
              h("button", { "class": "btn alt small", type: "button", text: "Delete account", onclick: function () {
                if (!confirm("Permanently delete " + r.organization + " (" + r.email + ")? This removes the organization and all its data -- websites, contacts, bookings, everything. This can't be undone.")) return;
                api("/api/accounts/" + r.organization_id, { method: "DELETE" }).then(function () { load(current); }).catch(fail);
              } })
            ]);
          } }
        ], rows, "No active accounts found."));
      }).catch(fail);
    }
    body.appendChild(searchBar("Search email or organization", load));
    body.appendChild(holder);
    load("");
  }

  // One or more {description, amountCents, recurring} line items, each independently monthly or
  // one-time -- shared by the Payment requests form and the Active Clients drawer's "Send a
  // payment request" section so both build the exact same request body.
  function itemsEditor() {
    var itemsHolder = h("div", { "class": "items-list" });
    var items = [];
    function renderRemoveButtons() {
      items.forEach(function (it) { it.row.querySelector("button").style.display = items.length > 1 ? "" : "none"; });
    }
    function addItem() {
      var descriptionInput = h("input", { type: "text", placeholder: "Lead Reev System", maxlength: "120", "aria-label": "What this item is for" });
      var amountInput = h("input", { type: "number", min: "1", step: "0.01", value: items.length ? "" : "167.00", "aria-label": "Amount in dollars" });
      var recurringBox = h("input", { type: "checkbox", checked: "" });
      recurringBox.checked = true;
      var removeBtn = h("button", { "class": "btn alt small", type: "button", text: "Remove", onclick: function () {
        items = items.filter(function (it) { return it.row !== row; });
        row.remove();
        renderRemoveButtons();
      } });
      var row = h("div", { "class": "row-actions item-row" }, [
        descriptionInput,
        h("span", { text: "$" }),
        amountInput,
        h("label", { "class": "check" }, [recurringBox, h("span", { text: "monthly" })]),
        removeBtn
      ]);
      itemsHolder.appendChild(row);
      items.push({ row: row, descriptionInput: descriptionInput, amountInput: amountInput, recurringBox: recurringBox });
      renderRemoveButtons();
    }
    addItem();
    var addItemBtn = h("button", { "class": "btn alt small", type: "button", text: "+ Add another item", onclick: addItem });
    function getLineItems() {
      var lineItems = [];
      for (var i = 0; i < items.length; i++) {
        var amountCents = Math.round(parseFloat(items[i].amountInput.value) * 100);
        if (!amountCents || amountCents < 100) return { error: "Enter an amount of at least $1.00 for every item." };
        lineItems.push({ description: items[i].descriptionInput.value, amountCents: amountCents, recurring: items[i].recurringBox.checked });
      }
      return { items: lineItems };
    }
    return { itemsHolder: itemsHolder, addItemBtn: addItemBtn, getLineItems: getLineItems };
  }

  // ---- payment requests: pick a client, send a Paddle payment link by email, see the send log ----
  function paymentsView() {
    var holder = h("div");
    body.appendChild(holder);

    function render(orgs) {
      holder.textContent = "";
      var msg = h("div", { "class": "err", role: "alert" });
      var options = orgs.length
        ? orgs.map(function (o) { return { value: o.id, label: o.name + (o.paymentStatus === "active" ? " — already paying" : "") }; })
        : [{ value: "", label: "No CRM clients yet" }];
      var orgSel = Dropdown(options, options[0].value, "Client");
      var emailInput = h("input", { type: "email", placeholder: "client@business.com", value: (orgs[0] && orgs[0].owner_email) || "" });
      orgSel.addEventListener("change", function () {
        var o = orgs.filter(function (x) { return x.id === orgSel.value; })[0];
        emailInput.value = (o && o.owner_email) || "";
      });
      var editor = itemsEditor();

      var go = h("button", { "class": "btn", type: "button", text: "Send payment request", onclick: function () {
        if (!orgSel.value) { msg.textContent = "Pick a client first."; return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value)) { msg.textContent = "Enter a valid email."; return; }
        var res = editor.getLineItems();
        if (res.error) { msg.textContent = res.error; return; }
        var o = orgs.filter(function (x) { return x.id === orgSel.value; })[0];
        msg.classList.remove("ok"); msg.textContent = ""; go.disabled = true;
        api("/api/payments/requests", { method: "POST", body: { organizationId: o.id, organizationName: o.name, email: emailInput.value, items: res.items } })
          .then(function (d) {
            msg.classList.add("ok");
            msg.textContent = d.emailed ? "Sent. The payment link was emailed to the client." : "Payment link created, but the email could not be sent — copy it from the history below.";
            loadHist("");
          })
          .catch(function (e) { msg.classList.remove("ok"); msg.textContent = e.message; })
          .then(function () { go.disabled = false; });
      } });
      holder.appendChild(h("div", { "class": "card" }, [
        h("h2", { text: "Send a payment request" }),
        h("div", { "class": "form" }, [
          h("div", {}, [h("label", { text: "Client" }), orgSel]),
          h("div", {}, [h("label", { text: "Email" }), emailInput])
        ]),
        h("label", { text: "What's this for?" }),
        editor.itemsHolder,
        editor.addItemBtn,
        go, msg
      ]));

      holder.appendChild(h("h2", { text: "History" }));
      var histHolder = h("div");
      var STATUS_LABEL = { sent: "pending", paid: "paid", failed: "failed", canceled: "canceled" };
      var STATUS_TAG = { paid: "c-green", failed: "c-red", canceled: "c-gray" };
      var currentQuery = "";
      function loadHist(q) {
        currentQuery = q;
        api("/api/payments/requests" + (q ? "?q=" + encodeURIComponent(q) : "")).then(function (rows) {
          histHolder.textContent = "";
          histHolder.appendChild(table([
            { label: "Client", key: "organization_name" },
            { label: "Email", key: "email" },
            { label: "For", key: "description", render: function (r) {
              return h("span", { "class": "cell-sub", text: r.description || "Lead Reev System" });
            } },
            { label: "Amount", key: "amount_cents", render: function (r) { return h("span", { text: "$" + (r.amount_cents / 100).toFixed(2) }); } },
            { label: "Billing", key: "recurring", render: function (r) {
              if (r.items && r.items.length > 1) {
                var anyRecurring = r.items.some(function (it) { return it.recurring; });
                var allRecurring = r.items.every(function (it) { return it.recurring; });
                return h("span", { text: allRecurring ? "Monthly" : anyRecurring ? "Mixed" : "One-time" });
              }
              return h("span", { text: r.recurring ? "Monthly" : "One-time" });
            } },
            { label: "Status", key: "status", render: function (r) {
              return h("span", { "class": "tag " + (STATUS_TAG[r.status] || "c-yellow"), text: STATUS_LABEL[r.status] || r.status });
            } },
            { label: "Sent", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } },
            { label: "", key: "id", render: function (r) {
              var actions = [];
              if (r.status === "sent") {
                actions.push(h("button", { "class": "btn alt small", type: "button", text: "Mark paid", onclick: function () {
                  api("/api/payments/requests/" + r.id + "/mark-paid", { method: "POST" }).then(function () { loadHist(currentQuery); }).catch(function (e) { alert(e.message); });
                } }));
                actions.push(h("button", { "class": "btn alt small", type: "button", text: "Cancel", onclick: function () {
                  if (!confirm("Cancel the payment request to " + r.organization_name + "?")) return;
                  api("/api/payments/requests/" + r.id + "/cancel", { method: "POST" }).then(function () { loadHist(currentQuery); }).catch(function (e) { alert(e.message); });
                } }));
              }
              actions.push(h("button", { "class": "btn alt small", type: "button", text: "Delete", onclick: function () {
                if (!confirm("Delete this payment request record? This can't be undone.")) return;
                api("/api/payments/requests/" + r.id, { method: "DELETE" }).then(function () { loadHist(currentQuery); }).catch(function (e) { alert(e.message); });
              } }));
              return h("div", { "class": "row-actions" }, actions);
            } }
          ], rows, "No payment requests sent yet."));
        }).catch(fail);
      }
      holder.appendChild(searchBar("Search client or email", loadHist));
      holder.appendChild(histHolder);
      loadHist("");
      // Picks up a webhook-driven status change (e.g. a client paying) without a manual reload.
      pollTimer = setInterval(function () { loadHist(currentQuery); }, 5000);
    }
    api("/api/payments/organizations").then(render).catch(fail);
  }

  // ---- active clients: every organization with its CRM/payment status at a glance ----
  var PAY_TAG = { active: "c-green", paid: "c-green", sent: "c-yellow", failed: "c-red", none: "c-gray" };
  var PAY_LABEL = { active: "active", paid: "paid", sent: "pending", failed: "failed", none: "none" };
  function clientsView() {
    var holder = h("div");
    body.appendChild(holder);
    // Drawer lives outside holder so a poll-driven re-render (every 5s, below) doesn't yank it
    // closed under the user while they're reading it.
    var clientDrawerHost = h("div");
    body.appendChild(clientDrawerHost);
    function closeClientDrawer() { clientDrawerHost.textContent = ""; document.removeEventListener("keydown", onClientDrawerEsc); }
    function onClientDrawerEsc(ev) { if (ev.key === "Escape") closeClientDrawer(); }
    function nextPaymentText(r) {
      if (r.paymentStatus === "active") return r.nextPaymentAt ? fmt(r.nextPaymentAt) : "Not billed through Paddle yet";
      if (r.paymentStatus === "failed") return "Payment failed — Paddle is retrying" + (r.nextPaymentAt ? " (was due " + fmt(r.nextPaymentAt) + ")" : "");
      return "No active subscription";
    }
    function toLocalInputValue(ms) {
      var d = new Date(ms);
      var pad = function (n) { return String(n).padStart(2, "0"); };
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }
    function openClientDrawer(r) {
      closeClientDrawer();
      var row = function (label, value) { return h("div", { "class": "field-row" }, [h("div", { "class": "muted", text: label }), h("div", { text: value })]); };

      // -- edit next payment --
      var nextValueEl = h("div", { text: nextPaymentText(r) });
      var nextMsg = h("div", { "class": "err", role: "alert" });
      var nextInput = h("input", { type: "datetime-local", value: r.nextPaymentAt ? toLocalInputValue(r.nextPaymentAt) : "" });
      var nextSave = h("button", { "class": "btn alt small", type: "button", text: "Save", onclick: function () {
        if (!nextInput.value) { nextMsg.textContent = "Pick a date first."; return; }
        var ms = new Date(nextInput.value).getTime();
        if (!Number.isFinite(ms)) { nextMsg.textContent = "Enter a valid date."; return; }
        nextMsg.classList.remove("ok"); nextMsg.textContent = ""; nextSave.disabled = true;
        api("/api/payments/clients/" + r.id + "/next-payment", { method: "PATCH", body: { nextPaymentAt: ms } })
          .then(function () {
            r.nextPaymentAt = ms; r.nextPaymentIsOverride = true;
            nextValueEl.textContent = nextPaymentText(r);
            nextClear.style.display = "";
            nextMsg.classList.add("ok"); nextMsg.textContent = "Saved.";
            load();
          })
          .catch(function (e) { nextMsg.textContent = e.message; })
          .then(function () { nextSave.disabled = false; });
      } });
      var nextClear = h("button", { "class": "btn alt small", type: "button", text: "Clear override", onclick: function () {
        nextMsg.classList.remove("ok"); nextMsg.textContent = ""; nextClear.disabled = true;
        api("/api/payments/clients/" + r.id + "/next-payment", { method: "PATCH", body: { nextPaymentAt: null } })
          .then(function () {
            r.nextPaymentIsOverride = false;
            nextValueEl.textContent = nextPaymentText(r);
            nextClear.style.display = "none";
            nextMsg.classList.add("ok"); nextMsg.textContent = "Cleared — back to Paddle's own value, if any.";
            load();
          })
          .catch(function (e) { nextMsg.textContent = e.message; })
          .then(function () { nextClear.disabled = false; });
      } });
      if (!r.nextPaymentIsOverride) nextClear.style.display = "none";

      // -- send a payment request, same line items as the Payment requests tab --
      var editor = itemsEditor();
      var sendEmail = h("input", { type: "email", placeholder: "client@business.com", value: r.owner_email || "" });
      var sendMsg = h("div", { "class": "err", role: "alert" });
      var sendBtn = h("button", { "class": "btn", type: "button", text: "Send payment request", onclick: function () {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sendEmail.value)) { sendMsg.textContent = "Enter a valid email."; return; }
        var res = editor.getLineItems();
        if (res.error) { sendMsg.textContent = res.error; return; }
        sendMsg.classList.remove("ok"); sendMsg.textContent = ""; sendBtn.disabled = true;
        api("/api/payments/requests", { method: "POST", body: { organizationId: r.id, organizationName: r.name, email: sendEmail.value, items: res.items } })
          .then(function (d) {
            sendMsg.classList.add("ok");
            sendMsg.textContent = d.emailed ? "Sent. The payment link was emailed to the client." : "Payment link created, but the email could not be sent.";
            load();
          })
          .catch(function (e) { sendMsg.classList.remove("ok"); sendMsg.textContent = e.message; })
          .then(function () { sendBtn.disabled = false; });
      } });

      clientDrawerHost.appendChild(h("div", { "class": "shade", onclick: closeClientDrawer }));
      clientDrawerHost.appendChild(h("aside", { "class": "drawer", role: "dialog", "aria-label": "Client" }, [
        h("div", { "class": "row" }, [h("h1", { text: r.name }), h("span", { "class": "spacer" }), h("button", { "class": "btn alt small", type: "button", text: "Close", onclick: closeClientDrawer })]),
        h("div", { "class": "field-row" }, [
          h("div", { "class": "muted", text: "Next payment" }),
          nextValueEl,
          h("div", { "class": "row-actions" }, [nextInput, nextSave, nextClear]),
          nextMsg
        ]),
        row("Owner email", r.owner_email || "—"),
        row("Plan", r.plan),
        row("Payment status", PAY_LABEL[r.paymentStatus] || r.paymentStatus),
        row("In CRM", r.inCrm ? "yes" : "no"),
        row("Websites", r.websites),
        row("Contacts", r.contacts),
        row("Last payment request", r.lastRequestAt ? fmt(r.lastRequestAt) : "—"),
        row("Joined", fmt(r.created_at)),
        h("h2", { text: "Send a payment request" }),
        h("div", {}, [h("label", { text: "Email" }), sendEmail]),
        h("div", { "class": "gap" }),
        h("label", { text: "What's this for?" }),
        editor.itemsHolder,
        editor.addItemBtn,
        h("div", { "class": "gap" }),
        sendBtn, sendMsg
      ]));
      document.addEventListener("keydown", onClientDrawerEsc);
    }
    function load() {
      api("/api/payments/clients").then(function (rows) {
        holder.textContent = "";
        // "Active clients" means real paid engagement -- a live subscription or a billing
        // attempt that failed -- not just a CRM lead who was never billed at all. A failed
        // payment stays visible here (not hidden) since staff need to see and chase it.
        var engaged = rows.filter(function (r) { return r.paymentStatus === "active" || r.paymentStatus === "failed"; });
        holder.appendChild(table([
          { label: "Client", key: "name" },
          { label: "Owner email", key: "owner_email" },
          { label: "Plan", key: "plan" },
          { label: "Payment", key: "paymentStatus", render: function (r) { return h("span", { "class": "tag " + (PAY_TAG[r.paymentStatus] || "c-gray"), text: PAY_LABEL[r.paymentStatus] || r.paymentStatus }); } },
          { label: "Next payment", key: "nextPaymentAt", render: function (r) { return h("span", { "class": "cell-sub", text: nextPaymentText(r) }); } },
          { label: "In CRM", key: "inCrm", render: function (r) { return h("span", { "class": "tag " + (r.inCrm ? "c-green" : "c-gray"), text: r.inCrm ? "yes" : "no" }); } },
          { label: "Websites", key: "websites" },
          { label: "Contacts", key: "contacts" },
          { label: "Joined", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } }
        ], engaged, "No active or failed clients yet.", openClientDrawer));
      }).catch(fail);
    }
    load();
    // Live status: a failed or recovered payment shows up here without a manual reload.
    pollTimer = setInterval(load, 5000);
  }

  function settingsView() {
    var msg = h("div", { "class": "err", role: "alert" });
    var cur = h("input", { type: "password", autocomplete: "current-password", required: "" });
    var nw = h("input", { type: "password", autocomplete: "new-password", required: "", minlength: "12" });
    var again = h("input", { type: "password", autocomplete: "new-password", required: "", minlength: "12" });
    var go = h("button", { "class": "btn", type: "submit", text: "Change password" });
    var form = h("form", { "class": "card narrow" }, [
      h("h2", { text: "Change your admin password" }),
      h("label", { text: "Current password" }), cur,
      h("label", { text: "New password (at least 12 characters)" }), nw,
      h("label", { text: "New password again" }), again,
      h("div", { "class": "gap" }), go, msg
    ]);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); msg.classList.remove("ok"); msg.textContent = "";
      if (nw.value !== again.value) { msg.textContent = "The new passwords do not match."; return; }
      go.disabled = true;
      api("/api/password", { method: "POST", body: { current: cur.value, next: nw.value } }).then(function () {
        msg.classList.add("ok"); msg.textContent = "Password changed. Other devices were signed out.";
        cur.value = ""; nw.value = ""; again.value = "";
      }).catch(function (e) { if (e.status === 401 && e.message === "Not signed in.") return loginView(); msg.textContent = e.message; }).then(function () { go.disabled = false; });
    });
    body.appendChild(form);
  }

  function loginsView() {
    api("/api/logins").then(function (rows) {
      body.appendChild(h("h2", { text: "Sign-in attempts" }));
      body.appendChild(h("div", { "class": "gap" }));
      body.appendChild(table([
        { label: "When", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } },
        { label: "Email", key: "email" }, { label: "Event", key: "event" }, { label: "IP", key: "ip" }
      ], rows, "No events yet."));
      api("/api/audit").then(function (acts) {
        body.appendChild(h("h2", { text: "Admin actions" }));
        body.appendChild(table([
          { label: "When", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } },
          { label: "Admin", key: "admin_email" }, { label: "Action", key: "action" }, { label: "Target", key: "target" }
        ], acts, "Nothing yet."));
      });
    }).catch(fail);
  }

  // ---- CRM: pipeline board, list, contact drawer, stages and tags ----
  var crm = { view: "board", q: "", tag: "", stages: [], tags: [], contacts: [] };
  var FIELD_NAMES = ["Company", "Job title", "Website", "Industry", "Location", "Deal value"];
  var COLORS = ["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"];
  var crmHost, drawerHost;

  function tagChip(tg) { return h("span", { "class": "tag c-" + tg.color, text: tg.name }); }
  function tagsOf(contact) { return contact.tagIds.map(function (id) { return crm.tags.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean); }
  // Moves the card in the UI immediately (no waiting on the network), then saves; rolls the
  // local state back and re-renders if the save fails. loadCrm() still follows on success to
  // pick up anything else that changed (counts, a stage renamed elsewhere, etc).
  function moveTo(contact, stageId) {
    if (contact.stageId === stageId) return;
    var prevStageId = contact.stageId;
    contact.stageId = stageId;
    renderCrm();
    var moved = document.querySelector('.cardx[data-id="' + contact.id + '"]');
    if (moved) { moved.classList.add("dropped"); setTimeout(function () { moved.classList.remove("dropped"); }, 200); }
    api("/api/crm/contacts/" + contact.id, { method: "PATCH", body: { stageId: stageId } })
      .then(loadCrm)
      .catch(function (e) { contact.stageId = prevStageId; renderCrm(); alert(e.message); });
  }

  function loadCrm() {
    var qs = "?q=" + encodeURIComponent(crm.q) + (crm.tag ? "&tag=" + encodeURIComponent(crm.tag) : "");
    Promise.all([api("/api/crm/stages"), api("/api/crm/tags"), api("/api/crm/contacts" + qs)]).then(function (r) {
      crm.stages = r[0]; crm.tags = r[1]; crm.contacts = r[2];
      renderCrm();
    }).catch(fail);
  }

  function crmView() {
    crmHost = h("div"); drawerHost = h("div");
    body.appendChild(crmHost); body.appendChild(drawerHost);
    loadCrm();
  }

  function renderCrm() {
    crmHost.textContent = "";
    var t;
    var search = searchField({ placeholder: "Search name, phone, company", ariaLabel: "Search contacts", value: crm.q, onInput: function (v) { clearTimeout(t); t = setTimeout(function () { crm.q = v; loadCrm(); }, 250); } });
    var tagSel = Dropdown([{ value: "", label: "All tags" }].concat(crm.tags.map(function (x) { return { value: x.id, label: x.name }; })), crm.tag, "Filter by tag");
    tagSel.addEventListener("change", function () { crm.tag = tagSel.value; loadCrm(); });
    var seg = segmented([{ value: "board", label: "Board" }, { value: "list", label: "List" }], crm.view, function (v) { crm.view = v; renderCrm(); });
    var panel = h("div");
    var bar = h("div", { "class": "bar2" }, [
      seg, search, tagSel,
      h("button", { "class": "btn small", type: "button", text: "Add contact", onclick: function () { openDrawer(null); } }),
      h("button", { "class": "btn alt small", type: "button", text: "Pipeline", onclick: function () { stagesPanel(panel); } }),
      h("button", { "class": "btn alt small", type: "button", text: "Tags", onclick: function () { tagsPanel(panel); } }),
      h("button", { "class": "btn alt small", type: "button", text: "Export CSV", onclick: function () { location.href = "/api/crm/export.csv"; } }),
      importButton()
    ]);
    crmHost.appendChild(bar); crmHost.appendChild(panel);
    crmHost.appendChild(crm.view === "board" ? boardView() : listView());
  }

  function importButton() {
    var file = h("input", { type: "file", accept: ".csv,text/csv", hidden: "" });
    file.addEventListener("change", function () {
      var f = file.files[0]; if (!f) return;
      f.text().then(function (csv) { return api("/api/crm/import", { method: "POST", body: { csv: csv } }); })
        .then(function (d) { alert("Added " + d.added + " contacts. Skipped " + d.skipped + " (no name or already there)."); loadCrm(); })
        .catch(function (e) { alert(e.message); });
      file.value = "";
    });
    return h("span", {}, [file, h("button", { "class": "btn alt small", type: "button", text: "Import CSV", onclick: function () { file.click(); } })]);
  }

  // Same stage color cycle the app's CRM board/list uses, keyed by stage position (not identity),
  // so column N looks the same color in both places. Five fixed .sc0..sc4 classes, not an inline
  // background color, since this page's CSP blocks inline styles entirely.
  var STAGE_COLOR_COUNT = 5;
  function stageColorClass(stageId) {
    var i = crm.stages.findIndex(function (s) { return s.id === stageId; });
    return "sc" + (Math.max(0, i) % STAGE_COLOR_COUNT);
  }
  function stageName(stageId) {
    var s = crm.stages.filter(function (x) { return x.id === stageId; })[0];
    return s ? s.name : "-";
  }
  function stagePill(stageId) {
    return h("span", { text: stageName(stageId), "class": "stagepill " + stageColorClass(stageId) });
  }

  // Pointer-based drag (not native HTML5 drag-and-drop) so the card itself stays visible and
  // follows the cursor smoothly, with no native drag-ghost or "not allowed" cursor flicker --
  // same approach the app's own CRM board uses.
  var suppressCardClick = false;
  function stageColumnAt(x, y) {
    var el = document.elementFromPoint(x, y);
    var col = el && el.closest ? el.closest("[data-stage-id]") : null;
    return col;
  }
  function startCardDrag(ev, c, card) {
    if (ev.button !== 0) return;
    var rect = card.getBoundingClientRect();
    var sx = ev.clientX, sy = ev.clientY, dx = ev.clientX - rect.left, dy = ev.clientY - rect.top, w = rect.width;
    var started = false, ghost = null, overCol = null;

    function move(e) {
      if (!started) {
        if (Math.hypot(e.clientX - sx, e.clientY - sy) < 5) return;
        started = true;
        card.classList.add("dragging");
        document.body.classList.add("grabbing");
        ghost = card.cloneNode(true);
        ghost.className = "cardx ghostcard";
        document.body.appendChild(ghost);
      }
      // Neither a style="" attribute nor element.style is allowed under this page's CSP -- the
      // ghost's per-pixel position is instead a CSS rule rewritten into the nonce'd <style>
      // element created at startup, which the CSP does permit.
      dragStyleEl.textContent = ".ghostcard{width:" + w + "px;left:" + (e.clientX - dx) + "px;top:" + (e.clientY - dy) + "px}";
      var col = stageColumnAt(e.clientX, e.clientY);
      var stageId = col ? col.getAttribute("data-stage-id") : null;
      if (stageId !== overCol) {
        if (overCol) { var prev = document.querySelector('.col[data-stage-id="' + overCol + '"]'); if (prev) prev.classList.remove("over"); }
        if (col) col.classList.add("over");
        overCol = stageId;
      }
    }
    function up(e) {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.classList.remove("grabbing");
      card.classList.remove("dragging");
      if (ghost) ghost.remove();
      dragStyleEl.textContent = "";
      if (overCol) { var col = document.querySelector('.col[data-stage-id="' + overCol + '"]'); if (col) col.classList.remove("over"); }
      if (!started) return;
      suppressCardClick = true;
      setTimeout(function () { suppressCardClick = false; }, 0);
      var target = stageColumnAt(e.clientX, e.clientY);
      if (target) moveTo(c, target.getAttribute("data-stage-id"));
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function contactCard(c) {
    var tags = tagsOf(c);
    var card = h("div", { "class": "cardx", tabindex: "0", role: "button", "data-id": c.id }, [
      avatar(c.name, 36),
      h("div", { "class": "minw0" }, [
        h("b", { text: c.name }),
        tags.length ? h("div", { "class": "chips" }, tags.map(tagChip)) : null,
        h("small", { text: "Active " + fmtShort(c.updatedAt) })
      ])
    ]);
    card.addEventListener("pointerdown", function (ev) { startCardDrag(ev, c, card); });
    card.addEventListener("click", function () { if (!suppressCardClick) openDrawer(c.id); });
    card.addEventListener("keydown", function (ev) { if (ev.key === "Enter") openDrawer(c.id); });
    return card;
  }

  function boardView() {
    var board = h("div", { "class": "board" });
    crm.stages.forEach(function (st) {
      var items = crm.contacts.filter(function (c) { return c.stageId === st.id; });
      var col = h("div", { "class": "col", "data-stage-id": st.id }, [h("h3", {}, [h("b", { text: st.name }), h("span", { text: String(items.length) })])]);
      items.forEach(function (c) { col.appendChild(contactCard(c)); });
      board.appendChild(col);
    });
    return board;
  }

  function listView() {
    var rows = crm.contacts;
    if (!rows.length) return h("div", { "class": "table" }, [h("div", { "class": "empty", text: "No contacts found." })]);
    return table([
      { label: "Lead", key: "name", render: function (c) {
        var tags = tagsOf(c);
        return h("button", { "class": "leadcell", type: "button", onclick: function () { openDrawer(c.id); } }, [
          avatar(c.name, 32),
          h("div", { "class": "minw0" }, [
            h("div", { "class": "namerow" }, [h("span", { text: c.name, "class": "leadname" })].concat(tags.map(tagChip))),
            h("div", { "class": "cell-sub" }, [h("span", { text: c.email || "-" })])
          ])
        ]);
      } },
      { label: "Stage", key: "stageId", render: function (c) { return stagePill(c.stageId); } },
      { label: "Source", key: "source", render: function (c) { return h("span", { text: dash(c.source) }); } },
      { label: "Last activity", key: "updatedAt", render: function (c) { return h("span", { text: fmtShort(c.updatedAt) }); } }
    ], rows, "No contacts found.");
  }

  // pipeline stages manager
  function stagesPanel(panel) {
    panel.textContent = "";
    var list = h("div", { "class": "stagelist" });
    function row(st, i) {
      var name = h("input", { value: st.name, maxlength: "40", "aria-label": "Stage name" });
      name.addEventListener("change", function () { api("/api/crm/stages/" + st.id, { method: "PATCH", body: { name: name.value } }).then(loadCrm).catch(fail); });
      function swap(d) {
        var ids = crm.stages.map(function (s) { return s.id; }); var j = i + d; if (j < 0 || j >= ids.length) return;
        var x = ids[i]; ids[i] = ids[j]; ids[j] = x;
        api("/api/crm/stages/order", { method: "POST", body: { ids: ids } }).then(loadCrm).catch(fail);
      }
      return h("div", { "class": "row" }, [name,
        h("button", { "class": "btn alt small", type: "button", text: "Up", onclick: function () { swap(-1); } }),
        h("button", { "class": "btn alt small", type: "button", text: "Down", onclick: function () { swap(1); } }),
        h("button", { "class": "btn alt small", type: "button", text: "Delete", onclick: function () {
          if (!confirm("Delete the stage " + st.name + "? Its contacts move to the first stage.")) return;
          api("/api/crm/stages/" + st.id, { method: "DELETE" }).then(loadCrm).catch(function (e) { alert(e.message); });
        } })]);
    }
    crm.stages.forEach(function (st, i) { list.appendChild(row(st, i)); });
    var nn = h("input", { placeholder: "New stage name", maxlength: "40" });
    var add = h("button", { "class": "btn small", type: "button", text: "Add stage", onclick: function () { api("/api/crm/stages", { method: "POST", body: { name: nn.value } }).then(loadCrm).catch(function (e) { alert(e.message); }); } });
    panel.appendChild(h("div", { "class": "card" }, [h("h2", { text: "Pipeline stages" }), list, h("div", { "class": "row" }, [nn, add]),
      h("button", { "class": "btn alt small", type: "button", text: "Close", onclick: function () { panel.textContent = ""; } })]));
  }

  // tags manager
  function tagsPanel(panel) {
    panel.textContent = "";
    var list = h("div");
    crm.tags.forEach(function (tg) {
      list.appendChild(h("div", { "class": "row" }, [h("span", { "class": "dot c-" + tg.color }), h("span", { text: tg.name }), h("span", { "class": "spacer" }),
        h("button", { "class": "btn alt small", type: "button", text: "Delete", onclick: function () {
          if (!confirm("Delete the tag " + tg.name + "?")) return;
          api("/api/crm/tags/" + tg.id, { method: "DELETE" }).then(loadCrm).catch(fail);
        } })]));
    });
    var nn = h("input", { placeholder: "New tag name", maxlength: "30" });
    var col = Dropdown(COLORS, COLORS[0], "Colour");
    var add = h("button", { "class": "btn small", type: "button", text: "Add tag", onclick: function () { api("/api/crm/tags", { method: "POST", body: { name: nn.value, color: col.value } }).then(loadCrm).catch(function (e) { alert(e.message); }); } });
    panel.appendChild(h("div", { "class": "card" }, [h("h2", { text: "Tags" }), list, h("div", { "class": "row" }, [nn, col, add]),
      h("button", { "class": "btn alt small", type: "button", text: "Close", onclick: function () { panel.textContent = ""; } })]));
  }

  // contact drawer (new contact when id is null)
  function onDrawerEsc(ev) { if (ev.key === "Escape") closeDrawer(); }
  function closeDrawer() { drawerHost.textContent = ""; document.removeEventListener("keydown", onDrawerEsc); }
  function openDrawer(id) {
    if (!id) return drawer(null);
    api("/api/crm/contacts/" + id).then(drawer).catch(fail);
  }
  function describe(ev) {
    var d = ev.data || {};
    if (ev.type === "created") return "Added" + (d.source ? " from " + d.source : "");
    if (ev.type === "stage_changed") return "Moved from " + (d.from || "-") + " to " + d.to;
    if (ev.type === "tag_added") return "Tag added: " + d.tag;
    if (ev.type === "tag_removed") return "Tag removed: " + d.tag;
    if (ev.type === "note_added") return "Note added";
    return ev.type;
  }
  function drawer(c) {
    closeDrawer();
    var isNew = !c;
    var inputs = {};
    function field(label, key, val, type) {
      var i = h("input", { type: type || "text", value: val || "", maxlength: "200" }); inputs[key] = i;
      return h("div", {}, [h("label", { text: label }), i]);
    }
    var stageSel = Dropdown(crm.stages.map(function (s) { return { value: s.id, label: s.name }; }), c ? c.stageId : (crm.stages[0] || {}).id, "Stage");
    var msg = h("div", { "class": "err", role: "alert" });
    var grid = h("div", { "class": "grid2" }, [
      field("Name", "name", c && c.name), field("Email", "email", c && c.email, "email"), field("Phone", "phone", c && c.phone), field("Source", "source", c && c.source)
    ].concat(FIELD_NAMES.map(function (k) { return field(k, "f:" + k, c && c.fields[k]); })));
    var save = h("button", { "class": "btn", type: "button", text: isNew ? "Add contact" : "Save changes", onclick: function () {
      var payload = { name: inputs.name.value, email: inputs.email.value, phone: inputs.phone.value, source: inputs.source.value, stageId: stageSel.value, fields: {} };
      FIELD_NAMES.forEach(function (k) { payload.fields[k] = inputs["f:" + k].value; });
      msg.textContent = "";
      api(isNew ? "/api/crm/contacts" : "/api/crm/contacts/" + c.id, { method: isNew ? "POST" : "PATCH", body: payload })
        .then(function () { closeDrawer(); loadCrm(); }).catch(function (e) { msg.textContent = e.message; });
    } });
    var kids = [
      h("div", { "class": "row" }, [h("h1", { text: isNew ? "New contact" : c.name }), h("span", { "class": "spacer" }), h("button", { "class": "btn alt small", type: "button", text: "Close", onclick: closeDrawer })]),
      h("label", { text: "Stage" }), stageSel, h("div", { "class": "gap" }), grid, h("div", { "class": "gap" }), save, msg
    ];
    if (!isNew) {
      var chips = h("div", { "class": "chips" }, tagsOf(c).map(function (tg) {
        return h("span", { "class": "tag c-" + tg.color }, [h("span", { text: tg.name + " " }), h("button", { type: "button", "aria-label": "Remove tag " + tg.name, text: "x", onclick: function () {
          api("/api/crm/contacts/" + c.id + "/tags/" + tg.id, { method: "DELETE" }).then(function () { openDrawer(c.id); loadCrm(); }).catch(fail);
        } })]);
      }));
      var free = crm.tags.filter(function (tg) { return c.tagIds.indexOf(tg.id) < 0; });
      var tagAdd = Dropdown([{ value: "", label: "Add a tag..." }].concat(free.map(function (tg) { return { value: tg.id, label: tg.name }; })), "", "Add a tag");
      tagAdd.addEventListener("change", function () {
        if (!tagAdd.value) return;
        api("/api/crm/contacts/" + c.id + "/tags", { method: "POST", body: { tagId: tagAdd.value } }).then(function () { openDrawer(c.id); loadCrm(); }).catch(fail);
      });
      var note = h("textarea", { placeholder: "Write a note", maxlength: "2000", "aria-label": "Note" });
      var addNote = h("button", { "class": "btn small", type: "button", text: "Add note", onclick: function () {
        api("/api/crm/contacts/" + c.id + "/notes", { method: "POST", body: { body: note.value } }).then(function () { openDrawer(c.id); }).catch(function (e) { alert(e.message); });
      } });
      kids.push(h("h2", { text: "Tags" }), chips, h("div", { "class": "gap" }), tagAdd,
        h("h2", { text: "Notes" }), note, h("div", { "class": "gap" }), addNote, h("div", { "class": "gap" }));
      c.notes.forEach(function (n) { kids.push(h("div", { "class": "note" }, [h("div", { text: n.body }), h("small", { text: n.created_by + " - " + fmt(n.created_at) })])); });
      kids.push(h("h2", { text: "Activity" }));
      c.timeline.forEach(function (ev) { kids.push(h("div", { "class": "tl" }, [h("div", { text: describe(ev) }), h("small", { text: fmt(ev.created_at) })])); });
      kids.push(h("div", { "class": "gap" }), h("button", { "class": "btn alt small", type: "button", text: "Delete contact", onclick: function () {
        if (!confirm("Delete " + c.name + " and all their notes?")) return;
        api("/api/crm/contacts/" + c.id, { method: "DELETE" }).then(function () { closeDrawer(); loadCrm(); }).catch(fail);
      } }));
    }
    drawerHost.appendChild(h("div", { "class": "shade", onclick: closeDrawer }));
    drawerHost.appendChild(h("aside", { "class": "drawer", role: "dialog", "aria-label": "Contact" }, kids));
    document.addEventListener("keydown", onDrawerEsc);
  }

  function start() {
    api("/api/me").then(function (d) {
      state.email = d.email;
      state.tab = tabForPath(location.pathname);
      shell();
    }).catch(loginView);
  }
  window.addEventListener("popstate", function () {
    if (!state.email) return; // not signed in yet -- no tabs to route to
    state.tab = tabForPath(location.pathname);
    shell();
  });
  start();
})();
</script>
</body>
</html>`;
