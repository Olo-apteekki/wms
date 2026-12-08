// Käyttäjän tunnistus: työntekijälista ja henkilökohtainen tili.
//
// Tiedot eivät ole repossa (julkinen), vaan Firebasessa (vain kirjautuneille, kirjoitus vain ylläpitotyökalusta/konsolista):
//   config/workers  = ["Aada K.", "Anton T."]  → nimivalinta yhteiselle laitetilille
//   config/accounts = { "aada@wms,olo-apteekki,invalid": "Aada K." }  → avain = tilin sähköposti pienillä kirjaimilla, piste → pilkku
//     (tunnus "aada" muuttuu osoitteeksi aada@wms.olo-apteekki.invalid, ks. toLoginEmail). Kun kirjautunut sähköposti on kartassa,
//     nimi tulee tilistä (lukittu, ei nimivalintaa). Ylläpito: integraatiot/kayttajahallinta.gs.
// Jos polkuja ei saada luettua (säännöt eivät vielä julkaistu, paikallinen tila), käytetään mukana tulevaa esimerkkilistaa.
import { WORKERS as FALLBACK } from "../config/workers.js";

// Tunnus kirjoitetaan etunimellä ("aada"): Firebase tarvitsee sähköpostin muotoisen tunnuksen, joten appi lisää päätteen.
// Oikea sähköposti (sisältää @) kelpaa sellaisenaan (yhteinen laitetili).
export const LOGIN_DOMAIN = "wms.olo-apteekki.invalid";
export function toLoginEmail(input) {
  const s = String(input || "").trim().toLowerCase();
  if (s.includes("@")) return s;
  const name = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.-]+/g, "");
  return name ? `${name}@${LOGIN_DOMAIN}` : "";
}

// Tunnus kutsuille ja jäsenyyksille (tietokannan avain): vain a–z, 0–9 ja viiva.
export const normTunnus = (t) => String(t || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9-]+/g, "");

export const emailKey =(email) => String(email || "").trim().toLowerCase().replace(/[.#$/[\]]/g, ",");

// Palauttaa { workers: [nimet], me: nimi|null }. `me` on asetettu vain, jos kirjautunut tili on tilikartassa.
export async function loadIdentity(store, user) {
  let list = null, accounts = null;
  try { list = await store.get("config/workers"); } catch { list = null; }
  try { accounts = await store.get("config/accounts"); } catch { accounts = null; }
  const names = (Array.isArray(list) ? list : Object.values(list || {})).filter((v) => typeof v === "string" && v);
  const workers = [...new Set(names.length ? names : FALLBACK)].sort((a, b) => a.localeCompare(b, "fi"));
  const me = user?.email && accounts ? accounts[emailKey(user.email)] || null : null;
  return { workers, me };
}
// Nimivalinta tai (lukitulla tilillä) vain nimi + "Vaihda käyttäjä". Palauttaa HTML:n; `change` = data-change-arvo.
export function workerFieldHtml({ workers, currentWorker, locked, change = "worker", selectId = "worker-select", selectClass = "select", label = "Käyttäjä" }, esc) {
  if (locked) {
    return `<div class="mb-12"><label class="label">${esc(label)}</label>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;background:#f4f9f7;border:1px solid #c9e0d8">
        <b>👤 ${esc(currentWorker)}</b><button type="button" class="btn-sm btn-outline" data-action="sign-out" style="font-size:12px;padding:4px 10px">Vaihda käyttäjä</button></div></div>`;
  }
  return `<div class="mb-12"><label class="label">${esc(label)}</label>
    <select id="${selectId}" class="${selectClass}" data-change="${change}">
      <option value="">— Valitse —</option>
      ${workers.map((w) => `<option value="${esc(w)}"${w === currentWorker ? " selected" : ""}>${esc(w)}</option>`).join("")}
    </select></div>`;
}
