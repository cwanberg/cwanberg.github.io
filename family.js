// Wanberg Games: sign-in and online saves, shared by the home page and every game.
// © 2026 Wanberg.
//
// Each signed-in player has their own saves in this browser (so games work offline and brothers
// don't share progress), and a copy online. A game only calls load() at the start and save() as it goes.
// Without sign-in, player is null and every game keeps saving the way it always did.
"use strict";
(() => {
  const SDK = "https://www.gstatic.com/firebasejs/13.4.0/firebase-";
  // These settings only say which project this is. They are meant to be public and are not a password.
  // What people may read and write is decided by the rules inside the project.
  const PROJECT = {
    apiKey: "AIzaSyAStcC7xhj_lDWN-inH-tV2KH3_Rp1kx4A", authDomain: "wanberg-apps.firebaseapp.com",
    projectId: "wanberg-apps", appId: "1:383475110083:web:00e730fa3eaa9ca1a39276",
  };
  const PUSH_EVERY = 8000, RETRY = 60000, PATIENCE = 9000;

  // ---- This browser's storage
  const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const write = (key, text) => { try { localStorage.setItem(key, text); return true; } catch (e) { return false; } };
  const drop = key => { try { localStorage.removeItem(key); } catch (e) {} };
  const parse = (text, other) => { try { return JSON.parse(text) || other; } catch (e) { return other; } };

  const player = parse(read("family:player"), null);          // { uid, name }
  const slot = (game, uid = player.uid) => `family:${uid}:${game}`;
  const metaOf = (game, uid) => parse(read(slot(game, uid) + ":meta"), { base: 0, dirty: false });   // base: the online version this copy grew from
  const setMeta = (game, meta, uid) => write(slot(game, uid) + ":meta", JSON.stringify(meta));

  // ---- Online. Saves are squeezed first, so even a big one is a few KB.
  const toText = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096)); return btoa(s); };
  const through = async (blob, stream) => new Uint8Array(await new Response(blob.stream().pipeThrough(stream)).arrayBuffer());
  const squeeze = async text => toText(await through(new Blob([text]), new CompressionStream("gzip")));
  const unsqueeze = async data => new TextDecoder().decode(await through(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]), new DecompressionStream("gzip")));

  function device() {
    const a = navigator.userAgent;
    return /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) || (/Macintosh/.test(a) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(a) ? "Android device"
      : /CrOS/.test(a) ? "Chromebook" : /Macintosh/.test(a) ? "Mac" : /Windows/.test(a) ? "Windows computer" : "computer";
  }

  async function connect() {
    const [app, auth, store] = await Promise.all(["app", "auth", "firestore-lite"].map(part => import(SDK + part + ".js")));
    const site = app.initializeApp(PROJECT), session = auth.getAuth(site), db = store.getFirestore(site);
    const who = user => user && { uid: user.uid, email: user.email, name: (user.displayName || user.email || "Player").trim().split(/\s+/)[0].slice(0, 16) };
    const place = (uid, game) => store.doc(db, "saves", uid, "games", game);
    return {
      user: async () => { await session.authStateReady(); return who(session.currentUser); },
      signIn: async () => {
        const google = new auth.GoogleAuthProvider(); google.setCustomParameters({ prompt: "select_account" });
        return who((await auth.signInWithPopup(session, google)).user);
      },
      signOut: () => auth.signOut(session),
      forget: () => auth.deleteUser(session.currentUser),
      isFamily: async email => (await store.getDoc(store.doc(db, "family", email.toLowerCase()))).exists(),
      pull: async (uid, game) => { const d = await store.getDoc(place(uid, game)); return d.exists() ? d.data() : null; },
      push: (uid, game, base, data) => store.runTransaction(db, async t => {
        const d = await t.get(place(uid, game)), now = d.exists() ? d.data() : null;
        if (now && now.data === data) return now.rev;                 // it arrived last time, but the answer got lost
        if ((now ? now.rev : 0) !== base) throw Object.assign(new Error("newer save online"), { conflict: true });
        t.set(place(uid, game), { data, rev: base + 1, at: Date.now(), device: device() });
        return base + 1;
      }),
    };
  }
  let line = null;
  function online() {
    if (!line) {
      line = connect();
      line.catch(() => { line = null; });
    }
    return line;
  }
  const hurry = (promise, ms = PATIENCE) => Promise.race([promise, new Promise((_, no) => setTimeout(no, ms, new Error("too slow")))]);
  async function mine() {       // online, and really signed in as the player this page is for
    const net = await online(), user = await net.user();
    if (!user || user.uid !== player.uid) throw Object.assign(new Error("signed out"), { signedOut: true });
    return net;
  }

  // ---- Messages on top of any game
  let layer = null;
  function top() {
    if (layer) return layer;
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none"; document.body.append(host);
    layer = host.attachShadow({ mode: "open" });
    layer.innerHTML = `<style>
      * { box-sizing:border-box; margin:0; } :host { font:600 18px/1.4 system-ui, sans-serif; color:#241a45; }
      .veil { position:fixed; inset:0; display:grid; place-items:center; padding:16px; background:#1a1233d9; pointer-events:auto; overflow:auto; }
      .box { width:100%; max-width:480px; padding:24px; border:5px solid #241a45; border-radius:22px; background:#fff; }
      h2 { font-size:26px; line-height:1.15; } p { margin-top:10px; overflow-wrap:anywhere; }
      button { display:block; width:100%; min-height:54px; margin-top:14px; padding:10px 18px; border:4px solid #241a45; border-radius:14px; background:#ffd23f; color:#241a45; font:inherit; font-weight:800; cursor:pointer; }
      button small { display:block; font-weight:600; } button:focus-visible { outline:5px solid #e5383b; outline-offset:2px; }
      .note { position:fixed; left:50%; bottom:max(18px, env(safe-area-inset-bottom)); transform:translateX(-50%); width:max-content; max-width:calc(100vw - 32px); padding:10px 18px; border:3px solid #241a45; border-radius:14px; background:#ffd23f; text-align:center; }
    </style>`;
    return layer;
  }
  function el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function ask(title, text, choices) {      // choices: [[label, small print, answer], ...]
    return new Promise(done => {
      const veil = el("div", "", "veil"), box = el("div", "", "box");
      box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
      box.append(el("h2", title), el("p", text));
      for (const [label, small, answer] of choices) {
        const b = el("button", label); if (small) b.append(el("small", small));
        b.onclick = () => { veil.remove(); done(answer); }; box.append(b);
      }
      for (const type of ["keydown", "keyup"]) veil.addEventListener(type, e => e.stopPropagation());
      veil.append(box); top().append(veil); box.querySelector("button").focus();
    });
  }
  let shown = null;
  function note(text, ms = 4000) { if (shown) shown.remove(); const n = shown = el("div", text, "note"); n.setAttribute("role", "status"); top().append(n); setTimeout(() => n.remove(), ms); }
  const when = at => at ? new Date(at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "earlier";

  // ---- A game starts: find the right save. Returns its text, or null for a new game.
  async function load(game, title, before) {
    let local = read(slot(game)), meta = metaOf(game), far = null, reached = false;
    delete stopped[game];
    for (;;) {
      try { far = await hurry((async () => (await mine()).pull(player.uid, game))()); reached = true; break; }
      catch (e) {
        if (local !== null) { note(e.signedOut ? "Sign in again on the home page to save online." : "Playing offline. Progress will go online later.", 6000); break; }
        const again = await ask("Can't get " + player.name + "'s progress", e.signedOut ? "Go to the home page and sign in again." : "Check the internet connection, then try again.",
          [["Try again", "", true], ["Start a new game anyway", "If there is progress online, you can choose it later.", false]]);
        if (!again) break;
      }
    }
    if (reached) {
      if (far && far.rev !== meta.base) {
        const text = await unsqueeze(far.data);
        let takeFar = !meta.dirty || local === null || text === local;
        if (!takeFar) takeFar = await ask("Which " + title + " progress should we keep?", player.name + " played in two places. Pick the one to keep playing.", [
          ["This " + device(), "Last played " + when(meta.at), false], ["The other one", "Last played " + when(far.at) + " on " + (far.device || "another device"), true]]);
        if (takeFar) {
          if (local !== null && text !== local) write(slot(game) + ":old", local);
          if (!text) drop(slot(game));        // an empty save online means a new game
          if (!text || write(slot(game), text)) setMeta(game, { base: far.rev, dirty: false, at: far.at });
          local = text || null;
        } else setMeta(game, meta = { base: far.rev, dirty: true, at: meta.at });
      } else if (!far && meta.base) setMeta(game, { base: 0, dirty: local !== null, at: meta.at });
    }
    if (reached && before && !read(slot(game) + ":asked")) {       // progress from before sign-in: offered once per player in each browser
      const old = await hurry(Promise.resolve().then(before)).catch(e => { console.error(e); return null; });
      if (old && old !== local) {
        const yes = local === null
          ? await ask("Is this " + player.name + "'s progress?", "There is " + title + " progress in this browser from before sign-in.", [
            ["Yes, keep it for " + player.name, "", true], ["No, start a new game", "The old progress stays in this browser for playing without sign-in.", false]])
          : await ask("Which " + title + " progress should we keep?", "This browser also has progress from before sign-in.", [
            [player.name + "'s online progress", "Last played " + when(metaOf(game).at) + ". The old progress stays in this browser for playing without sign-in.", false],
            ["This browser's old progress", "It replaces " + player.name + "'s online progress.", true]]);
        write(slot(game) + ":asked", "1");
        if (yes) { if (local !== null) write(slot(game) + ":old", local); local = old; save(game, old); }
      }
    }
    if (metaOf(game).dirty) soon(game, 1000);
    if (reached) note("Playing as " + player.name, 3000);
    return local;
  }

  // ---- A game saves: at once in this browser, and online a few seconds later.
  const timers = {}, busy = {}, stopped = {};
  let full = false;
  function save(game, text) {
    if (text === read(slot(game))) return;
    if (!write(slot(game), text)) { if (!full) { full = true; note("This browser is out of space, so progress can't be saved.", 9000); } return; }
    setMeta(game, { ...metaOf(game), dirty: true, at: Date.now() });
    soon(game);
  }
  function soon(game, ms = PUSH_EVERY) { if (!timers[game]) timers[game] = setTimeout(() => { timers[game] = 0; send(game); }, ms); }
  // One at a time across tabs, so the home page and an open game never trip over each other.
  const oneAtATime = (game, work) => navigator.locks ? navigator.locks.request("family-send:" + game, work) : work();
  async function send(game) {
    if (stopped[game]) return false;
    if (busy[game]) { await busy[game]; if (stopped[game] || !metaOf(game).dirty) return !stopped[game]; }
    return busy[game] = oneAtATime(game, async () => {
      const text = read(slot(game)), meta = metaOf(game);
      if (text === null || !meta.dirty) return true;
      try {
        const rev = await hurry(squeeze(text).then(async data => (await mine()).push(player.uid, game, meta.base, data)), 20000);
        const now = read(slot(game)) === text;
        setMeta(game, { ...metaOf(game), base: rev, dirty: !now });
        if (!now) soon(game);
        return true;
      } catch (e) {
        if (e.conflict) { stopped[game] = true; note("This game was also played somewhere else. Next time it opens, you can pick which progress to keep.", 9000); }
        else soon(game, RETRY);
        return false;
      }
    }).finally(() => { busy[game] = null; });
  }
  const waiting = () => {
    if (!player) return [];
    const start = `family:${player.uid}:`, out = [];
    try { for (const key of Object.keys(localStorage)) if (key.startsWith(start) && key.endsWith(":meta")) { const game = key.slice(start.length, -5); if (metaOf(game).dirty) out.push(game); } } catch (e) {}
    return out;
  };
  const sendAll = async () => (await Promise.all(waiting().map(send))).every(Boolean);
  const mineHere = () => Object.keys(timers).filter(game => metaOf(game).dirty);
  document.addEventListener("visibilitychange", () => { if (document.hidden && player) setTimeout(() => mineHere().forEach(send), 50); });
  addEventListener("online", () => { if (player) mineHere().forEach(send); });

  // ---- Used by the home page
  async function signIn() {       // resolves to the player, or null when the account is not on the family list
    if (!window.CompressionStream) throw Object.assign(new Error("old browser"), { code: "old-browser" });
    const net = await online(), user = await net.signIn();
    if (!await net.isFamily(user.email)) {
      await net.forget().catch(() => net.signOut());      // keep nothing about people who are not family
      return null;
    }
    const now = { uid: user.uid, name: user.name };
    write("family:player", JSON.stringify(now));
    return now;
  }
  async function signOut() { drop("family:player"); await (await online()).signOut(); }

  const has = game => read(slot(game)) !== null;
  window.Family = { player, has, load, save, online, signIn, signOut, waiting, sendAll, clash: () => Object.keys(stopped).length > 0, ask, note };
})();
