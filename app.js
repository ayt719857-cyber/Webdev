import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, collection, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, arrayUnion, arrayRemove, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, YOUTUBE_API_KEY } from "./config.js";

const $ = id => document.getElementById(id);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k in e && k !== "list") e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const say = (t, bad) => { $("status").textContent = t; $("status").className = bad ? "bad" : "mut"; };
const run = async (fn, done = "Saved.") => { try { await fn(); say(done); return true; } catch (e) { console.error(e); say("That did not work: " + (e.code || e.message), true); return false; } };
// Firestore writes resolve only after the server confirms, so we do not block the screen on them.
const field = (label, name, value = "", props = {}, tag = "input") => h("label", {}, label, h(tag, { name, value, ...props }));
const select = (label, name, options, value) => h("label", {}, label, h("select", { name }, options.map(o => h("option", { selected: o === value }, o))));
const values = form => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]));
const confirmBtn = (text, fn) => { let armed = false; return h("button", { type: "button", className: "bad", onclick: e => { if (armed) return fn(); armed = true; e.target.textContent = "Tap again to confirm"; } }, text); };

const COURSES = [
  { step: 1, title: "HTML and CSS", lang: "English", by: "freeCodeCamp", video: "a_iQb1lnAEQ" },
  { step: 1, title: "Web development from zero", lang: "Hindi", by: "CodeWithHarry", list: "PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w" },
  { step: 2, title: "JavaScript", lang: "English", by: "SuperSimpleDev", video: "EerdGm-ehJQ" },
  { step: 2, title: "JavaScript", lang: "Hindi", by: "Chai aur Code", list: "PLu71SKxNbfoBuX3f4EOACle2y-tRC5Q37" },
  { step: 3, title: "Git and GitHub", lang: "English", by: "freeCodeCamp", video: "RGOj5yH7evk" },
  { step: 4, title: "React", lang: "English", by: "SuperSimpleDev", video: "TtPXvEcE11E" },
  { step: 4, title: "React", lang: "Hindi", by: "Chai aur Code", list: "PLu71SKxNbfoDqgPchmvIsL4hTnJIrtige" },
  { step: 5, title: "JavaScript backend", lang: "Hindi", by: "Chai aur Code", list: "PLu71SKxNbfoBGh_8p_NS-ZAh6v7HhYqHW" }
];
const STEPS = ["Decide what the website is for", "Sketch the pages", "Write the HTML", "Style it with CSS", "Make it work on phones", "Add JavaScript", "Upload the code to GitHub", "Publish the website", "Show the client and fix feedback"];
const TABS = ["Profile", "Courses", "AI Guide", "Clients", "Groups", "Members"];

if (firebaseConfig.apiKey.startsWith("PASTE")) { say("Setup needed: paste your Firebase details into config.js (see README).", true); throw new Error("config missing"); }
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);

let user, tab = "Profile", S, stops = [], chatStop;
const fresh = () => ({ people: {}, profileLoaded: false, clients: [], groups: [], done: [], messages: [], openGroup: null, editing: null, player: null, videos: null, turns: [], busy: false, draft: "" });
S = fresh();

onAuthStateChanged(auth, u => {
  stops.forEach(s => s()); stops = []; chatStop?.(); chatStop = null;
  user = u; S = fresh(); tab = "Profile";
  $("nav").hidden = $("logout").hidden = !u;
  say(u ? "Logged in as " + (u.email || u.displayName) : "Log in or create a free account.");
  if (u) {
    const watch = (ref, fn) => stops.push(onSnapshot(ref, s => { fn(s); render(true); }, e => say("Could not load data: " + e.code, true)));
    watch(collection(db, "users"), s => { S.people = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); if (!s.metadata.fromCache) S.profileLoaded = true; });
    watch(collection(db, "users", u.uid, "clients"), s => S.clients = s.docs.map(d => ({ id: d.id, ...d.data() })));
    watch(collection(db, "groups"), s => { S.groups = s.docs.map(d => ({ id: d.id, ...d.data() })); if (S.openGroup && !S.groups.some(g => g.id === S.openGroup && g.members.includes(u.uid))) closeChat(); });
    watch(doc(db, "users", u.uid, "private", "progress"), s => S.done = s.data()?.done || []);
  }
  render();
});
$("logout").onclick = () => signOut(auth);

