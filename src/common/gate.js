// Kapu állása (%) élőben – közös a dokk Kapu-csempéjének (house-dashboard) és a kapucsengő-kártyának (house-cards). nem a
// kamera-osztályozó (sensor.gate_position_camera) értékét mutatjuk (mozgás közben 3–7 mp-et késik és 10%-os lépésekben, gyakran
// kihagyva ugrál), hanem a HA kapumodelljéből számolunk: a sensor.gate_position „modell” attribútuma és a kapu
// állapotváltásának ideje. A modellt a Frigate-felvételekből mértük képkockánként és élő próbával: végállásból 0,6, megállás
// után 0,16 mp-cel indul, a gyors szakasz időarányos, a végállás előtt a vezérlő lassít (szünet + kúszás). Ha a modell-szenzor
// nincs meg, a régi viselkedés marad (a position entitás értéke).

const DIRS = { "Nyílik": "nyit", "Záródik": "zar" };
const clamp = (p) => Math.max(0, Math.min(100, p));

function params(p0, dir, M) {
  const m = M[dir], s = dir === "nyit" ? 1 : -1, end = s > 0 ? 100 : 0, start = s > 0 ? 0 : 100;
  const q = clamp(+p0 || 0);
  const v = Math.abs(m.gyors_vege - start) / m.gyors_ido, vc = Math.abs(end - m.gyors_vege) / m.kuszas;
  const k = s * (q - start) <= 0 ? m.kesleles : (m.kesleles_megallasbol ?? m.kesleles); // végállásból / megállás után
  const df = Math.max(s * (m.gyors_vege - q), 0);
  return { m, s, end, q, v, vc, k, df, tf: df / v };
}

// Állás (%) a mozgás kezdete (az állapotváltás) után t mp-cel; p0 = kiinduló állás, dir = "nyit" / "zar", M = modell.
// Ugyanaz, mint a kapu.jinja kapu_allas makrója.
export function gateModelPos(p0, dir, t, M) {
  const { m, s, end, q, v, vc, k, df, tf } = params(p0, dir, M);
  const tau = t - k;
  let p;
  if (tau <= 0) p = q;
  else if (tau <= tf) p = q + s * v * tau;
  else {
    const pc = df > 0 ? m.gyors_vege : q, t2 = tau - tf - (df > 0 ? m.szunet : 0), dc = Math.max(s * (end - pc), 0);
    p = pc + s * Math.min(dc, Math.max(vc * t2, 0));
  }
  return clamp(p);
}

// Hány mp-cel az állapotváltás után ér végállásba – a kapu.jinja kapu_menetvege makrója
export function gateTravelEnd(p0, dir, M) {
  const { m, s, end, q, v, vc, k, df } = params(p0, dir, M);
  const pc = df > 0 ? m.gyors_vege : q, dc = Math.max(s * (end - pc), 0);
  return k + df / v + (df > 0 ? m.szunet : 0) + dc / vc;
}

// A helyi óra eltérése a HA órájától (ms): a változó entitások beérkezése − last_updated legkisebb értéke (≈ óraeltérés + a
// websocket legrövidebb útja). Percenkénti minimum az utolsó 10 percből; a két csomag (dashboard, kártyák) közösen használja.
// Az Android csak 2 mp feletti eltérésnél állítja az órát, ezért a tablet órája akár ±2 mp-et is téved – ez 9%-ot jelentene. A
// set hass hívja (legfeljebb mp-enként egyszer mintavételez).
const CLK = (globalThis.__houseGateClock ||= { b: [], prev: null, t: 0 });
export function noteHassClock(h) {
  const st = h?.states, now = Date.now();
  if (!st || st === CLK.prev || now - CLK.t < 1000) return;
  const prev = CLK.prev;
  CLK.prev = st; CLK.t = now;
  if (!prev) return;
  let best = Infinity, n = 0;
  for (const k in st) {
    const o = st[k];
    if (o === prev[k] || !o?.last_updated) continue;
    const d = now - Date.parse(o.last_updated);
    if (d < best) best = d;
    if (++n >= 40) break;
  }
  if (!isFinite(best) || Math.abs(best) > 60000) return;
  const b = CLK.b, bucket = Math.floor(now / 60000), last = b[b.length - 1];
  if (last && last[0] === bucket) { if (best < last[1]) last[1] = best; }
  else { b.push([bucket, best]); while (b.length > 10) b.shift(); }
}
const clockSkew = () => (CLK.b.length ? Math.min(...CLK.b.map((x) => x[1])) : null);

// A kapu állapotváltásának helyi ideje (ms): a HA időbélyege + a becsült óraeltérés. Amíg nincs becslés (a lap betöltése utáni
// első másodpercek): ha a változást élőben látjuk (a HA időbélyege és a helyi óra 0,7 mp-en belül, vagy a helyi óra legfeljebb
// 2 mp-cel késik), a beérkezés ideje − 50 ms; különben a HA időbélyege.
const _seen = new Map();
function localT0(lc, now) {
  let t = _seen.get(lc);
  if (t === undefined) {
    const srv = Date.parse(lc), sk = clockSkew();
    t = sk != null ? srv + sk : now - srv > -2000 && now - srv < 700 ? now - 50 : srv;
    _seen.set(lc, t);
    if (_seen.size > 16) _seen.delete(_seen.keys().next().value);
  }
  return t;
}

