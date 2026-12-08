// Yhteinen kirjautumisnäkymä (Firebase-laitetili). Paikallisessa tilassa kirjautumista ei tarvita.
import { esc } from "./ui.js";
import { toLoginEmail } from "./identity.js";

export function loginHtml(error) {
  return `<div class="card"><h1>Kirjaudu</h1><p class="sub">Kirjaudu tunnuksellasi (kerran per laite)</p>
    <div class="mb-12"><label class="label">Käyttäjätunnus (etunimi)</label><input id="login-email" class="text-input" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></div>
    <div class="mb-12"><label class="label">Salasana</label><input id="login-pass" class="text-input" type="password" autocomplete="current-password"></div>
    <button class="btn" data-action="login">Kirjaudu</button>${error ? `<div class="error">${esc(error)}</div>` : ""}
    <p style="font-size:13px;margin:12px 0 0"><a href="../../aktivoi/">Ensimmäinen kerta? Aktivoi tunnus</a></p></div>`;
}

// Palauttaa virheen tekstinä tai null kun onnistui.
export async function doLogin(store, emailEl, passEl) {
  try {
    await store.auth.signIn(toLoginEmail(emailEl.value), passEl.value);
    return null;
  } catch (e) {
    return "Kirjautuminen epäonnistui: " + (e.code || e.message);
  }
}
