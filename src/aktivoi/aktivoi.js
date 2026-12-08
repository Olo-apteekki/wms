// Tunnuksen aktivointi: käyttäjä saa ylläpidolta tunnuksen ja kertakäyttöisen koodin, valitsee oman salasanan ja liittyy jäseneksi.
// Tili luodaan Firebase Authiin (sähköposti = tunnus@wms.olo-apteekki.invalid); pääsy tietokantaan tulee jäsenyydestä (members/<uid>),
// jonka säännöt myöntävät vain voimassa olevalla kutsukoodilla. Ks. firebase/KAYTTAJAHALLINTA.md.
import { createStore } from "../lib/store/index.js";
import { toLoginEmail, normTunnus } from "../lib/identity.js";
import { esc, $ } from "../lib/ui.js";

const box = $("box");
let store, busy = false, msg = null;

function render() {
  if (store.kind === "local") { box.innerHTML = `<h1>Aktivoi tunnus</h1><p class="sub">Paikallisessa tilassa (?local=1) tunnuksia ei tarvita.</p>`; return; }
  box.innerHTML = `<h1>Aktivoi tunnus</h1><p class="sub">Syötä ylläpidolta saamasi tunnus ja koodi ja valitse itsellesi salasana (vähintään 8 merkkiä).</p>
    <label for="t">Tunnus</label><input id="t" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username">
    <label for="c">Aktivointikoodi</label><input id="c" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">
    <label for="p1">Oma salasana</label><input id="p1" type="password" autocomplete="new-password">
    <label for="p2">Salasana uudelleen</label><input id="p2" type="password" autocomplete="new-password">
    <button id="go" ${busy ? "disabled" : ""}>${busy ? "Aktivoidaan…" : "Aktivoi"}</button>
    ${msg ? `<div class="${msg.ok ? "ok" : "err"}">${esc(msg.text)}</div>` : ""}`;
  $("go").onclick = activate;
}

const ERR = {
  "auth/weak-password": "Salasana on liian heikko (vähintään 8 merkkiä).",
  "auth/operation-not-allowed": "Tunnusten luonti ei ole käytössä Firebasessa. Kysy ylläpidolta.",
  "auth/network-request-failed": "Ei verkkoyhteyttä.",
  "PERMISSION_DENIED": "Koodi ei kelpaa tälle tunnukselle (tai tunnus on jo aktivoitu). Tarkista koodi ja tunnus.",
};
const errText = (e) => ERR[e.code] || (/permission_denied/i.test(e.message || "") ? ERR.PERMISSION_DENIED : "Virhe: " + (e.code || e.message));

async function activate() {
  const tunnus = normTunnus($("t").value), code = $("c").value.trim().toLowerCase(), p1 = $("p1").value, p2 = $("p2").value;
  if (!tunnus || !code) { msg = { text: "Syötä tunnus ja aktivointikoodi." }; render(); return; }
  if (p1.length < 8) { msg = { text: "Salasanan pitää olla vähintään 8 merkkiä." }; render(); return; }
  if (p1 !== p2) { msg = { text: "Salasanat eivät täsmää." }; render(); return; }
  busy = true; msg = null; render();
  const email = toLoginEmail(tunnus);
  try {
    try { await store.auth.register(email, p1); }
    catch (e) {
      // Tili voi olla jo olemassa aiemmin keskeytyneestä aktivoinnista: kirjaudutaan samalla salasanalla ja yritetään liittymistä uudelleen
      if (e.code !== "auth/email-already-in-use") throw e;
      try { await store.auth.signIn(email, p1); }
      catch { throw Object.assign(new Error("tunnus varattu"), { code: "x", custom: "Tunnus on jo käytössä toisella salasanalla. Jos se ei ole sinun, ota yhteys ylläpitoon." }); }
    }
    await store.auth.claimMember(tunnus, code);
    msg = { ok: true, text: "Tunnus aktivoitu! Siirrytään sovellukseen…" }; busy = false; render();
    setTimeout(() => { location.href = "../../"; }, 1200);
  } catch (e) {
    busy = false;
    msg = { text: e.custom || errText(e) };
    render();
  }
}

(async () => { store = await createStore(); render(); })();
