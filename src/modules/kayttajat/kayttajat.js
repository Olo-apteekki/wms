// Käyttäjähallinta (ylläpitäjille): kutsut, jäsenet, pääsyn poisto. Ei skriptejä eikä ulkoisia oikeuksia:
// kaikki tapahtuu tietokannan kautta, ja säännöt (firebase/database.rules.json) sallivat kirjoituksen vain ylläpitäjille (admins/<uid>).
// Jäsenyys: members/<uid> = {tunnus, code}; kutsu: invites/<tunnus> = {code, name, t}; nimi: config/accounts/<sähköpostiavain> = nimi.
import { createStore } from "../../lib/store/index.js";
import { loginHtml, doLogin } from "../../lib/auth-ui.js";
import { toLoginEmail, normTunnus, emailKey } from "../../lib/identity.js";
import { esc, $ } from "../../lib/ui.js";

const app = $("app");
let store, user = null;
let st = { loading: true, denied: false, members: {}, invites: {}, accounts: {}, workers: [], error: null, shown: null, authError: null };

const keyOf = (tunnus) => emailKey(toLoginEmail(tunnus));
const toArr = (v) => (Array.isArray(v) ? v : Object.values(v || {})).filter((x) => typeof x === "string" && x);
const newCode = () => { const c = "abcdefghjkmnpqrstuvwxyz23456789"; const b = crypto.getRandomValues(new Uint8Array(8)); return Array.from(b, (x) => c[x % c.length]).join(""); };
const errMsg = (e) => (/permission_denied/i.test(e?.message || "") ? "Ei oikeutta (vain ylläpitäjät)." : "Virhe: " + (e?.message || e));

async function load() {
  st = { ...st, loading: true, error: null };
  render();
  try {
    const [members, invites, claimed, accounts, workers] = await Promise.all([store.get("members"), store.get("invites"), store.get("claimed"), store.get("config/accounts"), store.get("config/workers")]);
    // Odottavat kutsut = kutsut, joita ei ole vielä lunastettu
    const pending = Object.fromEntries(Object.entries(invites || {}).filter(([t]) => !(claimed || {})[t]));
    st = { ...st, loading: false, denied: false, members: members || {}, invites: pending, accounts: accounts || {}, workers: toArr(workers) };
  } catch (e) {
    st = { ...st, loading: false, denied: /permission_denied/i.test(e?.message || ""), error: errMsg(e) };
  }
  render();
}

async function saveWorkers(list) { await store.set("config/workers", [...new Set(list)].sort((a, b) => a.localeCompare(b, "fi"))); }

async function invite(name, tunnus) {
  const code = newCode();
  await store.remove(`claimed/${tunnus}`); // uusi kutsu vapauttaa mahdollisen aiemman lunastuksen
  await store.set(`invites/${tunnus}`, { code, name, t: Date.now() });
  await store.set(`config/accounts/${keyOf(tunnus)}`, name);
  const workers = st.workers.includes(name) ? st.workers : [...st.workers, name];
  await saveWorkers(workers);
  st.shown = { name, tunnus, code };
}

async function revoke({ uid, tunnus, name }) {
  if (uid) await store.remove(`members/${uid}`);
  await store.remove(`invites/${tunnus}`);
  await store.remove(`claimed/${tunnus}`);
  await store.remove(`config/accounts/${keyOf(tunnus)}`);
  if (name) await saveWorkers(st.workers.filter((w) => w !== name));
}

const actions = {
  async add() {
    const name = $("f-name").value.trim();
    const tunnus = normTunnus($("f-tunnus").value || name.split(/\s+/)[0]);
    if (!name || !tunnus) { st.error = "Syötä nimi ja tunnus."; return render(); }
    const taken = Object.values(st.members).some((m) => m.tunnus === tunnus) || st.invites[tunnus];
    if (taken) { st.error = `Tunnus "${tunnus}" on jo käytössä.`; return render(); }
    try { await invite(name, tunnus); await load(); } catch (e) { st.error = errMsg(e); render(); }
  },
  async recode(d) {
    const name = st.invites[d.tunnus]?.name || st.accounts[keyOf(d.tunnus)] || d.tunnus;
    try { await invite(name, d.tunnus); await load(); } catch (e) { st.error = errMsg(e); render(); }
  },
  async revoke(d) {
    const name = st.accounts[keyOf(d.tunnus)] || st.invites[d.tunnus]?.name || "";
    if (!confirm(`Poistetaanko pääsy: ${name || d.tunnus}?\n\nKäyttäjä ei enää pääse sovellukseen. Aiemmat kirjaukset säilyvät. Firebasen tili voidaan poistaa erikseen konsolista, jos tunnus halutaan vapauttaa.`)) return;
    try { await revoke({ uid: d.uid, tunnus: d.tunnus, name }); st.shown = null; await load(); } catch (e) { st.error = errMsg(e); render(); }
  },
  login: async () => { st.authError = await doLogin(store, $("login-email"), $("login-pass")); render(); },
  "hide-code": () => { st.shown = null; render(); },
};

