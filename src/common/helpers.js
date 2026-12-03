import { CLIMATE_HEATING_STATES, ROOMS } from "./data.js";
import { E } from "./model/entities.js";

// a frissítés-kapuzás (trackStates, hassChanged) a függés nélküli core/state.js-ben van (a szobapanel is ezt használja); itt továbbadva
export { trackStates, hassChanged } from "./core/state.js";

// egyéb eszközök: ezekben az állapotokban nem világít a gomb; ikon tartománytól függően
export const OFF_STATES = ["off", "unavailable", "unknown", "idle", "standby", "closed", "paused", "docked", "none"];
export const DOMAIN_ICON = {
  media_player: "mdi:television", switch: "mdi:power-socket-eu", light: "mdi:lightbulb", fan: "mdi:fan",
  binary_sensor: "mdi:checkbox-blank-circle-outline", sensor: "mdi:information-outline", vacuum: "mdi:robot-vacuum",
  humidifier: "mdi:air-humidifier", camera: "mdi:cctv", lock: "mdi:lock", button: "mdi:gesture-tap-button",
};

// a központi agy (sensor.hvac_central) és a klímacsoportok igényei: Gree -> nappali + gyerekszoba, földszinti klíma -> hálószoba + nappali
// (+ folyosó), emeleti klíma -> vendég 1/2 + dolgozó (+ folyosó) unit: a csoport beltéri egysége (ugyanaz, mint az AIRFLOW_UNITS climate-je)
// – a roomHvac ezzel nézi, megy-e ténylegesen
export const HVAC_GRP = {
  unit_4: { heat: E.heatDemandGree, cool: E.coolDemandGree, unit: E.acGree },
  foldszint: { heat: E.heatDemandGround, cool: E.coolDemandGround, unit: E.acGround },
  emelet: { heat: E.heatDemandUpstairs, cool: E.coolDemandUpstairs, unit: E.acUpstairs },
};
// négyszeletes állapotgyűrű a szobaikon köré (54×54-es SVG, közép 27, sugár 21; hangulatfény-ív kívül, 25-ön)
export const RING_TRACK_COLOR = "rgba(255,255,255,.22)";
// éjszakai mód (sensor.heating_night_limit – állapot: a most érvényes határ °C-ban vagy „ki”; attribútumok: fazis, szobak, kivetelek
// …; a szobáé: sensor.room_demand_<id>.ejszakai). A szín a gyűrűn és a chipeken ugyanaz.
export const NIGHT_ENTITY = E.heatingNightLimit, NIGHT_EXCEPTIONS = "input_text.house_text";
export const NIGHT_RGB = "150,168,198", NIGHT_RING_COLOR = `rgba(${NIGHT_RGB},.62)`;
// a most érvényes éjszakai határ (szám) vagy null
export const nightLimit = (h) => { const v = parseFloat(h.states[NIGHT_ENTITY]?.state); return isFinite(v) ? v : null; };
// a szoba célját most az éjszakai határ korlátozza-e (termosztát nélküli helyiségnél – folyosó –: él a határ, és van korlátozott szoba)
export function roomNight(r, h) {
  if (nightLimit(h) == null || r.grp === "kazan") return false;
  const demandAttrs = h.states[`sensor.room_demand_${r.id}`]?.attributes;
  return demandAttrs ? demandAttrs.ejszakai === true : (h.states[NIGHT_ENTITY].attributes.szobak || []).length > 0;
}
export const ringArc = (a0, a1, r = 21, c = 27) => {
  const pt = (a) => [c + r * Math.sin((a * Math.PI) / 180), c - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
export const ringGlow = (c) => `stroke="${c}" style="filter:drop-shadow(0 0 2.5px ${c})"`;
// egy szelet: elemenként egy rovás (5 fölött egy arányos sáv); mood: hangulatfény-ív a rovás külső oldalán
export const ringTicks = (a0, a1, on, col, mood = []) => {
  const n = on.length;
  if (!n) return "";
  if (n > 5) {
    const k = on.filter(Boolean).length;
    return `<path d="${ringArc(a0, a1)}" stroke="${RING_TRACK_COLOR}"/>` + (k ? `<path d="${ringArc(a0, a0 + ((a1 - a0) * k) / n)}" ${ringGlow(col)}/>` : "") +
      (mood.some(Boolean) ? `<path d="${ringArc(a0, a1, 25)}" stroke="#e8a15a" style="stroke-width:1.6;filter:drop-shadow(0 0 2px #e8a15a)"/>` : "");
  }
  const gap = n > 1 ? 9 : 0, w = (a1 - a0 - gap * (n - 1)) / n;
  return on.map((o, i) => {
    const s0 = a0 + i * (w + gap);
    return `<path d="${ringArc(s0, s0 + w)}" ${o ? ringGlow(col) : `stroke="${RING_TRACK_COLOR}"`}/>` +
      (mood[i] ? `<path d="${ringArc(s0, s0 + w, 25)}" stroke="#e8a15a" style="stroke-width:1.6;filter:drop-shadow(0 0 2px #e8a15a)"/>` : "");
  }).join("");
};
export function roomStatusRing(lOn, mood, dOn, clim, shut) {
  let svg = ringTicks(10, 80, lOn, "#f0c674", mood) + ringTicks(190, 260, dOn, "#a99bd6");
  if (clim) {
    // a fűtés / hűtés módban álló, de épp nem működő szoba (heatidle / coolidle) szelete a többi kikapcsolt szelet szürke sávja – színes csak a ténylegesen
    // fűtő / hűtő szoba
    const st = { heat: `${ringGlow("#f08a5d")} class="br"`, cool: `${ringGlow("#6fa8dc")} class="br"`,
      // éjszakai mód: a szoba fűtés módban van, de a célját most az éjszakai határ fogja vissza: kékes szürke (a kikapcsolt szürkétől
      // megkülönböztethető, a hűtés kékjével nem keveredik: az éjszakai mód csak Fűtés üzemmódban él)
      nightidle: `stroke="${NIGHT_RING_COLOR}"` }[clim] || `stroke="${RING_TRACK_COLOR}"`;
    svg += `<path d="${ringArc(100, 170)}" ${st}/>`;
  }
  if (shut != null) {
    svg += `<path d="${ringArc(280, 350)}" stroke="${RING_TRACK_COLOR}"/>`;
    if (shut > 2) svg += `<path d="${ringArc(280, 280 + (70 * Math.min(100, shut)) / 100)}" ${ringGlow("#b8c4d0")}/>`;
  }
  return svg;
}

// "heat" | "cool" | null – a szoba most ténylegesen fűt/hűt-e (a központi fűtéslogika szerint)
export function roomHvac(r, h, central) {
  const s = h.states[central]?.state || "";
  const on = (e) => !!e && h.states[e]?.state === "on";
  // kazánház: a vegyes kazán ég (az Agy szerint), vagy a gázkazán relé ténylegesen be van kapcsolva
  if (r.grp === "kazan") return ["HEAT_WOOD", "SAFETY_DUMP"].includes(s) || on(E.gasBoiler) ? "heat" : null;
  // a klíma csak akkor számít, ha a szobát kiszolgáló beltéri egység ténylegesen abban az üzemmódban megy (fűtés: heat, hűtés: cool / dry) –
  // kézzel kikapcsolt klímánál az igény megmarad, de a szoba ne „fűtsön” (mint a légáram, render-state.js). A fűtéslogika nem változik, csak a
  // megjelenítés. A szoba egységei: a saját csoportjáé, és amelyik csoport igénye (szobak) a szoba termosztátját is felsorolja (a nappalit 30
  // perc igény után a földszinti klíma is fűti / hűti)
  const acRuns = (k) => Object.entries(HVAC_GRP).some(([id, x]) => {
    if (id !== r.grp && !(r.climate && (h.states[x[k]]?.attributes?.szobak || []).includes(r.climate))) return false;
    const st = h.states[x.unit]?.state;
    return k === "heat" ? st === "heat" : st === "cool" || st === "dry";
  });
  // termosztátos szobák: a szoba saját igénye (sensor.room_demand_<id>) – a klíma csak akkor fűti / hűti, ha ez a szoba
  // kér (a nappalit a Gree és a földszinti klíma is fűtheti); a radiátor a haz_jelzesek.yaml szerint
  const demandAttrs = h.states[`sensor.room_demand_${r.id}`]?.attributes;
  if (demandAttrs) {
    if (s === "COOLING" && demandAttrs.hutes === true && acRuns("cool")) return "cool";
    if (on(r.rad) || (CLIMATE_HEATING_STATES.includes(s) && demandAttrs.klima_futes === true && acRuns("heat"))) return "heat";
    return null;
  }
  // termosztát nélküli helyiségek (folyosók): a klímacsoport igénye
  const g = HVAC_GRP[r.grp];
  if (s === "COOLING" && g && on(g.cool) && acRuns("cool")) return "cool";
  if (on(r.rad) || (CLIMATE_HEATING_STATES.includes(s) && g && on(g.heat) && acRuns("heat"))) return "heat";
  return null;
}

// azok a lámpák, amelyek valamelyik szoba alap-lámpái, de a dashboard beállítása szerint már egyik szobáé sem
export function removedLights(c) {
  /** @type {any[]} */
  const all = Object.values(ROOMS).flat();
  const def = new Set(all.flatMap((r) => (r.lights || []).map((l) => l.e)));
  for (const r of all) {
    const m = mergeRoom(r, (c.rooms || {})[r.id]);
    for (const l of Array.isArray(m.lights) ? m.lights : []) def.delete(l.e);
  }
  return def;
}

// szoba alapbeállítás + dashboardos felülírás. Üres érték ("" / null) = kikapcsolva. lights felülírásban lehet sima
// entitáslista is; a név ilyenkor az alapból vagy a friendly_name-ből jön.
export function mergeRoom(r, o) {
  if (!o) return r;
  const m = { ...r, ...o };
  if (Array.isArray(o.lights)) {
    m.lights = o.lights.map((l) => {
      if (typeof l !== "string") return { e: l.entity || l.e, name: l.name || null };
      const d = (r.lights || []).find((x) => x.e === l);
      return { e: l, name: d?.name || null };
    });
  }
  // riasztó érzékelők a szerkesztőből: a megadott fajta (víz / nyitás) teljes listáját lecseréli
  for (const [key, k] of [["leaks", "leak"], ["windows", "window"]]) {
    if (!(key in o)) continue;
    const list = Array.isArray(o[key]) ? o[key] : [];
    m.alarms = [...(m.alarms || []).filter((a) => a.k !== k), ...list.map((e) => ({ e, k }))];
  }
  if (Array.isArray(o.extras)) {
    m.extras = o.extras.map((x) => {
      if (typeof x !== "string") return x;
      return (r.extras || []).find((d) => d.e === x) || { e: x, more: true };
    });
  }
  // devices – a szoba eszközei a hozzájuk tartozó eszközkártyákkal:
  //   [{ entity?, name?, icon?, cards: [{ type: custom:house-device-card, kind, … }, …] }]
  // Mindegyik csempe lesz a szobaablak Eszközök szakaszában, a koppintása az eszközablakot nyitja (house-view/device-popup.js). A csempe entitása
  // az entity, ha nincs, az első kártya entity / tv / status mezője. Ha az alapbeállításban (data.js extras) már van ilyen entitású csempe, az
  // kapja meg az ablakot (pl. a Mosókonyha mosógépe), különben új csempe kerül a sor végére.
  if (Array.isArray(o.devices)) {
    const ex = [...(m.extras || [])];
    for (const d of o.devices) {
      const c0 = d?.cards?.[0] || {}, e = d?.entity || c0.entity || c0.status; // a tv kind (c0.tv) már nem létezik
      if (!e) continue;
      const i = ex.findIndex((x) => x.e === e), old = i >= 0 ? ex[i] : {};
      // added: az alapbeállításban nem szereplő, a beállításból jött csempe – a szobajelölő gyűrűjének eszköz-szelete nem számolja (render-state.js),
      // így a gyűrű jelentése nem változik (pl. a szinte mindig járó légtisztító nem gyújtja a Nappaliét)
      ex[i >= 0 ? i : ex.length] = { ...old, e, name: d.name || old.name || c0.name || null, icon: d.icon || old.icon || c0.icon || null, dev: d, ...(i >= 0 ? {} : { added: true }) };
    }
    m.extras = ex;
  }
  return m;
}

