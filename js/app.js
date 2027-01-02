(() => {
"use strict";
const root = document.getElementById("root");
const dlg = document.getElementById("dialog");
const ringDlg = document.getElementById("ringing");

// ---------- small helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d || 1); };
const today = () => ymd(new Date());
const fmt = (s, o = { day: "numeric", month: "short", year: "numeric" }) => (s ? parse(s).toLocaleDateString("en-IN", o) : "");
const monthName = (m) => fmt(m + "-01", { month: "long", year: "numeric" });
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (m, n) => { const d = parse(m + "-01"); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 7); };
const weekStart = (s) => addDays(s, -((parse(s).getDay() + 6) % 7)); // Monday
const money = (n) => "£" + Number(n).toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const COLORS = ["#1d6fb8", "#b4531f", "#2f7d4f", "#8a3d8f", "#a67c00", "#b02a4c"];
const time12 = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`; };
const by = (k) => (a, b) => String(a[k] ?? "").localeCompare(String(b[k] ?? ""));
const S = window.Store;

let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.className = "show";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ""), 3500);
}
const problem = (e) => toast(/fetch|network/i.test(e.message) ? "No internet connection. Your change was not saved." : e.message);

// ---------- login and sign up ----------
let pendingEmail = "";
let resendAt = 0;

function authPage(view) {
  const field = (label, name, type, extra = "") =>
    `<label class="field"><span>${label}</span><input name="${name}" type="${type}" required ${extra}></label>`;
  const google = `<div class="or"><span>or</span></div>
    <button type="button" class="btn wide" data-act="google">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.7-.4-3.9H24v7.3h12c-.2 2-1.5 5-4.4 7l6.8 5.300C42.500 36.400 45 31 45 24.500z"/><path fill="#34A853" d="M24 46c6 0 11-2 14.600-5.300l-7-5.400c-1.800 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.500-9.100l-7.200 5.500C8 41 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.500 28.400A13.600 13.600 0 0 1 10.800 24c0-1.500.3-3 .7-4.400l-7.200-5.600A22 22 0 0 0 2 24c0 3.600.9 6.900 2.300 10z"/><path fill="#EA4335" d="M24 10.500c4.100 0 6.900 1.800 8.500 3.300l6.200-6.100C34.900 4.200 30 2 24 2 15.400 2 8 7 4.300 14l7.200 5.600c1.800-5.300 6.700-9.100 12.500-9.100z"/></svg>
      Continue with Google</button>`;
  const views = {
    login: `<h1>Log in</h1>
      <form data-form="login">
        ${field("Gmail address", "email", "email", 'autocomplete="email"')}
        ${field("Password", "password", "password", 'autocomplete="current-password"')}
        <button type="button" class="link right" data-go="forgot">Forgot password?</button>
        <p class="error" role="alert"></p>
        <button class="btn primary wide">Log in</button>
      </form>${google}
      <p class="switch">New here? <button class="link" data-go="signup">Create an account</button></p>`,
    signup: `<h1>Create account</h1>
      <form data-form="signup">
        ${field("Your name", "name", "text", 'autocomplete="name"')}
        ${field("Gmail address", "email", "email", 'autocomplete="email" placeholder="name@gmail.com"')}
        ${field("Password (at least 8 characters)", "password", "password", 'minlength="8" autocomplete="new-password"')}
        ${field("Repeat password", "again", "password", 'minlength="8" autocomplete="new-password"')}
        <p class="error" role="alert"></p>
        <button class="btn primary wide">Send verification code</button>
      </form>${google}
      <p class="switch">Already have an account? <button class="link" data-go="login">Log in</button></p>`,
    verify: `<h1>Check your Gmail</h1>
      <p>We sent a code to <strong>${esc(pendingEmail)}</strong>. Look in Spam if it is not in your inbox.</p>
      <form data-form="verify">
        ${field("Verification code", "code", "text", 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,8}" maxlength="8" class="code"')}
        <p class="error" role="alert"></p>
        <button class="btn primary wide">Verify and continue</button>
      </form>
      <p class="switch"><button class="link" data-act="resend">Send the code again</button> or <button class="link" data-go="signup">change email</button></p>`,
    forgot: `<h1>Reset password</h1>
      <p>Enter your Gmail address and we will send you a code.</p>
      <form data-form="forgot">
        ${field("Gmail address", "email", "email", 'autocomplete="email"')}
        <p class="error" role="alert"></p>
        <button class="btn primary wide">Send code</button>
      </form>
      <p class="switch"><button class="link" data-go="login">Back to log in</button></p>`,
    reset: `<h1>Set a new password</h1>
      <p>Enter the code sent to <strong>${esc(pendingEmail)}</strong>.</p>
      <form data-form="reset">
        ${field("Code", "code", "text", 'inputmode="numeric" autocomplete="one-time-code" maxlength="8" class="code"')}
        ${field("New password", "password", "password", 'minlength="8" autocomplete="new-password"')}
        <p class="error" role="alert"></p>
        <button class="btn primary wide">Save new password</button>
      </form>
      <p class="switch"><button class="link" data-go="login">Back to log in</button></p>`
  };
  root.innerHTML = `<main class="auth"><div class="auth-box">
    <div class="brand"><img src="icons/icon-192.png" alt="">LifeSync</div>
    ${S.live ? "" : `<div class="notice">Login is not connected yet (see SETUP.md). You can look around in preview mode; data stays on this device only.
      <button class="btn wide" data-act="preview">Open preview</button></div>`}
    ${views[view]}
  </div></main>`;
}

async function authSubmit(form) {
  const f = Object.fromEntries(new FormData(form));
  const err = form.querySelector(".error");
  const btn = form.querySelector(".primary");
  err.textContent = "";
  if (!S.live) return (err.textContent = "Accounts are not connected yet. Follow SETUP.md, or open the preview above.");
  const email = (f.email || "").trim().toLowerCase();
  btn.disabled = true;
  try {
    const kind = form.dataset.form;
    if (kind === "login") { await S.logIn(email, f.password); await enter(); }
    if (kind === "signup") {
      if (!/@gmail\.com$/.test(email)) throw new Error("Use a Gmail address ending in @gmail.com.");
      if (f.password !== f.again) throw new Error("The two passwords do not match.");
      const res = await S.signUp(f.name.trim(), email, f.password);
      if (res.session) throw new Error("Email confirmation is switched off in Supabase. Turn it on (SETUP.md, step 3).");
      pendingEmail = email; resendAt = Date.now() + 60000; authPage("verify");
    }
    if (kind === "verify") { await S.verifySignUp(pendingEmail, f.code.trim()); await enter(); }
    if (kind === "forgot") { await S.sendReset(email); pendingEmail = email; authPage("reset"); }
    if (kind === "reset") {
      // keep the app from opening until the new password is saved
      if (!form.dataset.verified) { await S.verifyReset(pendingEmail, f.code.trim()); form.dataset.verified = "1"; form.code.readOnly = true; }
      await S.setPassword(f.password); await S.currentUser(); toast("Password changed"); await enter();
    }
  } catch (e) {
    if (/not confirmed/i.test(e.message)) {
      pendingEmail = email;
      await S.resendSignUp(email).catch(() => {});
      authPage("verify");
    } else {
      err.textContent = /fetch|network|load failed/i.test(e.message) ? "Could not connect. Switch between Wi-Fi and mobile data, then try again."
        : /expired|invalid.*token|token.*invalid/i.test(e.message) ? "That code is wrong or has expired. Check it or send a new one." : e.message;
    }
  } finally { btn.disabled = false; }
}

// ---------- the app ----------
const FOLDERS = [
  ["today", "Today"], ["calendar", "Calendar"], ["work", "Work and salary"], ["tasks", "Tasks"], ["payments", "Payments"],
  ["notes", "Notes"], ["alarms", "Alarms"], ["aims", "Aims"], ["projects", "Projects"]
];
const ICONS = {
  today: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
  calendar: '<path d="M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"/>',
  work: '<path d="M3 8h18v12H3zM9 8V4h6v4M3 13h18"/>',
  tasks: '<path d="m4 7 2 2 3-4M4 16l2 2 3-4M13 7h8M13 16h8"/>',
  notes: '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4"/>',
  alarms: '<path d="M12 7v6l4 2M5 3 2 6M19 3l3 3"/><circle cx="12" cy="13" r="8"/>',
  aims: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  projects: '<path d="M3 6h6l2 3h10v11H3z"/>',
  payments: '<path d="M3 6h18v13H3zM3 10h18M7 15h4"/>',
  more: '<path d="M4 6h16M4 12h16M4 18h16"/>'
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
const route = () => { const [page, arg] = location.hash.slice(1).split("/"); return { page: FOLDERS.some((f) => f[0] === page) || page === "account" ? page : "today", arg }; };

const state = { month: today().slice(0, 7), day: today(), period: "week", offset: 0, query: "" };

async function enter() {
  const shown = S.loadCached?.();
  if (shown) render();
  const fresh = S.load().then((ok) => {
    if (!S.user) return;
    if (!dlg.open) render();
    if (!ok && !shown) toast("Offline: showing your last saved copy.");
  });
  if (!shown) await fresh;
}

// The picture the person chose, else their Google picture, else their initial.
function face(name) {
  const src = S.get("profile")?.photo || S.user.user_metadata?.avatar_url;
  return src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : esc(name[0].toUpperCase());
}

// Cut to a square and shrink, so it is small enough to save with the account.
async function smallPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

function netNotice() {
  if (!S.live) return "";
  const n = S.pending();
  const waiting = n ? ` ${n} ${n === 1 ? "change is" : "changes are"} saved on this device and waiting to upload.` : "";
  if (!navigator.onLine) return `<div class="notice">You are offline. You can keep working.${waiting}</div>`;
  return n ? `<div class="notice">${waiting}</div>` : "";
}
function showNetState() { const el = document.getElementById("netstate"); if (el) el.innerHTML = netNotice(); }
S.onSync(showNetState);
addEventListener("offline", showNetState);
addEventListener("online", async () => { if (!S.user) return; await S.currentUser(); await S.load(); if (!dlg.open) render(); });
setInterval(async () => { if (S.user && S.pending()) { await S.sync(); showNetState(); } }, 20000);

function shell(title, action, body) {
  const { page } = route();
  const link = ([k, label]) => `<a href="#${k}" ${k === page ? 'aria-current="page"' : ""}>${icon(k)}<span>${label}</span></a>`;
  const u = S.user;
  const name = u.user_metadata?.full_name || u.email;
  root.innerHTML = `<div class="app">
    <nav class="side"><div class="brand"><img src="icons/icon-192.png" alt="">LifeSync</div>
      ${FOLDERS.map(link).join("")}
      <a href="#account" class="who" ${page === "account" ? 'aria-current="page"' : ""}><b>${face(name)}</b><span>${esc(name)}</span></a>
    </nav>
    <main><header><h1>${title}</h1><div class="actions">${action || ""}<a class="avatar" href="#account" aria-label="Account">${face(name)}</a></div></header>
      <div id="netstate">${netNotice()}</div>
      ${S.live ? "" : '<div class="notice">Preview mode: saved on this device only, and lost if the app is deleted.</div>'}
      ${body}</main>
    <nav class="tabs">${FOLDERS.slice(0, 4).map(([k, l]) => link([k, k === "work" ? "Work" : l])).join("")}
      <button data-act="more">${icon("more")}<span>More</span></button></nav>
  </div>`;
}
const addBtn = (act, label) => `<button class="btn primary" data-act="${act}">${label}</button>`;
const empty = (text) => `<p class="empty">${text}</p>`;
const del = (id) => `<button class="link danger" data-act="delete" data-id="${esc(id)}">Delete</button>`;
const edit = (act, id) => `<button class="link" data-act="${act}" data-id="${esc(id)}">Edit</button>`;

function render() {
  if (!S.user) return authPage("login");
  const { page, arg } = route();
  pages[page](arg);
}

// ---------- shared rows ----------
function taskRow(t, extra = true) {
  const p = t.project && S.get(t.project);
  return `<li class="row ${t.done ? "done" : ""}">
    <input type="checkbox" data-toggle="${t.id}" ${t.done ? "checked" : ""} aria-label="Done: ${esc(t.title)}">
    <div class="grow"><div class="title">${esc(t.title)}</div>${p ? `<small>${esc(p.name)}</small>` : ""}</div>
    ${extra ? edit("task", t.id) + del(t.id) : ""}</li>`;
}
const companies = () => S.list("company").sort(by("name"));
const workdays = () => S.list("workday");
const isActive = (c, d) => (!c.start || c.start <= d) && (!c.end || c.end >= d);
const worked = (cid, d) => Boolean(S.get(`workday:${cid}:${d}`));

function attendance(date) {
  const list = companies().filter((c) => isActive(c, date) || worked(c.id, date));
  if (!list.length) return empty('No companies for this date. <a href="#work">Add your companies</a>.');
  return `<ul class="list">${list.map((c) => {
    const w = S.get(`workday:${c.id}:${date}`);
    return `<li class="row">
    <input type="checkbox" id="w${c.id}" data-work="${c.id}" data-date="${date}" ${w ? "checked" : ""}>
    <i class="dot" style="background:${esc(c.color)}"></i><div class="grow"><label for="w${c.id}">${esc(c.name)}</label>
    ${workText(w) ? `<small>${esc(workText(w))}</small>` : ""}${w?.note ? `<small class="pre">${esc(w.note)}</small>` : ""}</div>
    <button class="link" data-act="worktime" data-company="${c.id}" data-date="${date}">Time and note</button></li>`;
  }).join("")}</ul>`;
}
const hoursBetween = (a, b) => {
  if (!a || !b) return 0;
  const min = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  return ((min(b) - min(a) + 1440) % 1440) / 60; // a shift may end after midnight
};
const hrs = (n) => `${Math.round(n * 100) / 100} h`;
function workText(w) {
  if (!w) return "";
  return [w.in && w.out ? `${time12(w.in)} to ${time12(w.out)} (${hrs(hoursBetween(w.in, w.out))})` : w.in ? `From ${time12(w.in)}` : w.out ? `Until ${time12(w.out)}` : "",
    Number(w.overtime) ? `Overtime ${hrs(Number(w.overtime))}` : ""].filter(Boolean).join(", ");
}
const tasksOn = (d) => S.list("task").filter((t) => (t.period === "week" ? t.key === weekStart(d) : t.key === d.slice(0, 7)));
const alarmNext = (a) => (a.days?.length ? a.days.map((i) => DAYS[i]).join(", ") : a.date ? fmt(a.date) : "Once");

// ---------- pages ----------
const pages = {
  today() {
    const d = today();
    const events = S.list("event").filter((e) => e.date === d).sort(by("time"));
    const tasks = S.list("task").filter((t) => t.period === "week" && t.key === weekStart(d));
    const alarms = S.list("alarm").filter((a) => a.on).sort(by("time"));
    shell(fmt(d, { weekday: "long", day: "numeric", month: "long" }), "", `
      <div class="cols">
        <section><h2>Where did you work today?</h2>${attendance(d)}</section>
        <section><h2>This week's tasks</h2>${tasks.length ? `<ul class="list">${tasks.map((t) => taskRow(t, false)).join("")}</ul>` : empty('Nothing planned. <a href="#tasks">Add a task</a>.')}</section>
        <section><h2>Events today</h2>${events.length ? `<ul class="list">${events.map((e) => `<li class="row"><div class="grow"><div class="title">${esc(e.title)}</div></div><span>${e.time ? time12(e.time) : "All day"}</span></li>`).join("")}</ul>` : empty("No events.")}</section>
        <section><h2>Alarms</h2>${alarms.length ? `<ul class="list">${alarms.map((a) => `<li class="row"><strong>${time12(a.time)}</strong><div class="grow">${esc(a.label)}</div><small>${esc(alarmNext(a))}</small></li>`).join("")}</ul>` : empty('No alarms on. <a href="#alarms">Set one</a>.')}</section>
      </div>`);
  },

  calendar() {
    const m = state.month;
    const first = m + "-01";
    const start = weekStart(first);
    const last = addDays(addMonths(m, 1) + "-01", -1);
    const cells = [];
    for (let d = start; d <= last || cells.length % 7; d = addDays(d, 1)) cells.push(d);
    const comps = companies(), events = S.list("event"), pay = S.list("salary");
    const cell = (d) => {
      const at = comps.filter((c) => worked(c.id, d));
      const ev = events.filter((e) => e.date === d);
      const paid = pay.some((p) => p.received === d);
      const label = [fmt(d), ...at.map((c) => "worked at " + c.name), ...ev.map((e) => e.title), paid ? "salary received" : ""].filter(Boolean).join(", ");
      return `<button class="day ${d.slice(0, 7) !== m ? "out" : ""} ${d === today() ? "now" : ""} ${d === state.day ? "sel" : ""}" data-day="${d}" aria-label="${esc(label)}">
        <span class="num">${+d.slice(8)}</span>${paid ? '<span class="paid">£</span>' : ""}
        ${ev.slice(0, 2).map((e) => `<span class="ev">${esc(e.title)}</span>`).join("")}
        <span class="marks">${at.map((c) => `<i style="background:${esc(c.color)}"></i>`).join("")}</span></button>`;
    };
    const d = state.day;
    const events_ = events.filter((e) => e.date === d).sort(by("time"));
    const paid_ = pay.filter((p) => p.received === d);
    const tasks = tasksOn(d).filter((t) => t.period === "week");
    shell("Calendar", addBtn("event", "Add event"), `
      <div class="cal-layout"><section>
        <div class="bar"><button class="btn" data-month="-1" aria-label="Previous month">‹</button><h2>${monthName(m)}</h2><button class="btn" data-month="1" aria-label="Next month">›</button><button class="btn" data-act="gotoday">Today</button></div>
        <div class="grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => `<div class="dow">${x}</div>`).join("")}${cells.map(cell).join("")}</div>
        <div class="legend">${comps.map((c) => `<span><i class="dot" style="background:${esc(c.color)}"></i>${esc(c.name)}</span>`).join("")}<span>£ salary received</span></div>
      </section>
      <section class="daypanel"><h2>${fmt(d, { weekday: "long", day: "numeric", month: "long" })}</h2>
        <h3>Worked at</h3>${attendance(d)}
        <h3>Events</h3>${events_.length ? `<ul class="list">${events_.map((e) => `<li class="row"><div class="grow"><div class="title">${esc(e.title)}</div><small>${e.time ? time12(e.time) : "All day"}</small></div>${edit("event", e.id)}${del(e.id)}</li>`).join("")}</ul>` : empty("No events.")}
        ${paid_.length ? `<h3>Salary received</h3><ul class="list">${paid_.map((p) => `<li class="row"><div class="grow">${esc(S.get(p.company)?.name)}</div><strong>${money(p.amount)}</strong></li>`).join("")}</ul>` : ""}
        ${tasks.length ? `<h3>Tasks that week</h3><ul class="list">${tasks.map((t) => taskRow(t, false)).join("")}</ul>` : ""}
      </section></div>`);
  },

  work(id) {
    if (id && S.get(id)) return companyPage(S.get(id));
    const m = today().slice(0, 7), list = companies(), days = workdays(), pay = S.list("salary");
    shell("Work and salary", addBtn("company", "Add company"), list.length ? `<ul class="list">${list.map((c) => {
      const n = days.filter((w) => w.company === c.id && w.date.startsWith(m)).length;
      const lastPay = pay.filter((p) => p.company === c.id).sort(by("received")).pop();
      return `<li><a class="row" href="#work/${c.id}"><i class="dot big" style="background:${esc(c.color)}"></i>
        <div class="grow"><div class="title">${esc(c.name)}</div><small>${c.end ? `${fmt(c.start)} to ${fmt(c.end)}` : `Since ${fmt(c.start)}`}</small></div>
        <div class="end"><div>${n} ${n === 1 ? "day" : "days"} this month</div><small>${lastPay ? `Last salary ${money(lastPay.amount)} on ${fmt(lastPay.received)}` : "No salary recorded"}</small></div></a></li>`;
    }).join("")}</ul>` : empty("Add each company you work with, and the date you started there."));
  },

  tasks() {
    const isWeek = state.period === "week";
    const current = isWeek ? weekStart(today()) : today().slice(0, 7);
    const key = isWeek ? addDays(current, 7 * state.offset) : addMonths(current, state.offset);
    const all = S.list("task").filter((t) => t.period === state.period);
    const list = all.filter((t) => t.key === key).sort((a, b) => a.done - b.done);
    const late = all.filter((t) => t.key < current && !t.done);
    const label = isWeek ? `${fmt(key, { day: "numeric", month: "short" })} to ${fmt(addDays(key, 6))}` : monthName(key);
    shell("Tasks", addBtn("task", "Add task"), `
      <div class="seg"><button data-period="week" aria-pressed="${isWeek}">Week</button><button data-period="month" aria-pressed="${!isWeek}">Month</button></div>
      <div class="bar"><button class="btn" data-offset="-1" aria-label="Previous">‹</button><h2>${label}</h2><button class="btn" data-offset="1" aria-label="Next">›</button></div>
      ${late.length && state.offset === 0 ? `<div class="notice">${late.length} unfinished from earlier. <button class="link" data-act="carry">Move to this ${state.period}</button></div>` : ""}
      ${list.length ? `<p class="muted">${list.filter((t) => t.done).length} of ${list.length} done</p><ul class="list">${list.map((t) => taskRow(t)).join("")}</ul>` : empty(`No tasks for this ${state.period}.`)}`);
  },

  notes() {
    const notes = S.list("note").sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    shell("Notes", addBtn("note", "New note"), `
      <input type="search" id="search" placeholder="Search notes" aria-label="Search notes" value="${esc(state.query)}">
      <ul class="list" id="notelist"></ul>`);
    const draw = () => {
      const q = state.query.toLowerCase();
      const found = notes.filter((n) => (n.title + " " + n.body).toLowerCase().includes(q));
      document.getElementById("notelist").innerHTML = found.length ? found.map((n) => `<li class="row">
        <button class="grow open" data-act="note" data-id="${n.id}"><div class="title">${esc(n.title)}</div><small>${esc((n.body || "").slice(0, 120))}</small></button>
        <small>${fmt(n.updated, { day: "numeric", month: "short" })}</small>${del(n.id)}</li>`).join("") : `<li class="empty">${q ? "No note matches your search." : "No notes yet."}</li>`;
    };
    draw();
    document.getElementById("search").oninput = (e) => { state.query = e.target.value; draw(); };
  },

  alarms() {
    const list = S.list("alarm").sort(by("time"));
    const ask = "Notification" in window && Notification.permission === "default";
    shell("Alarms", addBtn("alarm", "Add alarm"), `
      <div class="notice">Alarms ring here while the app is open. To be reminded when it is closed, use “Add to Google Calendar” on the alarm.
      ${ask ? ' <button class="link" data-act="notify">Allow notifications</button>' : ""} <button class="link" data-act="testsound">Test sound</button></div>
      ${list.length ? `<ul class="list">${list.map((a) => `<li class="row alarm ${a.on ? "" : "off"}">
        <div class="grow"><div class="clock">${time12(a.time)}</div><small>${esc(a.label)}, ${esc(alarmNext(a))}</small>
        <div><a class="link" href="${esc(gcal(a))}" target="_blank" rel="noopener">Add to Google Calendar</a>${edit("alarm", a.id)}${del(a.id)}</div></div>
        <input type="checkbox" role="switch" class="switchbox" data-alarm="${a.id}" ${a.on ? "checked" : ""} aria-label="Alarm on"></li>`).join("")}</ul>` : empty("No alarms yet.")}`);
  },

  aims() {
    const list = S.list("aim").sort((a, b) => a.done - b.done || by("target")(a, b));
    shell("Aims", addBtn("aim", "Add aim"), list.length ? `<ul class="list">${list.map((a) => `<li class="row ${a.done ? "done" : ""}">
      <input type="checkbox" data-toggle="${a.id}" ${a.done ? "checked" : ""} aria-label="Achieved">
      <div class="grow"><div class="title">${esc(a.title)}</div>${a.details ? `<p>${esc(a.details)}</p>` : ""}${a.target ? `<small>Target ${fmt(a.target)}</small>` : ""}</div>
      ${edit("aim", a.id)}${del(a.id)}</li>`).join("")}</ul>` : empty("Write down what you want to achieve, with a target date if you have one."));
  },

  projects() {
    const list = S.list("project").sort(by("name")), tasks = S.list("task");
    shell("Projects", addBtn("project", "Add project"), list.length ? `<ul class="list">${list.map((p) => {
      const mine = tasks.filter((t) => t.project === p.id);
      return `<li class="row"><div class="grow"><div class="title">${esc(p.name)}</div>${p.details ? `<p>${esc(p.details)}</p>` : ""}
        <small>${esc(p.status)}${p.due ? `, due ${fmt(p.due)}` : ""}${mine.length ? `, ${mine.filter((t) => t.done).length} of ${mine.length} tasks done` : ""}</small></div>
        ${edit("project", p.id)}${del(p.id)}</li>`;
    }).join("")}</ul>` : empty("Add a project, then link your tasks to it."));
  },

  payments() {
    const all = S.list("payment").sort(by("date")).reverse();
    const m = state.month;
    const list = all.filter((p) => p.date.startsWith(m));
    const last = new Map();
    for (const p of all) { const k = p.title.toLowerCase(); if (!last.has(k)) last.set(k, p); }
    shell("Payments", addBtn("payment", "Add payment"), `
      <h2>Last paid</h2>
      ${last.size ? `<ul class="list">${[...last.values()].map((p) => `<li class="row"><div class="grow"><div class="title">${esc(p.title)}</div><small>${money(p.amount)} on ${fmt(p.date)}</small></div>
        <button class="btn" data-act="pay" data-title="${esc(p.title)}" data-amount="${esc(p.amount)}">Paid again</button></li>`).join("")}</ul>` : empty("Add home rent, electricity, recharge or any payment you want to remember.")}
      <div class="bar"><button class="btn" data-month="-1" aria-label="Previous month">‹</button><h2>${monthName(m)}</h2><button class="btn" data-month="1" aria-label="Next month">›</button></div>
      <p class="muted">Total paid: ${money(list.reduce((n, p) => n + Number(p.amount), 0))}</p>
      ${list.length ? `<ul class="list">${list.map((p) => `<li class="row"><div class="grow"><div class="title">${esc(p.title)}</div><small>${fmt(p.date)}</small>${p.note ? `<small class="pre">${esc(p.note)}</small>` : ""}</div>
        <strong>${money(p.amount)}</strong>${edit("payment", p.id)}${del(p.id)}</li>`).join("")}</ul>` : empty("No payments in this month.")}`);
  },

  account() {
    const u = S.user;
    const theme = getTheme();
    shell("Account", "", `<ul class="list">
      <li class="row wrap"><span class="photo">${face(u.user_metadata?.full_name || u.email)}</span><div class="grow"><div class="title">${esc(u.user_metadata?.full_name || "")}</div><small>${esc(u.email)}</small></div>
        <label class="btn">${S.get("profile")?.photo ? "Change photo" : "Add photo"}<input type="file" id="photofile" accept="image/*" hidden></label>
        ${S.get("profile")?.photo ? '<button class="link danger" data-act="nophoto">Remove</button>' : ""}</li>
      <li class="row wrap"><div class="grow">Screen colour</div><div class="seg">${[["auto", "Phone setting"], ["light", "Light"], ["dark", "Dark"]].map(([v, l]) => `<button data-act="theme" data-value="${v}" aria-pressed="${theme === v}">${l}</button>`).join("")}</div></li>
      <li class="row wrap"><div class="grow">Alarm ringtone<small id="tonename">${tone ? esc(tone.name) : "Normal beep"}. Saved on this device only.</small></div>
        <label class="btn">Choose a song<input type="file" id="tonefile" accept="audio/*" hidden></label>
        <button class="btn" data-act="testsound">Test</button>${tone ? '<button class="link danger" data-act="notone">Remove</button>' : ""}</li>
      <li class="row"><div class="grow">Download a copy of all your data</div><button class="btn" data-act="backup">Download</button></li>
      <li class="row"><div class="grow">Install on this phone or computer<small>In your browser menu, choose “Install app” or “Add to Home screen”.</small></div></li>
      <li class="row"><div class="grow">${S.live ? "Log out from this device" : "Leave preview"}</div><button class="btn" data-act="logout">${S.live ? "Log out" : "Leave"}</button></li></ul>`);
  }
};

function companyPage(c) {
  const m = state.month;
  const days = workdays().filter((w) => w.company === c.id).sort(by("date"));
  const inMonth = days.filter((w) => w.date.startsWith(m));
  const pay = S.list("salary").filter((p) => p.company === c.id).sort(by("received")).reverse();
  shell(`<i class="dot big" style="background:${esc(c.color)}"></i> ${esc(c.name)}`, addBtn("salary", "Add salary"), `
    <p class="back"><a href="#work">‹ All companies</a></p>
    <dl class="facts">
      <div><dt>Started</dt><dd>${fmt(c.start)}</dd></div>
      ${c.end ? `<div><dt>Left</dt><dd>${fmt(c.end)}</dd></div>` : ""}
      <div><dt>Monthly salary</dt><dd>${c.salary ? money(c.salary) : "Not set"}</dd></div>
      <div><dt>Salary per hour</dt><dd>${c.hourly ? money(c.hourly) : "Not set"}</dd></div>
      <div><dt>Salary day</dt><dd>${c.payday ? "Day " + esc(c.payday) + " of the month" : "Not set"}</dd></div>
      <div><dt>Total days gone</dt><dd>${days.length}</dd></div>
    </dl>
    <p>${edit("company", c.id)} ${del(c.id)}</p>
    <h2>Salary received</h2>
    ${pay.length ? `<div class="scroll"><table><thead><tr><th>Salary for</th><th>Received on</th><th class="r">Amount</th><th>Note</th><th></th></tr></thead><tbody>
      ${pay.map((p) => `<tr><td>${monthName(p.month)}</td><td>${fmt(p.received)}</td><td class="r">${money(p.amount)}</td><td>${esc(p.note)}</td><td class="r">${edit("salary", p.id)} ${del(p.id)}</td></tr>`).join("")}</tbody></table></div>` : empty("Nothing recorded yet.")}
    <div class="bar"><button class="btn" data-month="-1" aria-label="Previous month">‹</button><h2>${monthName(m)}: ${inMonth.length} ${inMonth.length === 1 ? "day" : "days"}</h2><button class="btn" data-month="1" aria-label="Next month">›</button></div>
    ${inMonth.length ? `<p class="muted">Total time ${hrs(inMonth.reduce((n, w) => n + hoursBetween(w.in, w.out), 0))}, overtime ${hrs(inMonth.reduce((n, w) => n + (Number(w.overtime) || 0), 0))}</p>
    ${c.hourly ? `<p><strong>Pay for hours worked: ${money(Math.round(inMonth.reduce((n, w) => n + hoursBetween(w.in, w.out), 0) * c.hourly * 100) / 100)}</strong></p>` : ""}
    <ul class="list">${inMonth.map((w) => `<li class="row"><div class="grow"><div class="title">${fmt(w.date, { weekday: "short", day: "numeric", month: "short" })}</div>
      ${workText(w) ? `<small>${esc(workText(w))}</small>` : ""}${w.note ? `<small class="pre">${esc(w.note)}</small>` : ""}</div>
      <button class="link" data-act="worktime" data-company="${c.id}" data-date="${w.date}">Edit</button></li>`).join("")}</ul>` : empty("No days marked this month.")}
    <p><button class="btn" data-act="addday">Add a day</button></p>`);
}

// ---------- forms ----------
function openForm(title, fields, values, onSave, saveLabel = "Save") {
  const input = (f) => {
    const v = values[f.name] ?? f.value ?? "";
    const req = f.required ? "required" : "";
    if (f.type === "textarea") return `<textarea name="${f.name}" rows="${f.rows || 4}" ${req}>${esc(v)}</textarea>`;
    if (f.type === "select") return `<select name="${f.name}">${f.options.map(([val, text]) => `<option value="${esc(val)}" ${val === v ? "selected" : ""}>${esc(text)}</option>`).join("")}</select>`;
    if (f.type === "days") return `<div class="weekdays">${DAYS.map((d, i) => `<label><input type="checkbox" name="${f.name}" value="${i}" ${(v || []).includes(i) ? "checked" : ""}><span>${d}</span></label>`).join("")}</div>`;
    if (f.type === "color") return `<div class="swatches">${COLORS.map((c) => `<label><input type="radio" name="${f.name}" value="${c}" ${c === (v || COLORS[0]) ? "checked" : ""}><span style="background:${c}"></span></label>`).join("")}</div>`;
    return `<input type="${f.type || "text"}" name="${f.name}" value="${esc(v)}" ${req} ${f.attrs || ""}>`;
  };
  dlg.innerHTML = `<form method="dialog"><h2>${title}</h2>
    ${fields.map((f) => `<div class="field"><label><span>${f.label}</span>${["days", "color"].includes(f.type) ? "" : input(f)}</label>${["days", "color"].includes(f.type) ? input(f) : ""}</div>`).join("")}
    <p class="error" role="alert"></p>
    <div class="dlg-actions"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${saveLabel}</button></div></form>`;
  const form = dlg.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const out = {};
    for (const f of fields) out[f.name] = f.type === "days" ? fd.getAll(f.name).map(Number) : String(fd.get(f.name) ?? "").trim();
    const btn = form.querySelector(".primary");
    btn.disabled = true;
    try { await onSave(out); dlg.close(); render(); toast("Saved"); }
    catch (x) { form.querySelector(".error").textContent = x.message; btn.disabled = false; }
  };
  dlg.showModal();
}

const forms = {
  note(v, id) {
    openForm(id ? "Edit note" : "New note", [
      { name: "title", label: "Title", required: true }, { name: "body", label: "Note", type: "textarea", rows: 12 }
    ], v, (o) => S.save("note", { ...o, updated: today() }, id));
  },
  event(v, id) {
    openForm(id ? "Edit event" : "Add event", [
      { name: "title", label: "What", required: true }, { name: "date", label: "Date", type: "date", value: state.day, required: true },
      { name: "time", label: "Time (optional)", type: "time" }
    ], v, (o) => { state.day = o.date; state.month = o.date.slice(0, 7); return S.save("event", o, id); });
  },
  alarm(v, id) {
    openForm(id ? "Edit alarm" : "Add alarm", [
      { name: "time", label: "Time", type: "time", required: true }, { name: "label", label: "Label", value: "Alarm", required: true },
      { name: "days", label: "Repeat on (leave empty to ring once)", type: "days" },
      { name: "date", label: "Date, if it rings once (empty means the next such time)", type: "date" }
    ], v, (o) => {
      if (!o.days.length && !o.date) o.date = o.time > new Date().toTimeString().slice(0, 5) ? today() : addDays(today(), 1);
      else if (!o.days.length && new Date(`${o.date}T${o.time}`) <= new Date()) throw new Error("That time has already passed.");
      if (o.days.length) o.date = "";
      return S.save("alarm", { ...o, on: true, snooze: 0 }, id);
    });
  },
  company(v, id) {
    openForm(id ? "Edit company" : "Add company", [
      { name: "name", label: "Company name", required: true }, { name: "start", label: "Working there from", type: "date", required: true },
      { name: "end", label: "Left on (leave empty if still working)", type: "date" },
      { name: "salary", label: "Monthly salary in £ (optional)", type: "number", attrs: 'min="0" step="any"' },
      { name: "hourly", label: "Salary per hour in £ (optional)", type: "number", attrs: 'min="0" step="0.01"' },
      { name: "payday", label: "Salary usually comes on day (1 to 31, optional)", type: "number", attrs: 'min="1" max="31"' },
      { name: "color", label: "Colour on calendar", type: "color" }
    ], v, (o) => {
      if (o.end && o.end < o.start) throw new Error("The leaving date is before the starting date.");
      return S.save("company", o, id);
    });
  },
  salary(v, id) {
    const c = S.get(v.company || route().arg);
    openForm(id ? "Edit salary" : "Add salary", [
      { name: "month", label: "Salary for month", type: "month", value: addMonths(today().slice(0, 7), -1), required: true },
      { name: "received", label: "Received on", type: "date", value: today(), required: true },
      { name: "amount", label: "Amount in £", type: "number", value: c.salary, required: true, attrs: 'min="0" step="any"' },
      { name: "note", label: "Note (optional)" }
    ], v, (o) => S.save("salary", { ...o, company: c.id }, id));
  },
  task(v, id) {
    const isWeek = state.period === "week";
    const base = isWeek ? weekStart(today()) : today().slice(0, 7);
    const key = v.key || (isWeek ? addDays(base, 7 * state.offset) : addMonths(base, state.offset));
    openForm(id ? "Edit task" : "Add task", [
      { name: "title", label: "Task", required: true },
      { name: "period", label: "To finish in", type: "select", value: state.period, options: [["week", "1 week"], ["month", "1 month"]] },
      { name: "when", label: "Any date in that week or month", type: "date", value: key.length === 7 ? key + "-01" : key, required: true },
      { name: "project", label: "Project (optional)", type: "select", options: [["", "None"], ...S.list("project").map((p) => [p.id, p.name])] }
    ], { ...v, when: v.key ? (v.key.length === 7 ? v.key + "-01" : v.key) : undefined }, ({ when, ...o }) =>
      S.save("task", { ...o, key: o.period === "week" ? weekStart(when) : when.slice(0, 7), done: v.done || false }, id));
  },
  payment(v, id) {
    openForm(id ? "Edit payment" : "Add payment", [
      { name: "title", label: "Paid for", required: true, attrs: 'placeholder="Home rent"' },
      { name: "amount", label: "Amount in £", type: "number", required: true, attrs: 'min="0" step="any"' },
      { name: "date", label: "Paid on", type: "date", value: today(), required: true },
      { name: "note", label: "Note (optional)", type: "textarea", rows: 2 }
    ], v, (o) => { state.month = o.date.slice(0, 7); return S.save("payment", o, id); });
  },
  aim(v, id) {
    openForm(id ? "Edit aim" : "Add aim", [
      { name: "title", label: "My aim", required: true }, { name: "details", label: "How I will get there", type: "textarea" },
      { name: "target", label: "Target date (optional)", type: "date" }
    ], v, (o) => S.save("aim", { ...o, done: v.done || false }, id));
  },
  project(v, id) {
    openForm(id ? "Edit project" : "Add project", [
      { name: "name", label: "Project name", required: true }, { name: "details", label: "Details", type: "textarea" },
      { name: "status", label: "Status", type: "select", value: "In progress", options: ["Not started", "In progress", "On hold", "Finished"].map((s) => [s, s]) },
      { name: "due", label: "Due date (optional)", type: "date" }
    ], v, (o) => S.save("project", o, id));
  }
};

function workForm(company, date, pickDate = false) {
  const current = S.get(`workday:${company}:${date}`);
  const usual = S.list("workday").filter((w) => w.company === company && w.in).sort(by("date")).pop();
  const values = current || { in: usual?.in, out: usual?.out };
  openForm(`${esc(S.get(company).name)}${pickDate ? "" : ", " + fmt(date)}`, [
    ...(pickDate ? [{ name: "date", label: "Date you went", type: "date", value: date, required: true }] : []),
    { name: "in", label: "Work from", type: "time" }, { name: "out", label: "Work to", type: "time" },
    { name: "overtime", label: "Overtime hours (optional)", type: "number", attrs: 'min="0" max="24" step="0.25"' },
    { name: "note", label: "Note: overtime, work done, anything else", type: "textarea", rows: 3 }
  ], values, (o) => {
    const day = o.date || date;
    state.month = day.slice(0, 7);
    return S.save("workday", { ...o, company, date: day }, `workday:${company}:${day}`);
  });
}

function confirmBox(text, label, onYes) {
  openForm(esc(text), [], {}, onYes, label);
}

// ---------- alarms ----------
function gcal(a) {
  const day = a.date || today();
  const start = new Date(`${day}T${a.time}`);
  const stamp = (d) => ymd(d).replace(/-/g, "") + "T" + pad(d.getHours()) + pad(d.getMinutes()) + "00";
  const p = new URLSearchParams({ action: "TEMPLATE", text: a.label, dates: `${stamp(start)}/${stamp(new Date(+start + 5 * 60000))}`, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
  if (a.days?.length) p.set("recur", "RRULE:FREQ=WEEKLY;BYDAY=" + a.days.map((i) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][i]).join(","));
  return "https://calendar.google.com/calendar/render?" + p;
}
let audio;
const unlockAudio = () => { try { audio = audio || new AudioContext(); audio.resume(); } catch {} };
function beep() {
  navigator.vibrate?.([300, 150, 300]);
  unlockAudio();
  if (!audio) return;
  [0, 0.25, 0.5, 0.75].forEach((t) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 1500; o.type = "square"; g.gain.value = 0.9;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.15);
  });
}

// The chosen song stays on this device (it is too big to keep with the account data).
function toneStore(action, value) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("lifesync", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("files", action === "get" ? "readonly" : "readwrite");
      const st = tx.objectStore("files");
      const req = action === "put" ? st.put(value, "ringtone") : action === "delete" ? st.delete("ringtone") : st.get("ringtone");
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    };
  });
}
let tone = null; // { name, buffer }
async function useTone(name, data) {
  unlockAudio();
  const buffer = await audio.decodeAudioData(data.slice(0));
  tone = { name, buffer };
}
function startSound() {
  unlockAudio();
  if (tone && audio) {
    const src = audio.createBufferSource();
    src.buffer = tone.buffer; src.loop = true;
    src.connect(audio.destination); src.start();
    navigator.vibrate?.([300, 150, 300]);
    return () => src.stop();
  }
  beep();
  const timer = setInterval(beep, 1500);
  return () => clearInterval(timer);
}
let stopTest;
function testSound() {
  if (ringDlg.open) return unlockAudio(); // the alarm is already playing
  stopTest?.();
  const stop = startSound();
  const timer = setTimeout(() => stopTest?.(), 6000);
  stopTest = () => { clearTimeout(timer); stop(); stopTest = null; };
}

// ---------- screen colour ----------
function getTheme() { try { return localStorage.getItem("lifesync.theme") || "auto"; } catch { return "auto"; } }
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
function applyTheme(theme = getTheme()) {
  const dark = theme === "dark" || (theme === "auto" && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#171b20" : "#1d4a7a";
}
function setTheme(theme) { try { localStorage.setItem("lifesync.theme", theme); } catch {} applyTheme(theme); }
darkQuery.addEventListener("change", () => applyTheme());
applyTheme();

const queue = [];
function ring() {
  if (ringDlg.open || !queue.length) return;
  const a = queue.shift();
  ringDlg.innerHTML = `<div class="ring"><div class="clock">${time12(a.time)}</div><p>${esc(a.label)}</p>${audio?.state === "running" ? "" : '<button type="button" class="btn wide" data-act="testsound">Tap to turn on sound</button>'}
    <div class="dlg-actions"><button class="btn" data-ring="snooze">Snooze 5 minutes</button><button class="btn primary" data-ring="stop">Stop</button></div></div>`;
  ringDlg.showModal();
  stopTest?.();
  const stopSound = startSound();
  const auto = setTimeout(() => done(false), 60000);
  async function done(snooze) {
    stopSound(); clearTimeout(auto); ringDlg.close();
    const cur = S.get(a.id);
    if (cur) await S.save("alarm", { ...cur, snooze: snooze ? Date.now() + 5 * 60000 : 0, on: snooze || Boolean(cur.days?.length) }, a.id).catch(problem);
    if (route().page === "alarms" && !dlg.open) render();
    ring();
  }
  ringDlg.oncancel = (e) => { e.preventDefault(); done(false); };
  ringDlg.querySelectorAll("[data-ring]").forEach((b) => (b.onclick = () => done(b.dataset.ring === "snooze")));
  if ("Notification" in window && Notification.permission === "granted")
    navigator.serviceWorker?.ready.then((r) => r.showNotification(a.label, { body: time12(a.time), icon: "icons/icon-192.png" })).catch(() => {});
}
const fired = new Set();
setInterval(() => {
  if (!S.user) return;
  const now = new Date(), hm = now.toTimeString().slice(0, 5), d = today();
  for (const a of S.list("alarm")) {
    if (!a.on) continue;
    const snoozed = a.snooze && now.getTime() >= a.snooze;
    const due = a.time === hm && (a.days?.length ? a.days.includes(now.getDay()) : a.date === d) && !a.snooze;
    const key = `${a.id} ${d} ${hm} ${a.snooze || ""}`;
    if ((snoozed || due) && !fired.has(key)) { fired.add(key); queue.push(a); ring(); }
  }
}, 1000);

// ---------- events ----------
document.addEventListener("submit", (e) => {
  if (e.target.dataset.form) { e.preventDefault(); authSubmit(e.target); }
});

document.addEventListener("pointerdown", unlockAudio);
document.addEventListener("click", async (e) => {
  unlockAudio();
  const el = e.target.closest("[data-go],[data-act],[data-day],[data-month],[data-offset],[data-period]");
  if (!el) return;
  const { go, act, day, month, offset, period, id } = el.dataset;
  if (go) return authPage(go);
  if (day) { state.day = day; state.month = day.slice(0, 7); return render(); }
  if (month) { state.month = addMonths(state.month, +month); if (route().page === "calendar") state.day = state.month + "-01"; return render(); }
  if (offset) { state.offset += +offset; return render(); }
  if (period) { state.period = period; state.offset = 0; return render(); }
  try {
    if (forms[act]) return forms[act](id ? S.get(id) : {}, id);
    if (act === "close") dlg.close();
    if (act === "preview") { S.startPreview(); await enter(); }
    if (act === "google") { if (!S.live) return toast("Google login works after setup (SETUP.md)."); await S.google(); }
    if (act === "resend") {
      const wait = Math.ceil((resendAt - Date.now()) / 1000);
      if (wait > 0) return toast(`You can ask for a new code in ${wait} seconds.`);
      await S.resendSignUp(pendingEmail); resendAt = Date.now() + 60000; toast("Code sent again");
    }
    if (act === "gotoday") { state.day = today(); state.month = state.day.slice(0, 7); render(); }
    if (act === "delete") {
      const item = S.get(id);
      const isCompany = route().page === "work" && route().arg === id;
      confirmBox(isCompany ? `Delete ${item.name} with all its work days and salary records?` : "Delete this item? This cannot be undone.", "Delete", async () => {
        const extra = isCompany ? [...workdays(), ...S.list("salary")].filter((x) => x.company === id).map((x) => x.id) : [];
        await S.remove([id, ...extra]);
        if (isCompany) location.hash = "work";
      });
    }
    if (act === "carry") {
      const key = state.period === "week" ? weekStart(today()) : today().slice(0, 7);
      for (const t of S.list("task").filter((t) => t.period === state.period && t.key < key && !t.done))
        await S.save("task", { ...t, key }, t.id);
      render();
    }
    if (act === "addday") return workForm(route().arg, today(), true);
    if (act === "worktime") return workForm(el.dataset.company, el.dataset.date);
    if (act === "pay") return forms.payment({ title: el.dataset.title, amount: el.dataset.amount });
    if (act === "notone") { await toneStore("delete"); tone = null; render(); }
    if (act === "nophoto") { await S.remove("profile"); render(); }
    if (act === "theme") { setTheme(el.dataset.value); render(); }
    if (act === "notify") { await Notification.requestPermission(); render(); }
    if (act === "testsound") testSound();
    if (act === "backup") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([S.exportAll()], { type: "application/json" }));
      a.download = `lifesync-${today()}.json`; a.click(); URL.revokeObjectURL(a.href);
    }
    if (act === "logout") {
      if (S.pending() && !confirm("Some changes are not uploaded yet. They stay on this device until you log in here again. Log out anyway?")) return; await S.logOut(); history.replaceState(null, "", location.pathname); authPage("login"); }
    if (act === "more") {
      dlg.innerHTML = `<div class="more"><h2>Folders</h2>${[...FOLDERS, ["account", "Account"]].map(([k, l]) => `<a href="#${k}">${ICONS[k] ? icon(k) : icon("more")}<span>${l}</span></a>`).join("")}
        <button class="btn wide" data-act="close">Close</button></div>`;
      dlg.showModal();
    }
  } catch (x) { problem(x); }
});

document.addEventListener("change", async (e) => {
  const t = e.target;
  const { toggle, work, date, alarm } = t.dataset;
  if (t.id === "photofile") {
    const file = t.files[0];
    if (!file) return;
    let photo;
    try { photo = await smallPhoto(file); } catch { return toast("This picture could not be used. Try a JPG or PNG."); }
    try { await S.save("profile", { photo }, "profile"); render(); toast("Photo saved"); } catch (x) { problem(x); }
    return;
  }
  if (t.id === "tonefile") {
    const file = t.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast("Choose a song smaller than 10 MB.");
    try {
      const data = await file.arrayBuffer();
      await useTone(file.name, data);
      await toneStore("put", { name: file.name, data });
      render(); toast("Ringtone saved");
    } catch { toast("This file could not be used. Try an MP3."); }
    return;
  }
  if (!toggle && !work && !alarm) return;
  try {
    if (toggle) { const item = S.get(toggle); const kind = "period" in item ? "task" : "aim"; await S.save(kind, { ...item, done: t.checked }, toggle); }
    if (work) {
      const key = `workday:${work}:${date}`;
      const old = S.get(key);
      if (t.checked) await S.save("workday", { company: work, date }, key);
      else if (!(old && (workText(old) || old.note)) || confirm("Remove this day with its time and note?")) await S.remove(key);
    }
    if (alarm) {
      const a = S.get(alarm);
      const next = { ...a, on: t.checked, snooze: 0 };
      if (t.checked && !a.days?.length) next.date = a.time > new Date().toTimeString().slice(0, 5) ? today() : addDays(today(), 1);
      await S.save("alarm", next, alarm);
    }
  } catch (x) { problem(x); }
  render();
});

window.addEventListener("hashchange", () => {
  if (!S.user) return;
  if (dlg.open) dlg.close();
  state.month = today().slice(0, 7); state.day = today(); state.offset = 0;
  render(); scrollTo(0, 0);
});
document.addEventListener("visibilitychange", async () => {
  if (!document.hidden && S.user && S.live) { await S.load(); if (!dlg.open) render(); }
});

S.onSignedOut(() => authPage("login"));
(async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  const oauthError = new URLSearchParams(location.search).get("error_description");
  toneStore("get").then((t) => t && useTone(t.name, t.data)).catch(() => {});
  if (await S.currentUser()) await enter(); else authPage("login");
  if (oauthError) toast(oauthError);
})();
})();
