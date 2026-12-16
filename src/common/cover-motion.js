// =====================================================================================================================
// cover-motion.js – a redőnyök folyamatos mozgása a felületen: szépen látszik, nincs ugrálás.
// A 3D-s ház (engine/covers.js), a szobaablak redőnyblokkja, a Redőnyök oldal és a szobapanel ugyanezt használja.
//
// Mért viselkedés (vendégszoba 1, Zigbee-modul – a többi redőny ugyanilyen modul):
//   - a parancs pillanatában a current_position azonnal a CÉLRA ugrik (pl. 100 → 0), és a sensor.<név>_moving „reverse” / „forward” lesz;
//   - menet közben 5 mp-enként jön a valódi állás (73 → 45 → 16), a cover állapota „closing” / „opening”;
//   - a végén a végső állás, „open” / „closed”, a moving „stop”; a teljes út ~18,5 mp (≈ 5,4 %/mp) mindkét irányban.
// Az Adaptive Cover Pro futásidő-kalibrációja egyezik ezekkel (pl. vendégszoba 1: 17,68 mp); a dashboard a saját, irányonkénti
// profilját használja (PROFILES), az ACP-ét nem olvassa.
// Ebből a modell: a megjelenített állás a motor indulási késése után a cél felé a redőny mért sebességével halad (PROFILES), lágy indulással
// és megállással; a menet közbeni valódi értékek csak finoman (≈ 0,4 mp alatt) igazítanak rajta, nem rántják vissza. A sebesség két köztes
// érték közötti útból finomodik (localStorage, a profil ±20 %-án belül).
//
//   const m = coverMotion();            // közös példány az oldalon (window-on), több csomag is ugyanazt látja
//   m.ingest(hass, ["cover.x", ...]);   // hass-frissítéskor
//   m.tick();                           // képkockánként; igaz, amíg valamelyik mozog
//   m.pos("cover.x")                    // a megjelenítendő állás, 0 (lent) … 100 (fent), tört szám
//   m.dir("cover.x")                    // "up" / "dn" / "" – mozog-e (a modell szerint)
//   m.onFrame(fn)                       // feliratkozás: a közös rAF-hurok hívja, amíg bármi mozog (a felület-elemeknek)
// =====================================================================================================================
import { calm } from "./animations.js";
import { reportError } from "./error-report.js";
import { E } from "./model/entities.js";

// egy hibás képkocka-feliratkozó ne állítsa le a többit, de ne is maradjon csendben: konzolra és a HA-ba, hibánként egyszer
// (képkockánként futna – a jelentő maga is csak egyszer küldi, a konzolra itt szűrünk)
const failed = new Set();
const subscriberFailed = (e) => {
  const k = String(e?.message || e);
  if (!failed.has(k)) { failed.add(k); console.error("haz-3d: redőnymozgás – feliratkozó", e); }
  reportError("redőnymozgás", "képkocka-feliratkozó", e);
};

