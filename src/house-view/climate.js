// Fűtés / hűtés (house-3d-view): a szoba klímaállapota és vezérlője, a 12 órás hőmérséklet- és fűtésgörbe (recorder-előzmény),
// a klíma légárama a 3D-ből vetítve, a hő- és páratérkép színei.
import * as THREE from "three";
import { HEAT_STOPS, HUM_STOPS, AIRFLOW_LENGTH, AIRFLOW_UNITS, CENTRAL, CLIMATE_HEATING_STATES } from "../common/data.js";
import { windLinesHtml } from "./wind-lines.js";

// a klímaállapot (_climateMode, _climateState, _nightNote) és a görbe (_climateChartHtml, _chartHtml, _loadHistory) a
// common/climate-view.js-ben van (a termosztát-csempével közös); itt a 3D-s légáram, a hő- / páratérkép színei és a szobaablak fűtésblokkja.
// Önálló rész: a saját állapotát (a légáramok) csak ő írja; a házzal a host felületen beszél (house-view.js _climate). Nyilvános: heatColor,
// humidityColor, roomHumidity, roomTemperature, airflows, buildAirflows, updateAirflows, placeAirflows, updateOcclusion, onHistory, html.

/**
 * @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, engine: () => any, view: () => any, overlay: () => any,
 *   renderPopup: () => void, climateState: (r: any) => any, climateChartHtml: (r: any, c: any, set: any) => string }} ClimateHost
 */
export class Climate {
  /** @param {ClimateHost} host */
  constructor(host) {
    this._host = host;
    this._airflows = []; // a szint klímáinak légárama (buildAirflows): { ...egység, el, a3, n3, d3, geo, occ }
  }

  // a légáramok (a jelölők elhelyezési kulcsa olvassa – markers.js)
  airflows() { return this._airflows; }

  // a színpad építésekor: klímánként egy légáram-réteg (szélvonalak – wind-lines.js; csak eltolás / átlátszóság animál), az első 3D-s képkockáig rejtve
  buildAirflows(stage) {
    this._airflows = (AIRFLOW_UNITS[this._host.floor()] || []).map((a) => {
      const el = document.createElement("div");
      el.className = "air";
      el.innerHTML = windLinesHtml("air");
      stage.appendChild(el);
      return { ...a, el };
    });
    for (const a of this._airflows) a.el.classList.add("n3");
  }

  // klíma légáramlás: van igény (Agy + klímacsoport) ÉS a klíma valóban abban az üzemmódban megy (fűtés → heat, hűtés → cool / dry), így a
  // kézzel kikapcsolt klíma nem „fúj” a képen (render-state.js, fx: az effektek be vannak-e kapcsolva)
  updateAirflows(fx) {
    const h = this._host.hass();
    for (const a of this._airflows) {
      const s = h.states[CENTRAL]?.state, st = h.states[a.climate]?.state;
      const mode = CLIMATE_HEATING_STATES.includes(s) && h.states[`binary_sensor.house_state_6${a.grp}_demand`]?.state === "on" && st === "heat" ? "heat"
        : s === "COOLING" && h.states[`binary_sensor.house_state_12${a.grp}_demand`]?.state === "on" && ["cool", "dry"].includes(st) ? "cool" : null;
      a.el.classList.toggle("on", !!mode && fx);
      a.el.classList.toggle("cool", mode === "cool");
    }
  }

  // takarás a 3D-ből (a jelölők takarás-frissítése hívja – markers.js _updateOcclusion)
  updateOcclusion() {
    const eng = this._host.engine(), v = this._host.view();
    for (const a of this._airflows) if (a.a3) { a.occ = eng.occluded(v, a.a3); a.el.classList.toggle("occ3", !a.geo || a.occ); }
  }

  // hőtérkép színe: 18 °C kék … 21 zöld … 23 sárga … 25+ narancs
  heatColor(t) {
    const st = HEAT_STOPS;
    if (t <= st[0][0]) return st[0][1];
    for (let i = 1; i < st.length; i++)
      if (t <= st[i][0]) {
        const [t0, c0] = st[i - 1], [t1, c1] = st[i], f = (t - t0) / (t1 - t0);
        return c0.map((v, k) => Math.round(v + (c1[k] - v) * f));
      }
    return st[st.length - 1][1];
  }