// Redraw the page but keep whatever the person is typing.
function render(fromData) {
  const view = $("view");
  if (fromData && S.player) { if (tab === "Courses") return; }
  const saved = [...view.querySelectorAll("form[id] [name]")].filter(e => e.dataset.dirty).map(e => [e.form.id, e.name, e.value]);
  const focus = document.activeElement?.form?.id && [document.activeElement.form.id, document.activeElement.name, document.activeElement.selectionStart];
  $("nav").replaceChildren(...TABS.map(t => h("button", { className: t === tab ? "on" : "", onclick: () => { tab = t; S.player = S.videos = null; render(); } }, t)));
  view.replaceChildren(h("section", {}, user ? views[tab]() : loginView()));
  if (!fromData) return;
  const find = (f, n) => document.getElementById(f)?.elements[n];
  saved.forEach(([f, n, v]) => { const e = find(f, n); if (e) { e.value = v; e.dataset.dirty = 1; } });
  if (focus) { const e = find(focus[0], focus[1]); e?.focus(); try { e.setSelectionRange(focus[2], focus[2]); } catch {} }
}
document.addEventListener("input", e => { if (e.target.form) e.target.dataset.dirty = 1; });
const clean = form => { form.reset(); [...form.elements].forEach(e => delete e.dataset.dirty); document.activeElement?.blur(); };

function loginView() {
  const creds = () => values($("login"));
  return [h("form", { id: "login", className: "card", onsubmit: e => { e.preventDefault(); const c = creds(); run(() => signInWithEmailAndPassword(auth, c.email, c.password), "Logged in."); } },
    h("h2", {}, "Log in"),
    field("Email", "email", "", { type: "email", required: true, autocomplete: "email" }),
    field("Password (6 or more characters)", "password", "", { type: "password", required: true, minLength: 6, autocomplete: "current-password" }),
    h("button", { className: "main" }, "Log in"),
    h("button", { type: "button", onclick: () => { if (!$("login").reportValidity()) return; const c = creds(); run(() => createUserWithEmailAndPassword(auth, c.email, c.password), "Account created."); } }, "Create new account"),
    h("button", { type: "button", onclick: () => run(() => signInWithPopup(auth, new GoogleAuthProvider()), "Logged in.") }, "Continue with Google"),
    h("button", { type: "button", onclick: () => { const c = creds(); if (!c.email) return say("Type your email first.", true); run(() => sendPasswordResetEmail(auth, c.email), "Password reset email sent."); } }, "Forgot password"))];
}

const nameOf = id => S.people[id]?.name || "Member";
const rs = n => "₹" + n.toLocaleString("en-IN");
const month = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const period = c => c.type === "Monthly salary" ? month() : "once";