// A páncél valódi helye (a hálószobában MÉRVE). A modul százaléka IDŐARÁNYOS, a páncél viszont nem egyenletesen
// ereszkedik: a motor állandó fordulattal teker, a tekercs fent vastag (gyors), lent vékony (lassú) – a sebesség (cm / %) a % lineáris függvénye.
// Mérőszalaggal (az üveg tetejétől a páncél aljáig, 100 %-ról egyben leengedve): 90 % → 21 cm, 75 % → 48, 50 % → 93, 30 % → 120 cm; 100 %-on
// az üveg szabad, 19 %-nál ér a párkányra. Illesztés: v(p) = 0,989 + 0,01127·p cm/% (fent 2,1, lent 1,2) – max. 1 cm eltérés; 19 %-nál 134 cm
// (a párkány). Az üveg 122 cm (mérve): ~28,6 %-nál takarja teljesen, onnan még 12 cm a keret előtt a párkányig; 19 % alatt a
// páncél a párkányon áll, csak a lamellák zárnak össze. Mindenhol ugyanolyan redőny van – a görbe az üveg
// magasságára normálva mindegyikre (a nappali 1,2 m-es ablakára a tekercs-fizika szerint ~1 %-on belül ugyanez).
const DROP = { a: 0.989, b: 0.01127, touch: 19 };
const dropCm = (p) => { const q = Math.min(100, Math.max(DROP.touch, p)); return DROP.a * (100 - q) + (DROP.b * (100 * 100 - q * q)) / 2; };
const DROP_TOTAL = dropCm(DROP.touch); // ~134 cm
const GLASS_CM = 122; // az üveg magassága (a hálószobában mérve)
// az ablak hány %-a szabad (a páncél alja hol van): 100 = fent, 0 = a párkányon (a redőnyök mind egyformák)
export const coverOpenGeom = (p) => (p <= DROP.touch ? 0 : Math.min(100, Math.max(0, 100 - (dropCm(p) / DROP_TOTAL) * 100)));
// az ÜVEG hány %-a szabad (kilátás, beeső fény): ~28,6 % alatt 0 – a felületek rajza és a 3D napfénye ezt használja
export const coverGlassOpen = (p) => Math.min(100, Math.max(0, 100 - (dropCm(p) / GLASS_CM) * 100));
// visszafelé: hány % kell a modulnak, hogy az üveg g %-a legyen szabad (g ≤ 0: teljesen zárva, 0 %); a húzható rajzokhoz
export const coverModuleForGlass = (g) => {
  if (g <= 0) return 0;
  if (g >= 100) return 100;
  let lo = DROP.touch, hi = 100;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (coverGlassOpen(m) < g) lo = m; else hi = m; }
  return Math.round((lo + hi) / 2);
};
// a lamellarések nyitottsága: 1 = nyitva (a páncél lóg), 0 = összezárva (p = 0); lent a sebesség közel állandó, így időarányos
export const coverGapOpen = (p) => (p >= DROP.touch ? 1 : Math.max(0, p) / DROP.touch);

const DEFAULT_SPEED = 5.4; // %/mp – ismeretlen redőnyre (a profil nélküliekre)
const DEFAULT_DELAY = 0.55; // mp – a parancstól a tényleges indulásig
const ACCEL_S = 0.35; // ennyi idő alatt gyorsul fel / lassul le (lágy indulás és megállás)
const CORR_S = 0.4; // a menet közbeni valódi érték eltérését ennyi idő alatt dolgozza le
const SIGNAL_S = 0.15; // a parancs után ennyivel jön a beugró cél / a moving jel (mérve: 0,09–0,16 mp)
const SPEED_KEY = "house:cover-speed2";
// Mért profilok (a redőnymodulok MQTT-s újrakalibrálása és az Adaptive Cover Pro futásidő-kalibrációja UTÁN; mind a hat redőny
// 100 → 0 → 100, a köztes pontokra illesztett egyenes – max. eltérés 0,5 %): v = %/mp, delay = mp a parancstól a kiinduló állás elhagyásáig.
// Csak az újrakalibrálás utáni mérés érvényes (előtte a vendégszoba 2 hibás köztes értéket adott: 5 mp-nél 46 %).
const PROFILES = {
  [E.coverLiving]: { dn: { v: 6.01, delay: 0.47 }, up: { v: 5.89, delay: 0.55 } },
  [E.coverStudy]: { dn: { v: 5.81, delay: 0.64 }, up: { v: 5.70, delay: 0.59 } },
  [E.coverGuest1]: { dn: { v: 5.70, delay: 0.45 }, up: { v: 5.71, delay: 0.54 } },
  [E.coverGuest2]: { dn: { v: 5.55, delay: 0.53 }, up: { v: 5.50, delay: 0.54 } },
  [E.coverHall]: { dn: { v: 5.10, delay: 0.55 }, up: { v: 5.01, delay: 0.73 } },
  [E.coverChild]: { dn: { v: 4.66, delay: 0.67 }, up: { v: 4.39, delay: 0.32 } },
};

class CoverMotion {
  constructor() {
    this._c = new Map(); // entitás → { q, v, g, dir, corr, t0, p0, hold, cmdAt, meas, lastPos, lastState, lastMove }
    this._subs = new Set();
    this._raf = 0;
    this._last = 0;
    try { this._speed = JSON.parse(localStorage.getItem(SPEED_KEY) || "{}") || {}; } catch (e) { this._speed = {}; }
  }