  // páratartalom színe: 30 % narancs (száraz) … 45 % zöld … 60 % kék … 70+ sötétkék
  humidityColor(v) {
    const st = HUM_STOPS;
    if (v <= st[0][0]) return st[0][1];
    for (let i = 1; i < st.length; i++)
      if (v <= st[i][0]) {
        const [a0, c0] = st[i - 1], [a1, c1] = st[i], f = (v - a0) / (a1 - a0);
        return c0.map((x, k) => Math.round(x + (c1[k] - x) * f));
      }
    return st[st.length - 1][1];
  }

  roomHumidity(r) {
    const v = r.hum ? parseFloat(this._host.hass().states[r.hum]?.state) : NaN;
    return isNaN(v) ? null : v;
  }

  roomTemperature(r) {
    const h = this._host.hass();
    const tv = r.temp ? parseFloat(h.states[r.temp]?.state) : NaN;
    if (!isNaN(tv)) return tv;
    const c = r.climate && h.states[r.climate]?.attributes.current_temperature;
    return typeof c === "number" ? c : null;
  }

  // ---- klíma: a légáram a beltéri egység 3D-s helyéről (a modell klíma-jelzőcsíkja), a fúvás iránya a fal normálisa ----
  placeAirflows(W, H) {
    const H0 = this._host, eng = H0.engine(), v = H0.view(), floor = H0.floor();
    for (const a of this._airflows) {
      if (!a.el?.classList.contains("on")) continue; // kikapcsolt klímánál nincs légáram-rajz
      if (!a.a3) {
        const B = eng.circuitBox(`light.${a.grp}_ac_indicator`);
        if (!B) continue;
        const c = B.getCenter(new THREE.Vector3()), sz = B.getSize(new THREE.Vector3()), alongX = sz.x >= sz.z;
        // az irány előjele a 2D-s adatból (a = egység, b = fúvás iránya a képen), az egység magasságában visszavetítve
        const pa = eng.backProject(floor, a.a[0], a.a[1], c.y), pb = eng.backProject(floor, a.b[0], a.b[1], c.y);
        const dd = pa && pb ? (alongX ? pb.z - pa.z : pb.x - pa.x) : (alongX ? -c.z : -c.x);
        const n = alongX ? new THREE.Vector3(0, 0, Math.sign(dd) || 1) : new THREE.Vector3(Math.sign(dd) || 1, 0, 0);
        a.n3 = n;
        a.a3 = c.clone().addScaledVector(n, 0.12).add(new THREE.Vector3(0, -0.1, 0)); // a kifúvó: a csík előtt, kicsit alatta
        a.d3 = n.clone().add(new THREE.Vector3(0, -0.32, 0)).normalize(); // előre és kicsit lefelé
      }
      const Lm = (a.l || AIRFLOW_LENGTH) * 15.2, p0 = eng.project(v, a.a3), p1 = eng.project(v, a.a3.clone().addScaledVector(a.d3, Lm));
      if (!p0 || !p1) { a.el.classList.add("occ3"); a.geo = false; continue; }
      a.geo = true;
      // a képernyőn mért hossz; ha a fúvás felénk / tőlünk mutat (rövidül), legalább a 45%-a
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(v.cam.quaternion), pr = eng.project(v, a.a3.clone().addScaledVector(right, Lm));
      const ax = (p0[0] / 100) * W, ay = (p0[1] / 100) * H, dx = ((p1[0] - p0[0]) / 100) * W, dy = ((p1[1] - p0[1]) / 100) * H;
      const full = pr ? Math.hypot(((pr[0] - p0[0]) / 100) * W, ((pr[1] - p0[1]) / 100) * H) : Math.hypot(dx, dy);
      const L = Math.max(40, Math.hypot(dx, dy), 0.45 * full);
      // a légáram szélvonalakból áll (wind-lines.js), a pályájuk CSS-változókból jön: --L a hossz, --c a sáv fél magassága, --upx / --upy: merre van
      // „fel” a képen az elem saját (elforgatott) tengelyein – a meleg levegő erre hajlik, a hideg ellenkezőleg. A vonalak csak eltolással mozognak,
      // a 3D-s jelenet nem rajzolódik újra miattuk
      const AH = Math.round(Math.min(130, Math.max(52, L * 0.85))), c = AH / 2, ang = Math.atan2(dy, dx);
      a.el.style.left = `${(ax / W) * 100}%`;
      a.el.style.top = `${(ay / H) * 100}%`;
      a.el.style.width = `${L}px`;
      a.el.style.height = `${AH}px`;
      a.el.style.marginTop = `${-c}px`;
      a.el.style.setProperty("--L", `${L}px`);
      a.el.style.transform = `rotate(${ang}rad)`;
      a.el.style.setProperty("--c", `${c.toFixed(1)}px`);
      a.el.style.setProperty("--upx", (-Math.sin(ang)).toFixed(3)); a.el.style.setProperty("--upy", (-Math.cos(ang)).toFixed(3));
      a.el.classList.remove("n3");
      a.el.classList.toggle("occ3", !!a.occ);
    }
  }