const views = {
  Profile() {
    if (!S.profileLoaded) return [h("p", { className: "mut" }, "Loading your profile…")];
    const p = S.people[user.uid] || {};
    return [h("h2", {}, "My profile"), h("p", { className: "mut" }, "Other logged-in members can see this."),
      h("form", { id: "profile", className: "card", onsubmit: e => { e.preventDefault(); const v = values(e.target); clean(e.target); run(() => setDoc(doc(db, "users", user.uid), v)); } },
        field("Name", "name", p.name || user.displayName || "", { required: true, maxLength: 60 }),
        field("City", "city", p.city || "", { maxLength: 60 }),
        select("I want to", "goal", ["Become a web developer", "Make a website", "Get freelance clients"], p.goal),
        field("Skills and about me", "about", p.about || "", { maxLength: 500, rows: 3 }, "textarea"),
        h("button", { className: "main" }, "Save profile"))];
  },
  Members() {
    const list = Object.values(S.people);
    return [h("h2", {}, "Members"), ...list.map(p => h("div", { className: "card" }, h("h3", {}, p.name), h("div", { className: "mut" }, [p.goal, p.city].filter(Boolean).join(" · ")), h("div", {}, p.about || ""))),
      !list.length && h("p", { className: "mut" }, "No profiles yet.")];
  },
  Courses() {
    const out = [h("h2", {}, "Free courses from YouTube")];
    if (S.player) out.push(h("div", { className: "card" }, h("iframe", { src: "https://www.youtube.com/embed/" + encodeURIComponent(S.player), title: "Course video", allow: "fullscreen; encrypted-media; picture-in-picture", allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" }),
      h("button", { onclick: () => { S.player = null; render(); } }, "Close video")));
    out.push(h("form", { id: "search", className: "card", onsubmit: e => { e.preventDefault(); const q = values(e.target).q; loadVideos('Results for "' + q + '"', "search", { part: "snippet", type: "video", videoEmbeddable: "true", safeSearch: "strict", maxResults: 12, q: q + " web development tutorial" }); } },
      field("Search more tutorials", "q", "", { required: true, maxLength: 80, placeholder: "CSS flexbox in Hindi" }), h("button", {}, "Search YouTube")));
    if (S.videos) out.push(h("div", { className: "row" }, h("h3", {}, S.videos.title), h("button", { onclick: () => { S.videos = null; render(); } }, "Back to course list")),
      S.videos.note ? h("p", { className: "mut" }, S.videos.note) : h("div", { className: "grid" }, S.videos.items.map(v => h("button", { className: "vid", onclick: () => { S.player = v.id; render(); scrollTo(0, 0); } }, h("img", { src: v.img, alt: "" }), v.title))),
      S.videos.next && h("button", { onclick: S.videos.next }, "Load more"));
    else out.push(...COURSES.map(c => h("div", { className: "card row", style: "flex-direction:row" }, h("div", {}, h("h3", {}, c.step + ". " + c.title), h("div", { className: "mut" }, c.lang + " · " + c.by)),
      h("button", { className: "main", onclick: () => { if (c.video) { S.player = c.video; render(); scrollTo(0, 0); } else loadVideos(c.title + " · " + c.by, "playlistItems", { part: "snippet", maxResults: 24, playlistId: c.list }); } }, c.video ? "Watch" : "See lessons"))));
    return out;
  },
  "AI Guide"() {
    return [h("h2", {}, "AI step-by-step guide"),
      ...S.turns.map(t => h("div", { className: "card" }, h("strong", {}, t.role === "user" ? "You" : "Guide"), h("div", { className: "pre" }, t.text))),
      h("form", { id: "ask", className: "card", onsubmit: e => { e.preventDefault(); const q = values(e.target).q; if (q && !S.busy) { clean(e.target); ask(q); } } },
        field(S.turns.length ? 'Ask more, or type "next step"' : "What website do you want to build?", "q", S.draft, { required: true, rows: 3, maxLength: 2000 }, "textarea"),
        h("button", { className: "main", disabled: S.busy }, S.busy ? "Thinking…" : "Ask the guide"),
        S.turns.length > 0 && h("button", { type: "button", disabled: S.busy, onclick: () => { S.turns = []; render(); } }, "Start over")),
      h("h3", {}, "Website checklist"),
      h("div", { className: "card" }, STEPS.map((s, i) => h("label", { className: "check" }, h("input", { type: "checkbox", checked: S.done.includes(i), onchange: e => run(() => setDoc(doc(db, "users", user.uid, "private", "progress"), { done: e.target.checked ? [...S.done, i] : S.done.filter(x => x !== i) })) }), s)))];
  },
  Clients() {
    const c = S.clients.find(x => x.id === S.editing) || {};
    const isPaid = x => (x.paid || []).includes(period(x));
    const total = paid => rs(S.clients.filter(x => isPaid(x) === paid).reduce((a, x) => a + x.amount, 0));
    return [h("h2", {}, "My clients and salary"), h("p", { className: "mut" }, "Other members cannot see this. Monthly salaries start as pending each new month."),
      h("div", { className: "card row", style: "flex-direction:row" }, h("div", {}, "Received", h("div", { className: "num ok" }, total(true))), h("div", {}, "Pending", h("div", { className: "num" }, total(false)))),
      h("form", { id: "client-" + (c.id || "new"), className: "card", onsubmit: e => { e.preventDefault(); const v = values(e.target); const data = { ...v, amount: Number(v.amount) || 0 }; const id = c.id; clean(e.target); S.editing = null; run(() => id ? updateDoc(doc(db, "users", user.uid, "clients", id), data) : addDoc(collection(db, "users", user.uid, "clients"), { ...data, paid: [] })); render(); } },
        h("h3", {}, c.id ? "Edit client" : "Add a client"),
        field("Client name", "name", c.name || "", { required: true, maxLength: 80 }),
        field("Phone", "phone", c.phone || "", { type: "tel", maxLength: 20 }),
        field("Work or project", "work", c.work || "", { maxLength: 150 }),
        field("Salary or fee (₹)", "amount", c.amount ?? "", { type: "number", min: 0, required: true }),
        select("Payment type", "type", ["One-time", "Monthly salary"], c.type),
        h("button", { className: "main" }, c.id ? "Save changes" : "Add client"),
        c.id && h("button", { type: "button", onclick: () => { S.editing = null; render(); } }, "Cancel")),
      ...S.clients.map(x => h("div", { className: "card" }, h("div", { className: "row" }, h("h3", {}, x.name), h("span", { className: "num" }, rs(x.amount))),
        h("div", { className: "mut" }, [x.work, x.phone, x.type].filter(Boolean).join(" · ")),
        h("div", { className: "row" },
          h("button", { onclick: () => run(() => updateDoc(doc(db, "users", user.uid, "clients", x.id), { paid: isPaid(x) ? arrayRemove(period(x)) : arrayUnion(period(x)) })) }, isPaid(x) ? "Paid ✓ (undo)" : "Mark paid" + (x.type === "Monthly salary" ? " for " + month() : "")),
          h("button", { onclick: () => { S.editing = x.id; render(); scrollTo(0, 0); } }, "Edit"),
          confirmBtn("Delete", () => run(() => deleteDoc(doc(db, "users", user.uid, "clients", x.id)), "Deleted."))))),
      !S.clients.length && h("p", { className: "mut" }, "No clients yet.")];
  },
  Groups() {
    return [h("h2", {}, "Groups"),
      h("form", { id: "group", className: "card", onsubmit: e => { e.preventDefault(); const v = values(e.target); clean(e.target); run(() => addDoc(collection(db, "groups"), { ...v, ownerId: user.uid, members: [user.uid] }), "Group created."); } },
        field("Group name", "name", "", { required: true, maxLength: 60 }), field("What is it for?", "about", "", { maxLength: 200 }), h("button", { className: "main" }, "Create group")),
      ...S.groups.map(g => {
        const mine = g.ownerId === user.uid, joined = g.members.includes(user.uid), open = S.openGroup === g.id, ref = doc(db, "groups", g.id);
        return h("div", { className: "card" }, h("h3", {}, g.name), h("div", {}, g.about || ""), h("div", { className: "mut" }, g.members.length + " in group: " + g.members.map(nameOf).join(", ")),
          h("div", { className: "row" },
            joined && h("button", { className: "main", onclick: () => open ? (closeChat(), render()) : openChat(g.id) }, open ? "Close chat" : "Open chat"),
            !mine && h("button", { onclick: () => run(() => updateDoc(ref, { members: joined ? arrayRemove(user.uid) : arrayUnion(user.uid) }), joined ? "Left group." : "Joined group.") }, joined ? "Leave" : "Join group"),
            mine && confirmBtn("Delete group", () => run(() => deleteDoc(ref), "Group deleted."))),
          open && h("div", { className: "chat" }, S.messages.map(m => h("div", {}, h("strong", {}, nameOf(m.uid) + ": "), m.text))),
          open && h("form", { id: "msg-" + g.id, onsubmit: e => { e.preventDefault(); const text = values(e.target).text; if (!text) return; e.target.reset(); delete e.target.elements.text.dataset.dirty; run(() => addDoc(collection(db, "groups", g.id, "messages"), { uid: user.uid, text, at: serverTimestamp() }), "Sent."); } },
            field("Message", "text", "", { required: true, maxLength: 1000, autocomplete: "off" }), h("button", {}, "Send")));
      }),
      !S.groups.length && h("p", { className: "mut" }, "No groups yet.")];
  }
};

function closeChat() { chatStop?.(); chatStop = null; S.openGroup = null; S.messages = []; }
function openChat(id) {
  closeChat(); S.openGroup = id;
  chatStop = onSnapshot(query(collection(db, "groups", id, "messages"), orderBy("at", "desc"), limit(50)),
    s => { S.messages = s.docs.map(d => d.data()).reverse(); render(true); const c = document.querySelector(".chat"); if (c) c.scrollTop = c.scrollHeight; },
    e => say("Could not open chat: " + e.code, true));
  render();
}

async function loadVideos(title, endpoint, params, previous = []) {
  const state = S;
  S.videos = { title, items: previous, note: previous.length ? "" : "Loading videos…" }; render();
  try {
    const key = "yt:" + endpoint + JSON.stringify(params);
    let data; try { const c = JSON.parse(localStorage.getItem(key)); if (Date.now() - c.at < 86400000) data = c.data; } catch {}
    if (!data) {
      const r = await fetch("https://www.googleapis.com/youtube/v3/" + endpoint + "?" + new URLSearchParams({ ...params, key: YOUTUBE_API_KEY }));
      data = await r.json();
      if (!r.ok) throw new Error(data.error?.message || r.status);
      try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch {}
    }
    const decode = t => new DOMParser().parseFromString(t, "text/html").documentElement.textContent;
    const items = data.items.map(i => ({ id: i.id?.videoId || i.snippet.resourceId?.videoId, title: decode(i.snippet.title), img: i.snippet.thumbnails?.medium?.url })).filter(v => v.id && v.img);
    if (state !== S || S.videos?.title !== title) return;
    const all = [...previous, ...items];
    S.videos = { title, items: all, note: all.length ? "" : "No videos found.", next: data.nextPageToken && (() => loadVideos(title, endpoint, { ...params, pageToken: data.nextPageToken }, all)) };
  } catch (e) {
    console.error(e);
    if (state !== S || !S.videos) return;
    S.videos = { title, items: [], note: "YouTube error: " + e.message };
  }
  if (tab === "Courses") render();
}

async function ask(q) {
  const state = S, turns = [...S.turns, { role: "user", text: q }];
  S.turns = turns; S.busy = true; S.draft = ""; render();
  try {
    const r = await fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + await user.getIdToken() }, body: JSON.stringify({ turns }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Guide is not reachable (" + r.status + ").");
    state.turns = [...turns, { role: "model", text: data.text }];
  } catch (e) { state.turns = turns.slice(0, -1); state.draft = q; say(e.message, true); }
  state.busy = false;
  if (state === S && tab === "AI Guide") render(true);
}
