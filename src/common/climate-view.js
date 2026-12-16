// =====================================================================================================================
// climate-view.js – a szoba klímaállapota és a 12 órás hőmérséklet- / fűtésgörbe, a 3D nélkül. Azért nem a
// house-view climate.js része, hogy a házkártya szobaablaka ÉS a Fűtés oldal termosztát-csempéje (cards/thermostat-tile.js)
// ugyanazzal a logikával és ugyanazzal a rajzzal dolgozzon (a climate.js a three.js-t is behúzza, a kártyacsomagba az nem kerülhet).
// Elvárt a befogadó osztályon: this._hass, this._config.mode_entity, this._config.hvac_entity; a szobák leírása a common/data.js ROOMS.
// Ha az előzmény megjött: this._onClimateHistory(r) – a házkártyán ez a nyitott szobaablak újrarajzolása.
// =====================================================================================================================
import { CLIMATE_HEATING_STATES } from "./data.js";
import { reportError } from "./error-report.js";
import { hasWebSocket, callWS } from "./ha-compat.js";
import { hm } from "./core/format.js";
import { roomHvac, HVAC_GRP, roomNight, nightLimit, NIGHT_ENTITY } from "./helpers.js";

// a 2026-os görbe időtengelyén a kerek órák felirata ne fedje a jobb szélen álló „most”-ot, se egymást, és ne lógjon ki
// balra – a valódi (kirajzolt) helyük szerint: ami ütközne, rejtve marad (visibility, a hely nem változik). Egy rögzített
// küszöb (pl. x < 80 %) telefonon (keskeny görbe) kevés: a „12:00” és a „most” egymásra futna. root: a görbét tartó elem
// (a nyitott ablak); a szélesség változásakor újra kell hívni – csak akkor mér újra, ha a tengely szélessége vagy tartalma változott
export function fitChartAxis(root) {
  for (const ax of root?.querySelectorAll?.(".rp-chart .ax") || []) {
    const w = ax.clientWidth, key = `${w}|${ax.childElementCount}|${ax.textContent}|${document.fonts?.status}`;
    if (!w || ax._fitKey === key) continue;
    ax._fitKey = key;
    const now = ax.querySelector(".now"), ticks = [...ax.children].filter((s) => s !== now), GAP = 6;
    // az elrendezés szerinti helyek (offset*: a megnyitó mozgás transformja nem számít bele); a kerek órák felirata translateX(-50%)-kal középre áll
    const limit = (now ? now.offsetLeft : w) - GAP;
    let prevRight = -GAP - 2; // balra legfeljebb 2 px lóghat ki
    for (const s of ticks) {
      const l = s.offsetLeft - s.offsetWidth / 2, r = l + s.offsetWidth;
      s.style.visibility = l >= prevRight + GAP && r <= limit ? "" : "hidden";
      if (!s.style.visibility) prevRight = r;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// a 12 órás görbe közös része (szobaablak + termosztát-csempe): stílus, sima vonal, ujjal leolvasás
// ---------------------------------------------------------------------------------------------------------------------
const CHART_H = 70, CHART_PT = 10, CHART_PB = 14; // a rajz magassága és a görbe fölötti / alatti hely (a legnagyobb / legkisebb érték feliratának)

// a mérések a változás pillanatában: azonos időpontból az utolsó marad, a végén a mostani érték (100 %)
function chartKnots(pts) {
  const k = [];
  for (const [x, v] of pts) { if (k.length && x - k[k.length - 1][0] < 0.05) k[k.length - 1] = [k[k.length - 1][0], v]; else k.push([x, v]); }
  if (k.length === 1) k.push([100, k[0][1]]);
  return k;
}

// monoton köbös érintők (Fritsch–Carlson, mint a d3 curveMonotoneX): nem leng túl a mérések fölé / alá
function monoTangents(p) {
  const n = p.length, s = [], t = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) s.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1e-9));
  for (let i = 1; i < n - 1; i++) {
    const h0 = p[i][0] - p[i - 1][0], h1 = p[i + 1][0] - p[i][0], q = (s[i - 1] * h1 + s[i] * h0) / (h0 + h1 || 1e-9);
    t[i] = (Math.sign(s[i - 1]) + Math.sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(q)) || 0;
  }
  if (n > 1) { t[0] = s[0]; t[n - 1] = s[n - 2]; }
  return t;
}

