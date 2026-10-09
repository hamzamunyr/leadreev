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
.layout{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:100vh}
.side{background:var(--card);border-right:1px solid var(--line);padding:20px 14px;display:flex;flex-direction:column;gap:4px;position:sticky;top:0;height:100vh}
.brand{font-weight:600;font-size:17px;padding:4px 10px 16px}
.nav{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:10px 12px;border-radius:10px;border:0;background:transparent;cursor:pointer;color:var(--muted)}
.nav:hover{background:var(--bg)}
.nav[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.nav svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.spacer{flex:1}
.who{font-size:12px;color:var(--muted);padding:6px 10px;word-break:break-all}
.main{min-width:0}
@media(max-width:800px){.layout{grid-template-columns:1fr}.side{position:static;height:auto;flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid var(--line);align-items:center}.brand{padding:4px 8px;width:100%}.nav{width:auto;padding:8px 12px}.spacer,.who{display:none}}
.form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end;margin-bottom:12px}
.form label{margin:0 0 6px}
select{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
.check{display:flex;gap:8px;align-items:center;margin:0}
.check input{width:auto}
.secret{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:14px;border-radius:12px;border:1px dashed var(--line)}
.secret code{font:600 17px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.5px;user-select:all}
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
.narrow{max-width:460px}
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
          err.style.color = "inherit"; err.textContent = "A code was sent to your email. It lasts 10 minutes.";
        }).catch(function (e) { err.style.color = ""; err.textContent = e.message; }).then(function () { go.disabled = false; });
      } else {
        api("/api/verify-code", { method: "POST", body: { email: email.value, code: code.value } }).then(function () { start(); })
          .catch(function (e) { err.style.color = ""; err.textContent = e.message; go.disabled = false; });
      }
    });
    app.appendChild(h("div", { "class": "wrap" }, [h("div", { "class": "card login" }, [h("h1", { text: "Lead Reev Admin" }), h("div", { "class": "muted", text: "Staff only. Sign in with your admin email, password and email code." }), form])]));
    email.focus();
  }

  // ---- dashboard shell: sidebar + page ----
  var ICON = {
    overview: "M3 12l9-9 9 9M5 10v10h14V10",
    leads: "M4 6h16M4 12h16M4 18h10",
    accounts: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    logins: "M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z",
    settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
  };
  var tabs = [["overview", "Overview"], ["leads", "Free-site leads"], ["accounts", "Accounts"], ["logins", "Security log"], ["settings", "My password"]];
  var body;
  function icon(name) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(ns, "path"); path.setAttribute("d", ICON[name]); svg.appendChild(path);
    return svg;
  }
  function shell() {
    clear();
    var side = h("nav", { "class": "side", "aria-label": "Admin" }, [h("div", { "class": "brand", text: "Lead Reev Admin" })]);
    tabs.forEach(function (t) {
      side.appendChild(h("button", { "class": "nav", type: "button", "aria-pressed": String(state.tab === t[0]), onclick: function () { state.tab = t[0]; shell(); } }, [icon(t[0]), h("span", { text: t[1] })]));
    });
    side.appendChild(h("div", { "class": "spacer" }));
    side.appendChild(h("div", { "class": "who", text: state.email }));
    side.appendChild(h("button", { "class": "nav", type: "button", onclick: function () { api("/api/logout", { method: "POST" }).then(loginView); } }, [h("span", { text: "Sign out" })]));
    body = h("div", { "class": "wrap" }, [h("h1", { text: tabs.filter(function (t) { return t[0] === state.tab; })[0][1] }), h("div", { "class": "gap" })]);
    app.appendChild(h("div", { "class": "layout" }, [side, h("main", { "class": "main" }, [body])]));
    ({ overview: overviewView, leads: leadsView, accounts: accountsView, logins: loginsView, settings: settingsView })[state.tab]();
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
    var plan = h("select", {}, [h("option", { value: "free", text: "Free plan" }), h("option", { value: "pro", text: "Pro plan" }), h("option", { value: "growth", text: "Growth plan" })]);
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

    function load(q) {
      api("/api/users?q=" + encodeURIComponent(q)).then(function (rows) {
        holder.textContent = "";
        holder.appendChild(table([
          { label: "Email", key: "email" }, { label: "Organization", key: "organization" }, { label: "Role", key: "role" },
          { label: "Plan", key: "plan" }, { label: "Status", key: "status" },
          { label: "Joined", key: "created_at", render: function (r) { return h("span", { text: fmt(r.created_at) }); } },
          { label: "", key: "id", render: function (r) {
            return h("button", { "class": "btn alt small", type: "button", text: "Reset password", onclick: function () {
              if (!confirm("Reset the password for " + r.email + "? They will be signed out everywhere.")) return;
              api("/api/accounts/reset-password", { method: "POST", body: { email: r.email } }).then(function (d) {
                secretBox(box, d.email, d.password, "Shown once. Send it to the client yourself.");
                window.scrollTo(0, 0);
              }).catch(fail);
            } });
          } }
        ], rows, "No accounts found."));
      }).catch(fail);
    }
    body.appendChild(searchBar("Search email or organization", load));
    body.appendChild(holder);
    load("");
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
      ev.preventDefault(); msg.style.color = ""; msg.textContent = "";
      if (nw.value !== again.value) { msg.textContent = "The new passwords do not match."; return; }
      go.disabled = true;
      api("/api/password", { method: "POST", body: { current: cur.value, next: nw.value } }).then(function () {
        msg.style.color = "inherit"; msg.textContent = "Password changed. Other devices were signed out.";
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

  function start() {
    api("/api/me").then(function (d) { state.email = d.email; shell(); }).catch(loginView);
  }
  start();
})();
</script>
</body>
</html>`;