function render() {
  if (store.auth.required && !user) { app.innerHTML = loginHtml(st.authError); return; }
  if (st.loading) { app.innerHTML = `<h1>Käyttäjät</h1><p class="sub">Ladataan…</p>`; return; }
  if (st.denied) { app.innerHTML = `<h1>Käyttäjät</h1><div class="card"><div class="err">Tämä sivu on vain ylläpitäjille. Sinulla ei ole oikeutta nähdä käyttäjälistaa.</div></div>`; return; }

  const rows = [];
  for (const [uid, m] of Object.entries(st.members)) {
    const name = st.accounts[keyOf(m.tunnus)] || (m.tunnus === "yhteinen" ? "Yhteinen laitetili (vanha)" : "—");
    rows.push(`<tr><td>${esc(name)}</td><td class="mono">${esc(m.tunnus)}</td><td><span class="chip">Aktiivinen</span></td>
      <td><button class="danger" data-action="revoke" data-uid="${esc(uid)}" data-tunnus="${esc(m.tunnus)}">Poista pääsy</button></td></tr>`);
  }
  for (const [t, inv] of Object.entries(st.invites)) {
    rows.push(`<tr><td>${esc(inv.name || t)}</td><td class="mono">${esc(t)}</td><td><span class="chip wait">Odottaa aktivointia</span></td>
      <td><button data-action="recode" data-tunnus="${esc(t)}">Uusi koodi</button> <button class="danger" data-action="revoke" data-tunnus="${esc(t)}">Peru</button></td></tr>`);
  }
  const url = new URL("../../aktivoi/", location.href).href;
  app.innerHTML = `<h1>Käyttäjät</h1><p class="sub">Lisää työntekijä, anna hänelle tunnus ja kertakäyttökoodi. Hän aktivoi tunnuksen itse ja valitsee oman salasanan.</p>
    ${st.error ? `<div class="err">${esc(st.error)}</div>` : ""}
    <div class="card"><h2>Lisää käyttäjä</h2>
      <div class="row"><div><label for="f-name">Nimi (esim. Aada K.)</label><input id="f-name" autocomplete="off"></div>
      <div><label for="f-tunnus">Tunnus (oletus: etunimi)</label><input id="f-tunnus" autocapitalize="none" autocomplete="off"></div>
      <button class="primary" data-action="add">Luo kutsu</button></div>
      ${st.shown ? `<div class="invite"><b>Anna käyttäjälle (${esc(st.shown.name)}):</b><br>Osoite: <span class="mono">${esc(url)}</span><br>Tunnus: <span class="mono">${esc(st.shown.tunnus)}</span><br>Aktivointikoodi: <span class="mono">${esc(st.shown.code)}</span>
        <div class="muted">Koodi näytetään vain tässä. Se toimii kerran ja vanhenee, kun tunnus aktivoidaan. <button data-action="hide-code">Piilota</button></div></div>` : ""}</div>
    <div class="card"><h2>Käyttäjät (${rows.length})</h2>${rows.length ? `<table><tr><th>Nimi</th><th>Tunnus</th><th>Tila</th><th></th></tr>${rows.join("")}</table>` : `<p class="muted">Ei vielä käyttäjiä.</p>`}</div>`;
}

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (el && actions[el.dataset.action]) actions[el.dataset.action](el.dataset);
});

(async () => {
  store = await createStore();
  store.auth.onChange((u) => { user = u; if (u) load(); else render(); });
})();