function smoothPath(p) {
  const t = monoTangents(p), r = (v) => +v.toFixed(2);
  let d = `M${r(p[0][0])},${r(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    d += `C${r(p[i][0] + h)},${r(p[i][1] + t[i] * h)} ${r(p[i + 1][0] - h)},${r(p[i + 1][1] - t[i + 1] * h)} ${r(p[i + 1][0])},${r(p[i + 1][1])}`;
  }
  return d;
}

// a sima görbe értéke x-nél (ugyanazzal az érintővel, mint a rajz)
function curveAt(k, x) {
  const t = monoTangents(k);
  let i = 0;
  while (i < k.length - 2 && x > k[i + 1][0]) i++;
  if (x <= k[0][0]) return k[0][1];
  const h = k[i + 1][0] - k[i][0] || 1e-9, u = Math.max(0, Math.min(1, (x - k[i][0]) / h)), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h * t[i] + (-2 * u3 + 3 * u2) * k[i + 1][1] + (u3 - u2) * h * t[i + 1];
}

// a görbe stílusa; s: a befogadó választó-előtagja (a szobaablakban ".pop ")
export const chartCss = (s = "") => `
  ${s}.rp-chart { display: grid; grid-template-columns: minmax(0, 1fr) 34px; column-gap: 6px; min-width: 0; align-content: start; font-variant-numeric: tabular-nums; }
  ${s}.rp-chart .pl { position: relative; height: ${CHART_H}px; touch-action: pan-y; -webkit-tap-highlight-color: transparent; }
  ${s}.rp-chart svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  ${s}.rp-chart .ln { fill: none; stroke: rgb(var(--sp-rgb)); stroke-width: 2px; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  ${s}.rp-chart .set { stroke: rgba(255,255,255,.34); stroke-width: 1; stroke-dasharray: 3 4; vector-effect: non-scaling-stroke; }
  ${s}.rp-chart .gl { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(255,255,255,.05); }
  /* a fűtési / hűtési szakasz sávja nem megy a görbe vonala fölé – a sáv az SVG-ben van, a görbe alatti területre vágva
     (nem teljes magasságú téglalap a rajz mögött); .hb: a sáv, .hf: az alsó, erős csík */
  ${s}.rp-chart .hf { fill: rgba(var(--sp-rgb), .85); }
  ${s}.rp-chart .ex { position: absolute; margin-left: 5px; transform: translateY(-50%); font-size: 11px; line-height: 1; color: var(--d-t3); white-space: nowrap; text-shadow: 0 0 3px rgba(18,21,27,.9), 0 0 6px rgba(18,21,27,.8); pointer-events: none; }
  ${s}.rp-chart .dot { position: absolute; right: -4px; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: rgb(var(--sp-rgb)); box-shadow: 0 0 0 3px rgba(18,21,27,.95); }
  ${s}.rp-chart .el { position: relative; height: ${CHART_H}px; font-size: 12px; line-height: 1; white-space: nowrap; }
  ${s}.rp-chart .el span { position: absolute; left: 0; transform: translateY(-50%); color: var(--d-t3); }
  ${s}.rp-chart .el .cur { color: rgb(var(--sp-rgb)); font-weight: 600; }
  ${s}.rp-chart .ax { grid-column: 1; position: relative; height: 11px; margin-top: 6px; font-size: 11px; line-height: 1; color: var(--d-t3); white-space: nowrap; }
  ${s}.rp-chart .ax span { position: absolute; top: 0; transform: translateX(-50%); }
  ${s}.rp-chart .ax .now { right: 0; transform: none; }
  ${s}.rp-chart .sm { grid-column: 1 / -1; display: flex; align-items: center; gap: 6px; min-width: 0; margin-top: 9px; font-size: 12px; line-height: 1; color: var(--d-t3); white-space: nowrap; overflow: hidden; }
  ${s}.rp-chart .sm .k { flex: none; width: 8px; height: 8px; border-radius: 2px; background: rgba(var(--sp-rgb), .85); }
  ${s}.rp-chart .sm b { color: var(--d-t2); font-weight: 600; }
  ${s}.rp-chart .sm .sp { overflow: hidden; text-overflow: ellipsis; }
  ${s}.rp-chart .cx { position: absolute; top: -2px; bottom: 0; width: 1px; margin-left: -.5px; background: rgba(255,255,255,.45); pointer-events: none; }
  ${s}.rp-chart .cd { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgb(var(--sp-rgb)); pointer-events: none; }
  ${s}.rp-chart .bb { position: absolute; bottom: calc(100% + 8px); z-index: 3; padding: 5px 9px; border-radius: 9px; background: rgba(34,38,47,.97); box-shadow: 0 4px 14px rgba(0,0,0,.35);
    font-size: 12px; line-height: 1.15; color: var(--d-t2); white-space: nowrap; pointer-events: none; }
  ${s}.rp-chart .bb b { color: #fff; font-weight: 600; } ${s}.rp-chart .bb .on { color: rgb(var(--sp-rgb)); font-weight: 600; }
`;

// ujjal (egérrel) a rajzon: függőleges jelölő, pont a görbén és buborék az idővel, a hőfokkal és hogy fűtött-e akkor.
// Eseménydelegálás a befogadón (az újrarajzolás nem bontja le); a felengedés után 2,5 mp-ig marad. Vízszintes húzással olvas,
// függőlegesen görget (touch-action: pan-y). A rajzra koppintás nem jut tovább (a csempén nem nyitja a termosztát-ablakot).
export function bindChartScrub(root) {
  if (!root || root._chartScrub) return;
  root._chartScrub = true;
  let pl = null, timer = 0;
  const hide = (el) => { for (const x of el?.querySelectorAll(".cx,.cd,.bb") || []) x.remove(); };
  const show = (ev) => {
    const ch = pl?.closest(".rp-chart");
    if (!ch?.isConnected) return;
    let d;
    try { d = JSON.parse(ch.dataset.s); } catch (e) { return; }
    const w = pl.clientWidth, x = Math.max(0, Math.min(100, ((ev.clientX - pl.getBoundingClientRect().left) / (w || 1)) * 100));
    const v = x < d.k[0][0] ? null : curveAt(d.k, x), H = pl.clientHeight;
    const y = v == null ? null : CHART_PT + ((d.hi - v) / (d.hi - d.lo)) * (H - CHART_PT - CHART_PB);
    const on = d.r.some(([a, b]) => x >= a && x <= b);
    const tm = new Date(d.t0 + (x / 100) * 12 * 3600e3);
    const hmText = hm(tm);
    let cx = pl.querySelector(".cx"), cd = pl.querySelector(".cd"), bb = pl.querySelector(".bb");
    if (!cx) { cx = document.createElement("i"); cx.className = "cx"; cd = document.createElement("i"); cd.className = "cd"; bb = document.createElement("span"); bb.className = "bb"; pl.append(cx, cd, bb); }
    cx.style.left = cd.style.left = `${x}%`;
    cd.style.display = y == null ? "none" : "";
    if (y != null) cd.style.top = `${y.toFixed(1)}px`;
    bb.innerHTML = `${hmText} · <b>${v == null ? "–" : v.toFixed(1).replace(".", ",")}°</b>${on ? ` · <span class="on">${d.v.replace(/ött$/, "")}</span>` : ""}`;
    const bw = bb.offsetWidth, px = (x / 100) * w;
    bb.style.left = `${Math.max(0, Math.min(w - bw, px - bw / 2)).toFixed(1)}px`;
  };
  root.addEventListener("pointerdown", (ev) => {
    const t = ev.target.closest?.(".rp-chart .pl");
    if (!t) return;
    clearTimeout(timer);
    if (pl && pl !== t) hide(pl);
    pl = t;
    try { t.setPointerCapture(ev.pointerId); } catch (e) { /* már elengedett vagy szintetikus érintés: nincs mit elkapni */ }
    show(ev);
  });
  root.addEventListener("pointermove", (ev) => { if (pl && pl.hasPointerCapture?.(ev.pointerId)) show(ev); });
  const up = () => { if (!pl) return; const el = pl; clearTimeout(timer); timer = setTimeout(() => { hide(el); if (pl === el) pl = null; }, 2500); };
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", up);
  root.addEventListener("click", (ev) => { if (ev.target.closest?.(".rp-chart .pl")) ev.stopPropagation(); }, true);
}

export class ClimateViewMixin {
  // fűtés/hűtés gomb a ház üzemmód szerint (mint a dashboard üzemmód-választója)
  _climateMode(e) {
    const h = this._hass, c = h.states[e];
    if (!c) return null;
    const mode = h.states[this._config.mode_entity]?.state;
    const isAirCon = /klima|gree/.test(e);
    let kind = mode === "Hűtés" ? "cool" : mode === "Fűtés" ? "heat" : "off";
    if (isAirCon && c.state !== "off") kind = c.state === "cool" ? "cool" : c.state === "heat" ? "heat" : kind;
    const act = c.attributes.hvac_action === (kind === "cool" ? "cooling" : "heating");
    const icon = kind === "cool" ? "mdi:snowflake" : kind === "heat" ? "mdi:fire" : "mdi:power";
    const t = c.attributes.temperature;
    const txt = c.state === "off" ? "Ki" : t != null ? `${t}°` : c.state;
    return { kind, act, icon, txt, cur: c.attributes.current_temperature };
  }

  // fűtés/hűtés állapota a szobában: active = éppen megy (központi agy), idle = üzemmód be, de most áll, off = ki
  _climateState(r) {
    const h = this._hass, e = r.climate, c = h.states[e];
    if (!c) return null;
    const ci = this._climateMode(e);
    const kind = ci.kind === "cool" ? "cool" : "heat";
    const off = ci.kind === "off" || c.state === "off";
    const state = off ? "off" : roomHvac(r, h, this._config.hvac_entity) === kind ? "active" : "idle";
    const a = c.attributes;
    const tv = r.temp ? parseFloat(h.states[r.temp]?.state) : NaN;
    const hv = r.hum ? parseFloat(h.states[r.hum]?.state) : NaN;
    const isOpen = (k) => (r.alarms || []).some((x) => x.k === k && h.states[x.e]?.state === "on");
    const win = isOpen("window") ? "az ablak" : isOpen("door") ? "az ajtó" : "";
    return {
      e, kind, state, temp: !isNaN(tv) ? tv : a.current_temperature, hum: isNaN(hv) ? null : Math.round(hv),
      // határ és lépésköz mindig az entitásból (min_temp / max_temp / target_temp_step)
      set: a.temperature, min: a.min_temp, max: a.max_temp, step: a.target_temp_step || (/klima|gree/.test(e) ? 1 : 0.5),
      // éjszakai mód – ha a szoba célját most az éjszakai határ fogja vissza: „éjszakai mód: 21° alatt fűt”; ha a szoba ma éjjel kivétel
      // (kézzel feljebb állították): „ma éjjel kivétel: a saját céljára fűt”
      note: state === "idle" && kind === "heat" && win ? `áll, mert nyitva ${win}` : kind === "heat" && !off ? this._nightNote(r) : "",
      // ha a fűtés most az éjszakai mód miatt áll, az ikon hold, a szobajelölő gyűrűjének kékes szürkéjével;
      // ha éjjel mégis fűt (a határ alá hűlt), marad a narancs láng – mint a gyűrűn és a falon lévő szobapanelen; nyitott ablaknál a láng marad
      night: state === "idle" && kind === "heat" && !win && roomNight(r, h),
    };
  }

  // az éjszakai mód megjegyzése a szoba fűtés-blokkjába (üres, ha a szobára most nem vonatkozik)
  _nightNote(r) {
    const h = this._hass, nl = nightLimit(h);
    if (nl == null) return "";
    const f = (v) => Number(v).toLocaleString("hu-HU");
    if (roomNight(r, h)) return `éjszakai mód: ${f(nl)}° alatt fűt`;
    const exceptions = h.states[NIGHT_ENTITY]?.attributes.kivetelek || [];
    return exceptions.includes(r.id) ? "ma éjjel kivétel: a saját céljára fűt" : exceptions.includes("mind") ? "az éjszakai mód ma szünetel" : "";
  }

  // 12 órás görbe: vonal = hőmérséklet, szaggatott = beállított érték, alsó sáv = mikor fűtött (radiátor vagy klíma) /
  // hűtött – a klímát a szoba saját igénye (sensor.szoba_igeny_<id>) és az Agy állapota adja, mint a roomHvac-ban
  _climateChartHtml(r, c, set) {
    const demandEntity = this._hass.states[`sensor.room_demand_${r.id}`] ? `sensor.room_demand_${r.id}` : null;
    const run = c.kind === "cool" ? (demandEntity ? null : HVAC_GRP[r.grp]?.cool) : r.rad;
    const src = r.temp || c.e;
    const key = `${src}|${run || ""}|${demandEntity ? `${demandEntity}|${c.kind}` : ""}`;
    const hs = (this._history ||= {})[r.id];
    if (!hs || hs.key !== key || Date.now() - hs.at > 300000) this._loadHistory(r, key, src, run, demandEntity, c.kind);
    const d = hs?.key === key && hs.pts?.length ? hs : null;
    if (!d) return `<div class="rp-chart"></div>`;
    // kész görbe újrahasznosítása, amíg az előzmény, a mért / beállított érték és az állapot nem változik
    const memo = `${d.at}|${c.temp}|${set}|${c.state}|${c.kind}`;
    if (d.memo === memo) return d.html;
    const pts = c.temp != null ? [...d.pts, [100, c.temp]] : d.pts;
    d.memo = memo;
    return (d.html = this._chartHtml(r, c, set, d, pts, set != null && c.state !== "off"));
  }

  // a 12 órás görbe új rajza. Sima (monoton köbös) vonal a mérések között – a hőmérő
  // csak 0,2°-onként jelez, a lépcsős vonal szaggatottnak látszott; mögötte a fűtés (hűtés) szakaszai halvány oszlopként, alul élénk
  // peremmel, hogy látsszon, mikor fűtött és mit ért el vele; a legkisebb és a legnagyobb érték felirata; halvány órarács; alul
  // összegzés („fűtött 1 ó 40 p”, a színes négyzet egyben a sávok jelmagyarázata). Ujjal a rajzon: az adott idő, hőfok és fűtés (bindChartScrub).
  // A rajz 70 px magas, a magasságok px-ben; a vízszintes tengely 0–100 (%)
  _chartHtml(r, c, set, d, pts, showSet) {
    const H = CHART_H, PT = CHART_PT, PB = CHART_PB;
    const vals = pts.map((x) => x[1]).concat(showSet ? [set] : []);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; } // lapos napon se nagyítson fel 0,1°-ot hullámmá
    lo -= 0.1; hi += 0.1;
    const Y = (v) => +(PT + ((hi - v) / (hi - lo)) * (H - PT - PB)).toFixed(2);
    const cool = c.kind === "cool", rgb = c.state === "off" ? "var(--d-off)" : cool ? "var(--d-cool)" : "var(--d-heat)";
    const k = chartKnots(pts), path = smoothPath(k.map(([x, v]) => [x, Y(v)]));
    const x0 = k[0][0], cur = k[k.length - 1][1], yC = Y(cur);
    // a két jobb oldali felirat legalább 13 px-re egymástól, a rajzon belül maradva
    let lC = Math.max(6, Math.min(H - 6, yC)), lS = showSet ? Math.max(6, Math.min(H - 6, Y(set))) : null;
    if (lS != null && Math.abs(lS - lC) < 13) {
      if (lS <= lC) { lS = lC - 13; if (lS < 6) { lS = 6; lC = 19; } } else { lS = lC + 13; if (lS > H - 6) { lS = H - 6; lC = H - 19; } }
    }
    const t0 = d.t0, span = 12 * 3600e3, ticks = [];
    for (let t = Math.ceil(t0 / 3600e3) * 3600e3; t < t0 + span; t += 3600e3) {
      const hr = new Date(t).getHours(), x = ((t - t0) / span) * 100;
      if (hr % 4 === 0 && x > 7 && x < 80) ticks.push({ x, hr });
    }
    const f1 = (v) => Number(v).toFixed(1).replace(".", ","), gid = `spg-${String(r.id).replace(/[^\w-]/g, "")}`;
    // a legkisebb / legnagyobb mérés felirata a pont mellett (a maximum fölötte, a minimum alatta), ha nem a jobb szélen van
    // (ott a mostani érték áll) és érdemben eltér a mostanitól
    const ext = [];
    if (hi - lo > 0.5) {
      let mx = null, mn = null;
      for (const p of /** @type {number[][]} */ (k)) { if (!mx || p[1] > mx[1]) mx = p; if (!mn || p[1] < mn[1]) mn = p; }
      for (const [p, dy] of /** @type {[number[], number][]} */ ([[mx, -8], [mn, 8]])) {
        if (p && p[0] < 82 && Math.abs(p[1] - cur) >= 0.15 && mx[1] - mn[1] >= 0.2) ext.push(`<span class="ex" style="left:${p[0].toFixed(1)}%;top:${Math.max(3, Math.min(H - 3, Y(p[1]) + dy)).toFixed(1)}px">${f1(p[1])}</span>`);
      }
    }
    const runs = d.runs || [], mins = Math.round(runs.reduce((s, [a, b]) => s + b - a, 0) * 7.2); // 100 % = 720 perc
    const dur = mins < 60 ? `${mins} p` : `${Math.floor(mins / 60)} ó${mins % 60 ? ` ${mins % 60} p` : ""}`;
    const verb = cool ? "hűtött" : "fűtött";
    const data = JSON.stringify({ t0, lo, hi, k: k.map(([x, v]) => [+x.toFixed(2), v]), r: runs.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]), v: verb });
    return `<div class="rp-chart" style="--sp-rgb:${rgb}" data-s='${data}'>
      <div class="pl">${ticks.map((t) => `<i class="gl" style="left:${t.x.toFixed(1)}%"></i>`).join("")}<svg viewBox="0 0 100 ${H}" preserveAspectRatio="none">
        <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:rgb(${rgb});stop-opacity:.3"/><stop offset="1" style="stop-color:rgb(${rgb});stop-opacity:0"/></linearGradient>
          <linearGradient id="${gid}b" x1="0" y1="1" x2="0" y2="0"><stop offset="0" style="stop-color:rgb(${rgb});stop-opacity:.2"/><stop offset="1" style="stop-color:rgb(${rgb});stop-opacity:.03"/></linearGradient>
          <clipPath id="${gid}c"><path d="${path} L100,${H} L${x0},${H}Z"/></clipPath></defs>
        <g clip-path="url(#${gid}c)">${runs.map(([a, b]) => { const w = Math.max(0.8, b - a).toFixed(2); return `<rect class="hb" x="${a.toFixed(2)}" y="0" width="${w}" height="${H}" fill="url(#${gid}b)"/><rect class="hf" x="${a.toFixed(2)}" y="${H - 3}" width="${w}" height="3"/>`; }).join("")}</g>
        ${showSet ? `<line class="set" x1="0" x2="100" y1="${Y(set)}" y2="${Y(set)}"/>` : ""}
        <path class="ar" d="${path} L100,${H} L${x0},${H}Z" fill="url(#${gid})"/>
        <path class="ln" d="${path}"/>
      </svg>${ext.join("")}<span class="dot" style="top:${yC}px"></span></div>
      <div class="el">${lS != null ? `<span style="top:${lS}px">${c.step >= 1 ? Math.round(set) : f1(set)}</span>` : ""}<span class="cur" style="top:${lC}px">${f1(cur)}</span></div>
      <div class="ax">${ticks.map((t) => `<span style="left:${t.x.toFixed(1)}%">${String(t.hr).padStart(2, "0")}:00</span>`).join("")}<span class="now">most</span></div>
      <div class="sm"><i class="k"></i>${mins ? `${verb} <b>${dur}</b>` : `nem ${verb}`}<span class="sp">az elmúlt 12 órában</span></div>
    </div>`;
  }

  // előzmény a recorderből (12 óra), 5 percig gyorsítótárazva; ha megjött, a nyitott ablak frissül
  async _loadHistory(r, key, src, run, demandEntity, kind) {
    const old = this._history[r.id];
    if (old?.loading === key) return;
    this._history[r.id] = { ...(old?.key === key ? old : {}), key, loading: key, at: Date.now() };
    const h = this._hass;
    if (!hasWebSocket(h)) return;
    const end = Date.now(), t0 = end - 12 * 3600e3, span = end - t0;
    const climate = src.startsWith("climate.");
    try {
      const res = await callWS(h, {
        type: "history/history_during_period", start_time: new Date(t0).toISOString(), end_time: new Date(end).toISOString(),
        entity_ids: [src, run].filter(Boolean), minimal_response: !climate, no_attributes: !climate, significant_changes_only: false,
      });
      const ts = (x) => (x.lu != null ? x.lu * 1000 : Date.parse(x.last_updated || x.last_changed));
      const X = (t) => Math.max(0, Math.min(100, ((t - t0) / span) * 100));
      const pts = (res[src] || []).map((x) => [X(ts(x)), parseFloat(climate ? (x.a || x.attributes || {}).current_temperature : (x.s ?? x.state))])
        .filter((x) => !isNaN(x[1]));
      // ritkítás 200 pontra: 200 egyforma idősávból az utolsó mérés marad (a lépcsős vonalhoz ez a helyes érték)
      const slot = new Map();
      for (const x of pts) slot.set(Math.min(199, Math.floor(x[0] * 2)), x);
      const thin = pts.length > 200 ? [...slot.values()] : pts;
      const runs = [];
      const rs = res[run] || [];
      rs.forEach((x, i) => {
        if ((x.s ?? x.state) === "on") runs.push([X(ts(x)), i + 1 < rs.length ? X(ts(rs[i + 1])) : 100]);
      });
      // klíma: a szoba igénye (klima_futes / hutes attribútum) ÉS az Agy állapota (KLIMA_FUT / COOLING) együtt; ha ez
      // nem jön meg, a radiátor sávja akkor is látszik
      if (demandEntity) {
        try {
          const cen = this._config.hvac_entity;
          const demandHistory = await callWS(h, {
            type: "history/history_during_period", start_time: new Date(t0).toISOString(), end_time: new Date(end).toISOString(),
            entity_ids: [demandEntity, cen], minimal_response: false, no_attributes: false, significant_changes_only: false,
          });
          const ev = [...(demandHistory[demandEntity] || []).map((x) => [ts(x), 0, x]), ...(demandHistory[cen] || []).map((x) => [ts(x), 1, x])].sort((a, b) => a[0] - b[0]);
          let s = "", at = {}, from = null;
          for (const [t, k, x] of ev) {
            if (k) s = x.s ?? x.state;
            else at = x.a || x.attributes || {};
            const on = kind === "cool" ? s === "COOLING" && at.hutes === true : CLIMATE_HEATING_STATES.includes(s) && at.klima_futes === true;
            if (on && from == null) from = t;
            else if (!on && from != null) { runs.push([X(from), X(t)]); from = null; }
          }
          if (from != null) runs.push([X(from), 100]);
        } catch (e) {
          // csak a radiátor sávja látszik. A HA elutasítása (pl. nincs előzmény, megszakadt kapcsolat) sima objektum – az nem hiba; a kódhiba
          // (Error) viszont a HA-ba megy, mert különben a klíma sávja csendben eltűnne
          if (e instanceof Error) reportError("klíma-görbe", "klíma-sáv", e);
        }
      }
      // az átfedő szakaszok (radiátor + klíma egyszerre) egy sávvá olvadnak
      runs.sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const x of runs) {
        const l = merged[merged.length - 1];
        if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]);
        else merged.push([...x]);
      }
      this._history[r.id] = { key, at: Date.now(), t0, pts: thin, runs: merged };
    } catch (e) {
      this._history[r.id] = { key, at: Date.now(), t0, pts: [], runs: [] };
    }
    this._onClimateHistory?.(r);
  }
}
