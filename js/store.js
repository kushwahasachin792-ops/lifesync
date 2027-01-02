// Accounts and data. Nothing in here draws on the screen.
(() => {
  const cfg = window.APP_CONFIG || {};
  const live = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_KEY);
  // Weak mobile networks drop requests now and then, so try up to three times before giving up.
  async function patientFetch(url, options) {
    for (let attempt = 1; ; attempt++) {
      try { return await fetch(url, options); }
      catch (e) {
        if (attempt === 3 || !navigator.onLine || options?.signal?.aborted) throw e;
        await new Promise((done) => setTimeout(done, attempt * 1500));
      }
    }
  }
  const sb = live ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { global: { fetch: patientFetch } }) : null;
  const LOCAL = "diary.preview";
  let user = null;
  let items = [];

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const cacheKey = () => (live ? "diary.cache." + user.id : LOCAL);
  const check = ({ data, error }) => { if (error) throw error; return data; };

  // Who was logged in last, so the app can open without internet.
  const WHO = "lifesync.user";
  const remembered = () => { try { return JSON.parse(localStorage.getItem(WHO)); } catch { return null; } };
  const remember = (u) => { if (u) write(WHO, { id: u.id, email: u.email, user_metadata: u.user_metadata }); };
  const forget = () => { try { localStorage.removeItem(WHO); } catch {} };

  // Changes made on this device that the server has not received yet.
  const outKey = () => "lifesync.outbox." + user.id;
  const outbox = () => { try { return JSON.parse(localStorage.getItem(outKey())) || {}; } catch { return {}; } };
  function queue(id, change) {
    const box = outbox();
    box[id] = { ...change, stamp: Date.now() + Math.random() };
    // Unlike the cache, this must not fail silently: it is the only copy of the change.
    try { localStorage.setItem(outKey(), JSON.stringify(box)); }
    catch { throw new Error("This device is out of storage, so the change was not saved."); }
  }
  function applyOutbox() {
    for (const [id, c] of Object.entries(outbox())) {
      const at = items.findIndex((x) => x.id === id);
      if (c.row) { if (at >= 0) items[at] = c.row; else items.push(c.row); }
      else if (at >= 0) items.splice(at, 1);
    }
  }
  let syncing = null, notify = () => {}, signedOut = () => {}, edits = 0;
  async function push() {
    if (!live || !user || !navigator.onLine || !Object.keys(outbox()).length) return;
    const { data } = await sb.auth.getSession();
    if (data.session?.user.id !== user.id) return; // wait until the login is fresh again
    let sent = 0;
    for (const [id, c] of Object.entries(outbox())) {
      const res = c.row
        ? await sb.from("items").upsert({ ...c.row, user_id: user.id, updated_at: new Date(c.stamp).toISOString() })
        : await sb.from("items").delete().eq("id", id);
      if (res.error) break; // stays in the queue and is tried again
      const now = outbox();
      if (now[id]?.stamp === c.stamp) { delete now[id]; write(outKey(), now); }
      sent++;
    }
    if (sent) notify();
  }
  function sync() {
    syncing = syncing || push().catch(() => {}).finally(() => { syncing = null; });
    return syncing;
  }


  const Store = {
    live,
    get user() { return user; },

    // Returns at once for someone who was logged in, and checks the login in the background.
    async currentUser() {
      if (!live) return user;
      const check_ = sb.auth.getSession().then((res) => {
        if (res.data.session) { user = res.data.session.user; remember(user); }
        else if (!res.error && remembered()) { forget(); user = null; items = []; signedOut(); }
      }).catch(() => {});
      const saved = remembered();
      if (saved) user = saved; else await check_;
      return user;
    },
    // Shows what is already on this device, without waiting for the internet.
    loadCached() {
      items = read(live ? cacheKey() : LOCAL);
      if (live) applyOutbox();
      return items.length > 0;
    },
    pending() { return live && user ? Object.keys(outbox()).length : 0; },
    sync,
    onSync(fn) { notify = fn; },
    startPreview() { user = { id: "preview", email: "Preview on this device", user_metadata: { full_name: "Preview" } }; },
    onSignedOut(fn) { signedOut = fn; if (live) sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") { forget(); user = null; items = []; fn(); }
      else if (user) remember(user); }); },

    // ---- accounts ----
    async signUp(name, email, password) {
      const data = check(await sb.auth.signUp({ email, password, options: { data: { full_name: name } } }));
      if (data.user && data.user.identities && data.user.identities.length === 0)
        throw new Error("An account with this email already exists. Log in instead.");
      return data;
    },
    async verifySignUp(email, token) { user = check(await sb.auth.verifyOtp({ email, token, type: "email" })).user; remember(user); },
    async resendSignUp(email) { check(await sb.auth.resend({ type: "signup", email })); },
    async logIn(email, password) { user = check(await sb.auth.signInWithPassword({ email, password })).user; remember(user); },
    async google() {
      check(await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } }));
    },
    async sendReset(email) { check(await sb.auth.resetPasswordForEmail(email)); },
    async verifyReset(email, token) { check(await sb.auth.verifyOtp({ email, token, type: "recovery" })); },
    async setPassword(password) { check(await sb.auth.updateUser({ password })); },
    async logOut() {
      if (live) {
        try { localStorage.removeItem(cacheKey()); } catch {}
        forget();
        await sb.auth.signOut({ scope: "local" });
      }
      user = null; items = [];
    },

    // ---- data ----
    // Returns false when the server could not be reached and the saved copy is shown.
    async load() {
      if (!live) { items = read(LOCAL); return true; }
      try {
        if (!navigator.onLine) throw new Error("offline");
        await sync();
        const before = edits, who = user.id;
        const all = [];
        for (let from = 0; ; from += 1000) {
          const page = check(await sb.from("items").select("id,kind,data").order("id").range(from, from + 999));
          all.push(...page);
          if (page.length < 1000) break;
        }
        if (edits !== before || user?.id !== who) return true; // something changed while loading
        items = all;
        applyOutbox();
        write(cacheKey(), items);
        return true;
      } catch (e) {
        items = read(cacheKey());
        applyOutbox();
        return false;
      }
    },
    list(kind) { return items.filter((i) => i.kind === kind).map((i) => ({ id: i.id, ...i.data })); },
    get(id) { const i = items.find((x) => x.id === id); return i ? { id: i.id, ...i.data } : null; },
    async save(kind, data, id) {
      id = id || crypto.randomUUID();
      const { id: _drop, ...clean } = data;
      const row = { id, kind, data: clean };
      edits++;
      if (live) queue(id, { row });
      const at = items.findIndex((x) => x.id === id);
      if (at >= 0) items[at] = row; else items.push(row);
      write(cacheKey(), items);
      sync();
      return id;
    },
    async remove(ids) {
      ids = [].concat(ids);
      if (!ids.length) return;
      edits++;
      if (live) for (const id of ids) queue(id, { row: null });
      items = items.filter((x) => !ids.includes(x.id));
      write(cacheKey(), items);
      sync();
    },
    exportAll() { return JSON.stringify(items, null, 2); }
  };
  window.Store = Store;
})();
