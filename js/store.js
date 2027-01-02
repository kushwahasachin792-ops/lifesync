// Accounts and data. Nothing in here draws on the screen.
(() => {
  const cfg = window.APP_CONFIG || {};
  const live = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_KEY);
  // Weak mobile networks drop requests now and then, so try up to three times before giving up.
  async function patientFetch(url, options) {
    for (let attempt = 1; ; attempt++) {
      try { return await fetch(url, options); }
      catch (e) {
        if (attempt === 3 || options?.signal?.aborted) throw e;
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

  const Store = {
    live,
    get user() { return user; },

    async currentUser() {
      if (!live) return user;
      const { data } = await sb.auth.getSession();
      user = data.session?.user || null;
      return user;
    },
    startPreview() { user = { id: "preview", email: "Preview on this device", user_metadata: { full_name: "Preview" } }; },
    onSignedOut(fn) { if (live) sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") { user = null; items = []; fn(); } }); },

    // ---- accounts ----
    async signUp(name, email, password) {
      const data = check(await sb.auth.signUp({ email, password, options: { data: { full_name: name } } }));
      if (data.user && data.user.identities && data.user.identities.length === 0)
        throw new Error("An account with this email already exists. Log in instead.");
      return data;
    },
    async verifySignUp(email, token) { user = check(await sb.auth.verifyOtp({ email, token, type: "email" })).user; },
    async resendSignUp(email) { check(await sb.auth.resend({ type: "signup", email })); },
    async logIn(email, password) { user = check(await sb.auth.signInWithPassword({ email, password })).user; },
    async google() {
      check(await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } }));
    },
    async sendReset(email) { check(await sb.auth.resetPasswordForEmail(email)); },
    async verifyReset(email, token) { check(await sb.auth.verifyOtp({ email, token, type: "recovery" })); },
    async setPassword(password) { check(await sb.auth.updateUser({ password })); },
    async logOut() {
      if (live) {
        try { localStorage.removeItem(cacheKey()); } catch {}
        await sb.auth.signOut({ scope: "local" });
      }
      user = null; items = [];
    },

    // ---- data ----
    // Returns false when the server could not be reached and the saved copy is shown.
    async load() {
      if (!live) { items = read(LOCAL); return true; }
      try {
        const all = [];
        for (let from = 0; ; from += 1000) {
          const page = check(await sb.from("items").select("id,kind,data").order("id").range(from, from + 999));
          all.push(...page);
          if (page.length < 1000) break;
        }
        items = all;
        write(cacheKey(), items);
        return true;
      } catch (e) {
        items = read(cacheKey());
        return false;
      }
    },
    list(kind) { return items.filter((i) => i.kind === kind).map((i) => ({ id: i.id, ...i.data })); },
    get(id) { const i = items.find((x) => x.id === id); return i ? { id: i.id, ...i.data } : null; },
    async save(kind, data, id) {
      id = id || crypto.randomUUID();
      const { id: _drop, ...clean } = data;
      const row = { id, kind, data: clean };
      if (live) check(await sb.from("items").upsert({ ...row, user_id: user.id, updated_at: new Date().toISOString() }));
      const at = items.findIndex((x) => x.id === id);
      if (at >= 0) items[at] = row; else items.push(row);
      write(cacheKey(), items);
      return id;
    },
    async remove(ids) {
      ids = [].concat(ids);
      if (!ids.length) return;
      if (live) for (let i = 0; i < ids.length; i += 100)
        check(await sb.from("items").delete().in("id", ids.slice(i, i + 100)));
      items = items.filter((x) => !ids.includes(x.id));
      write(cacheKey(), items);
    },
    exportAll() { return JSON.stringify(items, null, 2); }
  };
  window.Store = Store;
})();
