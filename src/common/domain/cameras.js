// common/domain/cameras.js – kamerák: nevek, élőkép, PTZ, méretarány, „mit lát”.
import { isOwnCar, plateText } from "./plate.js";
import { E } from "../model/entities.js";

// PTZ gombsor (3x3: fel / balra, alaphelyzet, jobbra / le); a felugró ablak és a teljes képernyő is ezt használja
export const ptzPad = (c, btn) => `<div class="ptz">` +
  `<span></span>` +
  btn("", "mdi:chevron-up", `data-mv="button.${c.ptz}_ptz_up"`, "Fel") +
  `<span></span>` +
  btn("", "mdi:chevron-left", `data-mv="button.${c.ptz}_ptz_left"`, "Balra") +
  btn("home", "mdi:home-outline", "data-home", "Eredeti pozíció") +
  btn("", "mdi:chevron-right", `data-mv="button.${c.ptz}_ptz_right"`, "Jobbra") +
  `<span></span>` + btn("", "mdi:chevron-down", `data-mv="button.${c.ptz}_ptz_down"`, "Le") + `<span></span></div>`;
// kameranevek, ahol az entitás neve nem mond eleget (a Fully Kiosk kamerája csak „Tablet”). Személynév a csomagba nem kerülhet, mert a kiadott fájlok
// nyilvánosan olvashatók.
export const CAM_NAMES = { [E.cameraTablet]: "Nappali tablet" };
// a HA-névből levágandó végződés: a lencse neve (a Reolink-integráció „Folyékony” vagy „Gördülékeny” néven adja, a tiszta
// lencse „Tiszta”), utána a lencse száma; a Frigate-kamerák „ (Frigate)” utótagja. Pl. „Első kamera Gördülékeny lencse 0” → „Első kamera”
export const CAM_NAME_TAIL = / ?(Folyékony|Gördülékeny|Tiszta)( lencse \d)?$| \(Frigate\)$/i;
export const camDisplayName = (h, e) => CAM_NAMES[e] || (h?.states[e]?.attributes.friendly_name || e).replace(CAM_NAME_TAIL, "");
// a modellben (CAMS) nem szereplő kamerák Frigate go2rtc-streamjei a dashboard beállításából (card.cam_streams: { "camera.x": { small: "<stream>",
// big: "<stream>" } }; small: a szobára vetített kép, big: a teljes képernyő). A nevükben személynév lehet, ezért a csomagba nem kerülnek. Ha nincs:
// null
export const camStream = (entity, size, streams) => streams?.[entity]?.[size] || null;
// kamera-popup élőképe a Frigate go2rtc-jén át (advanced-camera-card, mint a személyészlelés értesítésében): a Frigate
// folyamatosan kapcsolódik a kamerához, ezért kb. 0,5–1 mp alatt indul (a HA élőképe minden megnyitáskor újra csatlakozik, ez
// több mp). HD: <frigate> stream, 4K (tiszta lencse): <frigate>_4k. Ha nincs Frigate-kamera vagy a kártya: null (HA élőkép)
export const frigateLive = (h, c, e) => {
  if (!c.frigate || !customElements.get("advanced-camera-card") || !h?.states[`camera.${c.frigate}`]) return null;
  return {
    type: "custom:advanced-camera-card",
    cameras: [{ camera_entity: `camera.${c.frigate}`, live_provider: "go2rtc", go2rtc: { stream: e === c.hq ? `${c.frigate}_4k` : c.frigate } }],
    view: { default: "live" },
    menu: { style: "none" },
    status_bar: { style: "none" },
    live: { controls: { builtin: false } },
    dimensions: { aspect_ratio_mode: "dynamic" }, // a kártya a kép valódi arányát veszi fel (a popup is ehhez igazodik: _fitCam)
  };
};
// megjött-e már a kamerakép a kártyában (videó vagy MJPEG kép), a shadow DOM-okon át keresve
// videónál valódi képkocka kell (a videó mérete is ismert: videoWidth > 0) – a csak hangot hozó (vagy a böngésző által nem
// dekódolható, pl. H.265) élőkép videója is „betöltött” (readyState ≥ 2); így a szobakamera fekete foltként úszott be a pillanatkép helyett
export const camReady = (root) => {
  const look = (n) => {
    for (const x of n.querySelectorAll("*")) {
      if (x.tagName === "VIDEO" && x.readyState >= 2 && x.videoWidth > 0) return true;
      if (x.tagName === "IMG" && x.complete && x.naturalWidth > 0) return true;
      if (x.shadowRoot && look(x.shadowRoot)) return true;
    }
    return false;
  };
  return look(root.shadowRoot || root);
};
// a 3D kártyán kívül nyitott kameraképek (pl. a csengetés-ablak house-doorbell-card-ja); amíg van ilyen, a személyészlelés
// értesítése nem ugrik fel (haz-render-card _camAlerts)
// a nyitott kameraképek (a kapucsengő-kártya ír bele, a ház értesítése olvassa). Modulszintű: a kártyák és a dashboard egy
// közös fordítás (house-shared-*.js), egy példánnyal
export const OPEN_CAM_VIEWS = new Set();
export const setCamViewOpen = (el, open) => { OPEN_CAM_VIEWS[open ? "add" : "delete"](el); window.dispatchEvent(new Event("house-camera-view")); };
// kamerák mért képaránya (entitásonként), hogy a felugró ablak rögtön a jó méretben nyíljon; böngészőnként megmarad
export const CAM_RATIO = (() => { try { return JSON.parse(localStorage.getItem("haz-render-card:camratio")) || {}; } catch (e) { return {}; } })();
export const saveCamRatio = (e, r) => {
  CAM_RATIO[e] = Math.round(r * 1000) / 1000;
  try { localStorage.setItem("haz-render-card:camratio", JSON.stringify(CAM_RATIO)); } catch (e2) { /* nem baj */ }
};
// a kamerakép tényleges mérete (videó vagy kép a kártya shadow DOM-jaiban), ebből jön a képarány
export const camSize = (root, depth = 0) => {
  if (!root || depth > 12) return null;
  for (const n of root.querySelectorAll ? root.querySelectorAll("*") : []) {
    if (n.tagName === "VIDEO" && n.videoWidth) return [n.videoWidth, n.videoHeight];
    if (n.tagName === "IMG" && n.naturalWidth && n.naturalWidth > 64) return [n.naturalWidth, n.naturalHeight];
    if (n.shadowRoot) { const r = camSize(n.shadowRoot, depth + 1); if (r) return r; }
  }
  return null;
};
// mit lát most egy kamera (cam_alerts bejegyzés alapján): személy mindig elöl, utána autó, motor, bicikli, kutya, macska
// alarms: { fajta: érzékelő } – veszélyt jelző hang (füstjelző, tűzjelző, üvegtörés), mindennél előbb; waiting: megállt autó a kapu előtt;
// plate: az utoljára leolvasott rendszám érzékelője (ismert autónál a neve)
const ALARM_TEXT = { smoke_detector: "füstjelző szól", fire_alarm: "tűzjelző szól", shatter: "üvegtörés hangja" };
// a Frigate a rendszámot 1 percig tartja: csak akkor ezé az autóé, ha a mostani észlelés alatt jött (a megállt autóé kicsit előbb is jöhetett,
// mert a kapu előtti érzékelő késleltetve vált) – különben az előző autó rendszáma ragadna a következőre
const PLATE_LEAD_MS = 5000, PLATE_LEAD_WAIT_MS = 30000;
const carName = (h, a, waiting) => {
  const s = h.states[a?.plate];
  if (!s) return "";
  const own = isOwnCar(s.state), text = own ? "" : plateText(s.state);
  if (!own && !text) return "";
  const since = (waiting ? a.waiting : a.cars).filter((e) => h.states[e]?.state === "on").map((e) => Date.parse(h.states[e].last_changed));
  const read = Date.parse(s.last_changed), lead = waiting ? PLATE_LEAD_WAIT_MS : PLATE_LEAD_MS;
  return read < Math.min(...since) - lead ? "" : own ? "own" : text;
};
// (a régi összevont vehicles / animals listák is működnek: „jármű” / „állat” felirattal)
export const camSees = (h, a) => {
  const any = (l) => (l || []).some((e) => h.states[e]?.state === "on");
  const waiting = any(a?.waiting), car = any(a?.cars) || waiting, moto = any(a?.motorcycles), bike = any(a?.bicycles), veh = any(a?.vehicles);
  const dog = any(a?.dogs), cat = any(a?.cats), other = any(a?.animals);
  return { alarms: Object.keys(a?.alarms || {}).filter((k) => h.states[a.alarms[k]]?.state === "on"), waiting, carName: car ? carName(h, a, waiting) : "", person: any(a?.sensors), car, moto, bike, veh, vehicle: car || moto || bike || veh, dog, cat, other, animal: dog || cat || other };
};
export const seesText = (w, cap = true) => {
  const car = w.car && (w.carName === "own" ? "saját autó" : "autó") + (w.waiting ? " áll a kapu előtt" : "") + (w.carName && w.carName !== "own" ? ` – ${w.carName}` : "");
  const t = [...(w.alarms || []).map((k) => ALARM_TEXT[k]), w.person && "személy", car, w.moto && "motor", w.bike && "bicikli", w.veh && !w.car && !w.moto && !w.bike && "jármű",
    w.dog && "kutya", w.cat && "macska", w.other && !w.dog && !w.cat && "állat"].filter(Boolean).join(" · ");
  return cap && t ? t[0].toUpperCase() + t.slice(1) : t;
};
export const camUp = (h, c) => { const st = h?.states[c.camera]?.state; return !!st && st !== "unavailable" && st !== "unknown"; };
