// A forgatás minőségőre (csak a falitableten): nézetenként figyeli a két rajz közti időt, és ha a teljes ütem (60 kép/mp) nem megy, egyenletes 30-as ütemre
// vált; ha az sem megy tartósan, a mozgás közbeni felbontást lépteti vissza (fokozatok: constants.js TABLET_MOVING_SCALES). Visszafelé a mozdulat elején
// próbál, legfeljebb 10 percenként egy fokozatot. Semmitől nem függ, így önállóan tesztelhető (tools/test/governor.test.mjs). Állapot: lvl = a felbontás
// fokozata (0 = natív), pace30 = 30-as ütem, n / sum = a gyűlő ablak, at = az utolsó váltás ideje, bad / worst = egymást követő lassú / nagyon lassú
// ablakok.

const WINDOW_FRAMES = 14, SLOW_MS = 45, SLOW_WINDOWS = 3, VERY_SLOW_MS = 56, VERY_SLOW_WINDOWS = 2, PACE30_MS = 19.5, RETRY_MS = 600000;

export const newGovState = () => ({ lvl: 0, pace30: false, n: 0, sum: 0, at: 0, bad: 0, worst: 0 });

// egy forgatási képkocka után (dt = az előző rajz óta eltelt idő); levels = a felbontásfokozatok száma
export function govSample(G, dt, levels, now = performance.now()) {
  if (!(dt > 0 && dt < 400)) { G.n = 0; G.sum = 0; return; } // szünet a mozdulatban (álló ujj): nem minta
  G.n++; G.sum += dt;
  if (G.n < WINDOW_FRAMES && !(G.n >= 4 && G.sum >= 500)) return; // 14 képkocka, de nagyon lassú rajznál már fél másodperc után dönt
  const avg = G.sum / G.n; G.n = 0; G.sum = 0;
  if (!G.pace30) { if (avg > PACE30_MS) { G.pace30 = true; G.at = now; } return; }
  if (G.lvl >= levels - 1) return;
  // A 30-as ütem a tableten 37–39 ms-os ablakátlagot ad, és egy-egy 43–48 ms-os ablak rendszeres (a mozdulat eleje, háttérmunka). A felbontás csak
  // tartós lassúságnál lép vissza: 3 egymást követő 45 ms fölötti ablak (~22 rajz / mp alatt, ~1,5 mp), a legkisebb fokozatra 2 egymást követő 56 ms
  // fölötti. Mérés a Földszinten: natívon 25,3, 0,75×-en 26,2 rajz / mp – ott a visszalépés alig gyorsít, csak lágyít.
  G.worst = avg > VERY_SLOW_MS ? G.worst + 1 : 0;
  G.bad = avg > SLOW_MS ? G.bad + 1 : 0;
  if (G.worst >= VERY_SLOW_WINDOWS) { G.lvl = levels - 1; G.bad = G.worst = 0; G.at = now; }
  else if (G.bad >= SLOW_WINDOWS) { G.lvl++; G.bad = G.worst = 0; G.at = now; }
}

// a mozdulat elején: ha 10 perce nem volt váltás, egy fokozattal vissza a jobb minőség felé
export function govRetry(G, now = performance.now()) {
  if (now - G.at < RETRY_MS || (!G.pace30 && !G.lvl)) return;
  if (G.lvl) G.lvl--; else G.pace30 = false;
  G.at = now; G.n = 0; G.sum = 0; G.bad = G.worst = 0;
}