  // sebesség (%/mp): a profil, ha a menet közben tanult érték van, az (a profil ±20 %-án belül); ismeretlen redőnynél az alapérték
  _sp(e, dir) {
    const k = dir > 0 ? "up" : "dn", pv = PROFILES[e]?.[k]?.v, lv = this._speed[`${e}|${k}`];
    return lv && (!pv || Math.abs(lv - pv) <= pv * 0.2) ? lv : pv || lv || DEFAULT_SPEED;
  }
  _delay(e, dir) { return PROFILES[e]?.[dir > 0 ? "up" : "dn"]?.delay ?? DEFAULT_DELAY; }
  // az indulási késés hátralévő része (a jel már SIGNAL_S-mal a parancs után jött; a lágy indulás fele is késleltet)
  _holdFor(e, dir, now) { return now + Math.max(0, this._delay(e, dir) - SIGNAL_S - ACCEL_S / 2) * 1000; }

  // a hass állapotából: új parancs (cél), menet közbeni érték (igazítás + sebességtanulás), megállás (végső állás)
  ingest(hass, entities) {
    const now = performance.now();
    let any = false;
    for (const e of entities) {
      const s = hass?.states[e];
      if (!s) continue;
      const na = s.state === "unavailable" || s.state === "unknown";
      const r = typeof s.attributes.current_position === "number" ? s.attributes.current_position : s.state === "closed" ? 0 : 100;
      const ms = hass.states[e.replace(/^cover\./, "sensor.") + "_moving"]?.state;
      const mv = s.state === "opening" || ms === "forward" ? 1 : s.state === "closing" || ms === "reverse" ? -1 : 0;
      const c = this._c.get(e);
      if (!c || na || calm()) { // első érték, elérhetetlen vagy csökkentett mozgás: azonnal
        // sync: a megjelenített állás a valódi (nyugalomban látta) – ha menet közben kapcsolódott be, az érték csak a beugró cél lehet, ilyenkor
        // az első valódi köztes értéket fenntartás nélkül elfogadja
        this._c.set(e, { q: r, v: 0, g: r, dir: mv, corr: 0, t0: mv ? now : 0, p0: r, hold: 0, cmdAt: -1e9, meas: null, sync: !mv && s.state !== "opening" && s.state !== "closing", lastPos: r, lastState: s.state, lastMove: mv });
        continue;
      }
      if (c.lastPos === r && c.lastState === s.state && c.lastMove === mv) continue;
      const done = () => { c.lastPos = r; c.lastState = s.state; c.lastMove = mv; any = true; };
      const resting = s.state !== "opening" && s.state !== "closing";
      const near = Math.abs(r - c.q) <= Math.max(12, this._sp(e, mv || Math.sign(r - c.q) || 1) * 3);
      // megállás: a cover már nyugalmi állapotú (open / closed), az új érték a megjelenített közelében van – a moving jel még „forward” / „reverse”
      // lehet (pár száz ms-mal később vált „stop”-ra; a Stop gombnál és a végálláson is így jön)
      // a cél maga a megállási érték, igazítás nélkül (ha a cél ÉS az igazítás is r felé húzna: kétszeres út, visszarugózás –
      // 50 → 40 %-nál 38,3-ig); az ellenirányú sebesség nullázódik
      if (mv && resting && r !== c.lastPos && (near || !c.sync) && c.dir) { c.dir = 0; c.g = r; c.corr = 0; if (c.v * (r - c.q) < 0) c.v = 0; c.hold = 0; c.sync = true; done(); continue; }
      const started = mv && mv !== c.dir && mv !== c.lastMove;
      if (started) {
        c.dir = mv; c.t0 = now; c.p0 = c.q; c.meas = null;
        if (now - c.cmdAt > 1500) { c.cmdAt = now; c.hold = this._holdFor(e, mv, now); } // a beugró cél nélkül indult (pl. fali kapcsoló)
        if ((c.g - c.q) * mv <= 0.5) c.g = mv > 0 ? 100 : 0;
      }
      if (mv) {
        const ahead = (r - c.q) * mv; // pozitív: a mozgás irányában előttünk van
        if (r !== c.lastPos || started) {
          // a mozgás irányában messze előttünk, a parancs után 1,5 mp-en belül: ez a cél (a parancskor beugró érték); később a nagy ugrás hibás
          // köztes érték (a vendégszoba 2 modulja 5 mp-nél 46 %-ot küld 75 % helyett) – az nem cél, és igazításnak sem jó
          if (ahead > this._sp(e, mv) * 1.2 + 4 && (started || now - c.cmdAt < 1500)) c.g = r;
          else if (!started && (near || !c.sync)) {
            // menet közbeni valódi érték: finom igazítás (nem ugrik); a sebesség két egymást követő érték közötti útból tanul
            const wasSync = c.sync;
            if (wasSync) c.corr = r - c.q; else { c.q = r; c.v = 0; c.corr = 0; c.sync = true; } // bekapcsolódáskor: azonnal a valódi állásra
            // soron kívüli érték (a modul menet közben 5 mp-enként küld; megálláskor – Stop, fali kapcsoló, elért cél – azonnal): itt áll meg.
            // Csak ha a modell már szinkronban volt (bekapcsolódáskor az első érték bármikor jöhet)
            if (wasSync && (now - (c.meas?.t ?? c.t0)) / 1000 < 4) { c.g = r; c.corr = 0; c.dir = 0; }
            if (c.meas) { const dt = (now - c.meas.t) / 1000; if (dt > 3 && dt < 8 && Math.abs(r - c.meas.p) > 8) this._learn(e, mv, Math.abs(r - c.meas.p) / dt); }
            c.meas = { t: now, p: r };
          } // a nagyon eltérő köztes érték (pl. a vendégszoba 2 hibás 46 %-a) figyelmen kívül marad
        }
      } else {
        // áll: a végső állás a cél. A parancskor a beugró cél pár ms-mal a moving jel ELŐTT jön: ha messze van, ez egy indulás – a motor
        // késésével indul (a moving jel nem indítja újra)
        if (!near && Math.abs(r - c.lastPos) > 0.5 && c.sync) { c.cmdAt = now; c.hold = this._holdFor(e, Math.sign(r - c.q), now); }
        else c.sync = true; // nyugalmi végső érték: a valódi állás
        c.dir = 0; c.g = r; c.corr = 0;
      }
      done();
    }
    if (any) this._kick();
  }

