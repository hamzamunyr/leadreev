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
:root{--bg:#f8f8f8;--card:#fff;--ink:#000;--muted:#666;--line:rgba(0,0,0,.1)}
@media(prefers-color-scheme:dark){:root{--bg:#0e0e0e;--card:#181818;--ink:#f5f5f5;--muted:#9a9a9a;--line:rgba(255,255,255,.12)}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
button,input{font:inherit;color:inherit}
.wrap{max-width:1100px;margin:0 auto;padding:20px 16px 60px}
.card{background:var(--card);border-radius:16px;padding:20px}
.login{max-width:380px;margin:12vh auto 0}
h1{font-size:22px;margin:0 0 6px;font-weight:600}
.muted{color:var(--muted)}
label{display:block;margin:16px 0 6px;font-size:14px}
input{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:transparent}
.btn{display:inline-block;padding:10px 16px;border-radius:10px;border:0;background:var(--ink);color:var(--bg);cursor:pointer;font-weight:500}
.btn.alt{background:transparent;color:var(--ink);border:1px solid var(--line)}
.btn.small{padding:6px 10px;font-size:13px}
.full{width:100%;margin-top:18px}
.err{color:#d33;margin-top:12px;min-height:1.4em;font-size:14px}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tab{padding:8px 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);cursor:pointer}
.tab[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:18px}
.stat{background:var(--card);border-radius:14px;padding:16px}
.stat b{display:block;font-size:28px;font-weight:600;line-height:1.2}
.stat span{color:var(--muted);font-size:13px}
.bar{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
.bar input{max-width:320px}
.table{overflow-x:auto;background:var(--card);border-radius:14px}
table{width:100%;border-collapse:collapse;white-space:nowrap}
th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line);font-size:14px}
th{color:var(--muted);font-weight:500}
tr:last-child td{border-bottom:0}
h2{font-size:17px;margin:22px 0 10px;font-weight:600}
.empty{padding:22px;color:var(--muted)}
.gap{height:10px}
[hidden]{display:none!important}
</style>
</head>
<body>
<div id="app"></div>
<script nonce="${nonce}">
(function () {
  var app = document.getElementById("app");
  var state = { email: "", tab: "overview" };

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
  function dash(v) { return v === null || v === undefined ? "-" : String(v); }

  // ---- sign in ----
  function loginView() {
    clear();
    var err = h("div", { "class": "err", role: "alert" });
    var email = h("input", { type: "email", autocomplete: "username", required: "", placeholder: "you@example.com" });
    var code = h("input", { inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", placeholder: "6-digit code" });
    var step2 = h("div", { hidden: "" }, [h("label", { text: "Code from your email" }), code]);
    var go = h("button", { "class": "btn full", type: "submit", text: "Send code" });
    var form = h("form", {}, [h("label", { text: "Admin email" }), email, step2, go, err]);
    var sent = false;
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      err.textContent = "";
      go.disabled = true;
      if (!sent) {
        api("/api/request-code", { method: "POST", body: { email: email.value } }).then(function () {
          sent = true; step2.hidden = false; email.readOnly = true; go.textContent = "Sign in"; code.focus();
          err.style.color = "inherit"; err.textContent = "If this email is allowed, a code is on its way. It lasts 10 minutes.";
        }).catch(function (e) { err.style.color = ""; err.textContent = e.message; }).then(function () { go.disabled = false; });
      } else {
        api("/api/verify-code", { method: "POST", body: { email: email.value, code: code.value } }).then(function () { start(); })
          .catch(function (e) { err.style.color = ""; err.textContent = e.message; go.disabled = false; });
      }
    });
    app.appendChild(h("div", { "class": "wrap" }, [h("div", { "class": "card login" }, [h("h1", { text: "Lead Reev Admin" }), h("div", { "class": "muted", text: "Staff only. Sign in with your admin email." }), form])]));
    email.focus();
  }

  // ---- dashboard shell ----
  var tabs = [["overview", "Overview"], ["leads", "Free-site leads"], ["users", "Users"], ["logins", "Sign-ins"]];
  var body;
  function shell() {
    clear();
    var tabBar = h("div", { "class": "tabs" }, tabs.map(function (t) {
      return h("button", { "class": "tab", type: "button", "aria-pressed": String(state.tab === t[0]), text: t[1], onclick: function () { state.tab = t[0]; shell(); } });
    }));
    var out = h("button", { "class": "btn alt small", type: "button", text: "Sign out (" + state.email + ")", onclick: function () { api("/api/logout", { method: "POST" }).then(loginView); } });
    body = h("div");
    app.appendChild(h("div", { "class": "wrap" }, [h("div", { "class": "top" }, [h("h1", { text: "Lead Reev Admin" }), out]), h("div", { "class": "top" }, [tabBar]), body]));
    ({ overview: overviewView, leads: leadsView, users: usersView, logins: loginsView })[state.tab]();
  }
  function fail(e) { if (e.status === 401) return loginView(); body.appendChild(h("div", { "class": "empty", text: e.message })); }

  function table(cols, rows, emptyText) {
    if (!rows.length) return h("div", { "class": "table" }, [h("div", { "class": "empty", text: emptyText })]);
    return h("div", { "class": "table" }, [h("table", {}, [
      h("thead", {}, [h("tr", {}, cols.map(function (c) { return h("th", { text: c.label }); }))]),
      h("tbody", {}, rows.map(function (r) { return h("tr", {}, cols.map(function (c) { var cell = c.render ? c.render(r) : null; return h("td", cell ? {} : { text: dash(r[c.key]) }, cell ? [cell] : []); })); }))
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
    var q = h("input", { type: "search", placeholder: placeholder, "aria-label": placeholder });
    var t;
    q.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { onSearch(q.value); }, 250); });
    return h("div", { "class": "bar" }, [q].concat(extra || []));
  }

  function leadsView() {
    var holder = h("div");
    var current = "";
    function load(q) {
      current = q;
      api("/api/leads?q=" + encodeURIComponent(q)).then(function (rows) {
        holder.textContent = "";
        var cols = leadCols.concat([{ label: "", key: "id", render: function (r) {
          return h("button", { "class": "btn alt small", type: "button", text: "Delete", onclick: function () {
            if (!confirm("Delete the lead from " + r.name + "?")) return;
            api("/api/leads/" + r.id, { method: "DELETE" }).then(function () { load(current); }).catch(fail);
          } });
        } }]);
        holder.appendChild(table(cols, rows, "No leads found."));
      }).catch(fail);
    }
    var csv = h("button", { "class": "btn alt small", type: "button", text: "Download CSV", onclick: function () { location.href = "/api/leads.csv?q=" + encodeURIComponent(current); } });
    body.appendChild(searchBar("Search name, business, trade, city or phone", load, [csv]));
    body.appendChild(holder);
    load("");
  }

  function usersView() {
    var holder = h("div");
    function load(q) {
      api("/api/users?q=" + encodeURIComponent(q)).then(function (rows) {
        holder.textContent = "";
        holder.appendChild(table([
          { label: "Email", key: "email" }, { label: "Organization", key: "organization" }, { label: "Role", key: "role" },
          { label: "Plan", key: "plan" }, { label: "Status", key: "status" },
          { label: "Verified", key: "email_verified", render: function (r) { return h("span", { text: r.email_verified ? "Yes" : "No" }); } },
          { label: "Joined", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } }
        ], rows, "No users found."));
      }).catch(fail);
    }
    body.appendChild(searchBar("Search email or organization", load));
    body.appendChild(holder);
    load("");
  }

  function loginsView() {
    api("/api/logins").then(function (rows) {
      body.appendChild(h("div", { "class": "muted", text: "Latest 200 sign-in events. Blocked emails and wrong codes are listed too." }));
      body.appendChild(h("div", { "class": "gap" }));
      body.appendChild(table([
        { label: "When", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } },
        { label: "Email", key: "email" }, { label: "Event", key: "event" }, { label: "IP", key: "ip" }
      ], rows, "No events yet."));
    }).catch(fail);
  }

  function start() {
    api("/api/me").then(function (d) { state.email = d.email; shell(); }).catch(loginView);
  }
  start();
})();
</script>
</body>
</html>`;
