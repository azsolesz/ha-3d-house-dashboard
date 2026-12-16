// Redőnyök és nyílászárók: a páncélok állása, a nap_<redőny> rétegek súlya (nyitottsági görbe), a nyíló szárnyak.
import { TMP_QUATERNION } from "./camera.js";
import { coverOpenGeom, coverGlassOpen, coverGapOpen } from "../common/cover-motion.js";

const SLAT_GAP_LIGHT = 0.03; // a lógó páncél nyitott lamellarésein átjutó fény (a teljesen nyitott ablak arányában)

export class EngineCoversMixin {
  // a redőnyök állása (engine-sync: a közös mozgásmodellből, common/cover-motion.js – az érték már a folyamatos, csúszó állás); amíg bármelyik
  // mozog, a _glideCovers lépteti képkockánként. saját csúszás nincs: az engine-sync a
  // setCovers előtt mindig átadja a modellt
  setCovers(m) {
    let ch = false;
    for (const [e, f] of m) { if (Math.abs((this.coverShown.get(e) ?? -1) - f) < 0.0005) continue; this.coverShown.set(e, f); this.coverClosed.set(e, f); ch = true; }
    if (this.loaded && (ch || this.coverEntities().some((e) => this.coverMotion?.moving(e)))) { this._applyCovers(); this._dirty = true; this._requestFrame(); }
  }
  // a mozgásmodell léptetése (a _tick hívja): 0 = semmi nem mozog, 1 = mozog, de a kép nem változott (pl. a parancs utáni várakozás – a képkockák
  // mennek tovább, rajzolás nélkül), 2 = változott (újrarajzolás). csak változáskor rajzol – különben a mozgás teljes
  // ablakában (akár 28 mp) minden képkocka újrarajzolna, akkor is, ha az állás nem változott
  _glideCovers() {
    const cm = this.coverMotion;
    if (!cm) return 0;
    const ents = this.coverEntities();
    if (!ents.some((e) => cm.moving(e))) return 0;
    cm.tick();
    let changed = false;
    for (const e of ents) {
      const p = cm.pos(e);
      if (typeof p !== "number") continue;
      const f = Math.min(1, Math.max(0, (100 - p) / 100));
      if (Math.abs((this.coverShown.get(e) ?? -1) - f) < 1e-4) continue;
      this.coverShown.set(e, f); this.coverClosed.set(e, f); changed = true;
    }
    if (changed) this._applyCovers();
    return changed ? 2 : 1;
  }
  // a nap_<redőny> réteg súlya a csomag redőnyönkénti nyitottsági görbéje szerint (kalibracio.nyitottsagi_gorbe,
  // lineáris interpoláció; ha nincs görbe: a nyitottság maga)
  _coverWeight(e, o) {
    const c = this.coverCurve?.[e], X = c?.nyitottsag, Y = c?.suly;
    if (!X || !Y || X.length !== Y.length || X.length < 2) return o;
    if (o <= X[0]) return Y[0];
    for (let i = 1; i < X.length; i++) if (o <= X[i]) return Y[i - 1] + ((Y[i] - Y[i - 1]) * (o - X[i - 1])) / (X[i] - X[i - 1] || 1);
    return Y[Y.length - 1];
  }
  // nyitásérzékelők: isOpen(entitás) → igaz, ha nyitva; a szárny ~0,4 mp alatt nyílik / csukódik (_tick)
  setOpenings(isOpen) {
    this._isOpen = isOpen;
    if (!this.loaded) return;
    let ch = false;
    for (const w of this.openings) { const t = w.sensor && isOpen(w.sensor) ? 1 : 0; if (t !== w.target) { w.target = t; ch = true; } }
    if (ch) this._requestFrame();
  }
  // a görbe 1 − (1 − f)^2,2: nyitáskor lendülettel indul és puhán áll meg, záráskor (f csökken) lassan
  // indul és a végén csukódik be; egyetlen függvény, így irányváltáskor sem ugrik
  _applyOpening(w) { const f = Math.min(1, Math.max(0, w.f)), e = 1 - Math.pow(1 - f, 2.2); TMP_QUATERNION.setFromAxisAngle(w.axis, (e * w.deg * Math.PI) / 180); w.o.quaternion.multiplyQuaternions(TMP_QUATERNION, w.q0); }
  _applyCovers() {
    let all = true;
    // a páncél valódi helye a tekercs-modell szerint (common/cover-motion.js coverOpenGeom – fent gyors, lent lassú; a párkányra érés
    // után csak a lamellák zárnak); a napfény súlya a valódi nyitottságból (a görbe a páncél helyére készült) + a lógó páncél résein átjutó fény
    for (const o of this.covers) { const x = o.userData, f = this.coverShown.get(x.cover) ?? this.coverClosed.get(x.cover) ?? 0; x.f = f; o.position.y = x.y0 + (coverOpenGeom(100 * (1 - f)) / 100) * x.h; if (f > 0.005) all = false; }
    for (const [e, list] of Object.entries(this.sunLayerSlots)) {
      // a fény az ÜVEG szabad részéből jön (a páncél ~28,6 %-nál már az egész üveget takarja, utána a keret előtt megy a
      // párkányig)
      const p = 100 * (1 - (this.coverShown.get(e) ?? this.coverClosed.get(e) ?? 0)), og = coverGlassOpen(p) / 100;
      const g = Math.min(1, this._coverWeight(e, og) + SLAT_GAP_LIGHT * (1 - og) * coverGapOpen(p));
      for (const w of list) this.atlasUniforms[w.a].sN.value[w.slot] = g * w.scale;
    }
    this.allCoversOpen.value = all ? 1 : 0;
  }
}