  _learn(e, dir, v) {
    const k = `${e}|${dir > 0 ? "up" : "dn"}`, pv = PROFILES[e]?.[dir > 0 ? "up" : "dn"]?.v;
    if (!(v > 1.5 && v < 20) || (pv && Math.abs(v - pv) > pv * 0.2)) return;
    const old = this._sp(e, dir), nv = old * 0.8 + v * 0.2;
    if (Math.abs(nv - old) < 0.02) return;
    this._speed[k] = Math.round(nv * 100) / 100;
    try { localStorage.setItem(SPEED_KEY, JSON.stringify(this._speed)); } catch (er) { /* nem baj */ }
  }

  // léptetés a valódi eltelt idővel: ritka hívásnál (lassú képkockák, háttérbe tett lap) is pontos – az időt 50 ms-os lépésekre bontja
  // Egy hívás nem korlátozza 0,1 mp-re (különben lassú képkockáknál a rajz lemaradna a redőnytől). Igaz, amíg bármi mozog
  tick(now = performance.now()) {
    if (this._last && now < this._last) now = this._last; // az idő nem léphet vissza (a rAF-időbélyeg korábbi lehet a performance.now()-nál)
    let rest = Math.min(120, Math.max(0, (now - (this._last || now)) / 1000));
    this._last = now;
    let moving = false;
    for (const c of this._c.values()) if (Math.abs(c.g - c.q) >= 0.05 || c.corr || Math.abs(c.v) >= 0.05) moving = true;
    if (!moving) return false;
    let t = now - rest * 1000;
    while (rest > 1e-6) { const h = Math.min(0.05, rest); t += h * 1000; this._step(h, t); rest -= h; }
    for (const c of this._c.values()) if (Math.abs(c.g - c.q) >= 0.05 || c.corr || Math.abs(c.v) >= 0.05) return true;
    return false;
  }