  // az előzmény megérkezett (climate-view.js): a nyitott szobaablak frissül
  onHistory(r) { if (this._host.popups.openId() === r.id && this._host.overlay()) this._host.renderPopup(); }

  html(r, p) {
    const c = this._host.climateState(r);
    if (!c) return "";
    const cool = c.kind === "cool";
    const icon = c.state === "off" ? (cool ? "mdi:snowflake-off" : "mdi:fire-off") : c.night ? "mdi:weather-night" : cool ? "mdi:snowflake" : "mdi:fire";
    const f1 = (v) => Number(v).toFixed(1).replace(".", ",");
    const [i, d] = c.temp != null ? f1(c.temp).split(",") : ["–", ""];
    const hum = c.hum != null
      ? `<div class="rp-meta"><ha-icon class="${c.hum >= 40 && c.hum <= 60 ? "" : "out"}" icon="mdi:water"></ha-icon>${c.hum}%</div>` : "";
    // gyors egymás utáni koppintásnál a még be nem ért (helyben léptetett) értéket mutatja
    const set = p?._targetTemp && Date.now() - p._targetTemp.at < 4000 ? p._targetTemp.v : c.set;
    const sv = set == null ? "–" : c.step >= 1 ? Math.round(set) : f1(set);
    // a −/+ egy kapszulában, középen a cél (nincs „cél” felirat); a görbe kitöltött, a végén a cél- és a mostani értékkel, alatta a fűtési
    // szakaszok és az időtengely (climate-view.js _chartHtml)
    const step = c.state === "off" || set == null ? "" : `<div class="rp-step">
      <button class="rp-btn" data-tset="-1" title="Csökkentés" ${c.min != null && set <= c.min ? "disabled" : ""}><ha-icon icon="mdi:minus"></ha-icon></button>
      <div class="rp-setw" aria-label="Célhőfok"><b class="rp-set">${sv}°</b></div>
      <button class="rp-btn" data-tset="1" title="Növelés" ${c.max != null && set >= c.max ? "disabled" : ""}><ha-icon icon="mdi:plus"></ha-icon></button></div>`;
    return `<div class="rs-t">${cool ? "Hűtés" : "Fűtés"}</div><div class="rp-blk rp-cl"><div class="rp-cl-top">
      <div class="rp-ico cl ${cool ? "cool" : ""} ${c.state}${c.night ? " night" : ""}"><ha-icon icon="${icon}"></ha-icon></div>
      <div class="rp-val"><div class="rp-temp"><span class="i">${i}</span><span class="d">${d ? `,${d}` : ""}°</span></div>${hum}</div>
      ${this._host.climateChartHtml(r, c, set)}</div>${c.note ? `<div class="rp-note">${c.note}</div>` : ""}${step}</div>`;
  }

}