// Az utoljára mutatott mozgás (a megállás pillanatára: a HA a megállási állást pár ms-mal az állapotváltás után írja be)
let _last = null;

// { pos: állás % (NaN, ha nem tudni), moving: mozog-e, settle: megállás utáni átmenet (a HA értékére vár) – e kettő alatt
// 5×/mp frissíteni kell –, live: a modellből számolt-e }
export function gatePos(h, gate, now = Date.now()) {
  const so = h?.states[gate?.state], s = so?.state;
  const mo = gate?.model ? h?.states[gate.model] : undefined, M = mo?.attributes?.modell;
  const p0 = parseFloat(mo?.state);
  if (!M?.nyit || !M?.zar || !isFinite(p0)) {
    const p = parseFloat(h?.states[gate?.position]?.state);
    return { pos: isFinite(p) ? clamp(p) : NaN, moving: false, live: false };
  }
  const dir = DIRS[s];
  if (dir) {
    const t0 = localT0(so.last_changed, now), t = (now - t0) / 1000;
    _last = { t0, p0, dir };
    // ha az állapot a számolt végállás után sem vált (pl. HA-újraindítás mozgás közben), nem frissítünk tovább hiába
    return { pos: gateModelPos(p0, dir, t, M), moving: t < gateTravelEnd(p0, dir, M) + 1, live: true };
  }
  if (s?.startsWith("Megállt")) {
    const ts = localT0(so.last_changed, now), L = _last;
    // a HA még nem írta be a megállási állást (a modell-szenzor az állapotváltás előtt változott utoljára): a mutatott mozgásból
    // számolunk, ugyanúgy, mint a kapu.jinja kapu_megallt makrója (a szárny még „megallas” mp-ig megy). Csak akkor, ha a megállás
    // ennek a mozgásnak az idejére esik (különben pl. a kamerás igazítás „Megállt”-ja egy órákkal korábbi mozgás végét mutatná), és
    // legfeljebb 2 mp-ig.
    if (L && Date.parse(mo.last_changed) < Date.parse(so.last_changed) && now - ts < 2000 && ts >= L.t0
      && (ts - L.t0) / 1000 <= gateTravelEnd(L.p0, L.dir, M) + 1)
      return { pos: gateModelPos(L.p0, L.dir, (ts - L.t0) / 1000 + (M.megallas || 0), M), moving: false, settle: true, live: true };
    return { pos: clamp(p0), moving: false, live: true };
  }
  _last = null; // végállás / ismeretlen állapot: a korábbi mozgás már nem számít
  return { pos: s === "Nyitva" ? 100 : s === "Zárva" ? 0 : clamp(p0), moving: false, live: true };
}

// A mozgó kapu élő kijelzése: 5×/mp frissít, amíg a kapu megy (vagy megállás után a HA értékére vár), utána magától leáll – közös a dokk
// Kapu-csempéjének és a kapucsengő-kártyának, hogy a kettő mindig ugyanazt mutassa.
//   read(): { hass, gate (a kapu beállítása), el (a csempe) }, vagy null, ha nincs mit frissíteni (a lapról lekerült)
//   draw(el, pos, stopped): a felirat a hívóé; a sáv (--gp) itt frissül. Végállásban nem hív: azt az állapotrajz intézi
export class GateLive {
  constructor(read, draw) { this._read = read; this._draw = draw; this._timer = null; }
  // on: a gatePos szerint mozog vagy beáll; a már futó ütemet nem indítja újra
  run(on) {
    if (!on) { clearTimeout(this._timer); this._timer = null; return; }
    this._timer ||= setTimeout(() => this._tick(), 200);
  }
  _tick() {
    this._timer = null;
    const r = this._read();
    if (!r) return;
    const p = gatePos(r.hass, r.gate), stopped = !!r.hass.states[r.gate.state]?.state?.startsWith("Megállt");
    if (isFinite(p.pos) && (p.moving || stopped)) {
      this._draw(r.el, p.pos, stopped);
      r.el.style.setProperty("--gp", `${p.pos.toFixed(1)}%`);
    }
    this.run(p.moving || !!p.settle);
  }
}

// A kapuvezérlő léptető impulzust kap. Ismeretlen állapotból nem találgatunk.
const gateStates = new Set(["Zárva", "Nyílik", "Nyitva", "Záródik", "Megállt (nyitás közben)", "Megállt (zárás közben)"]);
export function gateKnown(hass, gate) {
  return hass?.connected !== false && hass?.connection?.connected !== false && gateStates.has(hass?.states?.[gate?.state]?.state);
}