  // egy kis lépés (dt mp, t: a lépés végének ideje): a sebesség a cél felé gyorsul (ACCEL_S alatt a teljesre), a cél előtt lassul; az igazítás lecseng
  _step(dt, t) {
    for (const [e, c] of this._c) {
      const d = c.g - c.q, sp = this._sp(e, c.dir || Math.sign(d));
      if (Math.abs(d) < 0.05 && !c.corr && Math.abs(c.v) < 0.05) { c.q = c.g; c.v = 0; continue; }
      if (c.hold && t < c.hold && !c.corr) continue; // a motor indulási késése: még áll
      c.hold = 0;
      const vt = Math.sign(d) * Math.min(sp, Math.abs(d) / ACCEL_S), a = sp / ACCEL_S;
      c.v += Math.max(-a * dt, Math.min(a * dt, vt - c.v));
      let step = c.v * dt;
      if (Math.abs(step) > Math.abs(d)) step = d;
      c.q += step;
      if (c.corr) {
        const k = c.corr * (1 - Math.exp(-dt / CORR_S));
        c.q += k; c.corr -= k;
        if (Math.abs(c.corr) < 0.05) c.corr = 0;
      }
      c.q = Math.min(100, Math.max(0, c.q));
    }
  }

  // a moving jel legfeljebb a teljes út ideje + 10 mp-ig számít mozgásnak (ha beragadna, ne rajzoljon feleslegesen a 3D)
  _dirOn(e, c) { return !!c.dir && performance.now() - c.t0 < (100 / this._sp(e, c.dir) + 10) * 1000; }
  // a felületről kért megállítás (Stop gomb): a redőny ~0,1 mp múlva áll meg – a rajz ott áll meg lágyan, nem fut túl (a megállás jelzése csak
  // ~0,6 mp-cel később jön; addig a modell továbbmenne, majd visszalépne). A végső érték utána a szokásos módon igazít
  stop(entities) {
    for (const e of [].concat(entities || [])) {
      const c = this._c.get(e);
      if (!c || !(Math.abs(c.v) > 0.05 || c.dir)) continue;
      c.g = Math.min(100, Math.max(0, c.q + c.v * 0.1)); c.dir = 0; c.hold = 0; c.corr = 0;
    }
    this._kick();
  }

  pos(e) { return this._c.get(e)?.q; }
  // a cél: amíg mozog, ahová tart (a parancskor beugró érték, vagy a végállás); nyugalomban a mostani állás. A csúszka gombja / a
  // célvonal ezt mutatja, a valódi helyzet (pos) külön látszik – húzás után a gomb nem ugrik vissza
  target(e) { const c = this._c.get(e); return !c ? undefined : this.moving(e) ? c.g : c.q; }
  dir(e) {
    const c = this._c.get(e);
    if (!c) return "";
    const on = this._dirOn(e, c);
    // irány: a valódi menet (moving jel), vagy 3 %-nál hosszabb hátralévő út; a megállás utáni pici beállás (tized százalékok) nem „nyílik / záródik”
    return (on && c.dir > 0) || (Math.abs(c.g - c.q) > 3 && c.g > c.q) ? "up" : (on && c.dir < 0) || (Math.abs(c.g - c.q) > 3 && c.g < c.q) ? "dn" : "";
  }
  moving(e) { const c = this._c.get(e); return !!c && (Math.abs(c.g - c.q) > 0.05 || !!c.corr || this._dirOn(e, c)); }

  // a felület-elemeknek: közös rAF-hurok, amíg bármi mozog (a 3D-s motor a saját képkockájában hívja a tick-et, nem ezt)
  onFrame(fn) { this._subs.add(fn); this._kick(); return () => this._subs.delete(fn); }
  _kick() {
    if (this._raf || !this._subs.size) return;
    const loop = (t) => {
      this._raf = 0;
      const m = this.tick(t);
      for (const fn of this._subs) { try { fn(); } catch (e) { subscriberFailed(e); } }
      if (m && this._subs.size) this._raf = requestAnimationFrame(loop);
    };
    this._last = performance.now();
    this._raf = requestAnimationFrame(loop);
  }
}

// közös példány (egy tanult sebesség, egy hurok). Modulszintű: a kártyák és a dashboard egy közös fordítás, egy
// modulpéldánnyal (house-shared-*.js); a szobapanel külön eszközön fut
let shared = null;
export const coverMotion = () => (shared ||= new CoverMotion());
