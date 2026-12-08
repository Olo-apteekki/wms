// Valitsee tallennuskerroksen: Firebase jos src/config/firebase-config.js sisältää konfiguraation,
// muuten paikallinen (laitekohtainen) tila.
import firebaseConfig from "../../config/firebase-config.js";
import { createMemoryStore } from "./memory.js";

export async function createStore() {
  // ?local=1 pakottaa paikallisen (laitekohtaisen) tilan: testaukseen ja esittelyyn. Ei pääsyä Firebase-dataan.
  if (typeof location !== "undefined" && new URLSearchParams(location.search).get("local") === "1") return createMemoryStore();
  // ?fb=test: erillinen Firebase-testiprojekti (vain paikallinen kehitys; tiedosto testi/firebase-config.test.js ei kuulu julkaisuun)
  if (typeof location !== "undefined" && new URLSearchParams(location.search).get("fb") === "test" && location.hostname === "localhost") {
    const { createFirebaseStore } = await import("./firebase.js");
    const { default: testConfig } = await import("/testi/firebase-config.test.js");
    return createFirebaseStore(testConfig);
  }
  if (firebaseConfig) {
    const { createFirebaseStore } = await import("./firebase.js");
    return createFirebaseStore(firebaseConfig);
  }
  return createMemoryStore();
}

// Päivämäärä Suomen ajassa (YYYY-MM-DD). Vanhoissa apeissa käytettiin UTC:tä, jolloin päivä vaihtui klo 02/03.
export function todayKey(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(date);
}
