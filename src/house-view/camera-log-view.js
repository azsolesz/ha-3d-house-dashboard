// Kameranapló – nézet (a camera-log.js-ből kiemelve). Csak HTML-szöveget állít elő a kapott állapotból: az
// ablak váza, az idővonal (a kép helyén), a szűrősáv és a panelje, a klip, az eseménylista, az összegzés és az időköz szövege. Nem olvas
// adatot és nem kezel eseményt – azt a camera-log.js (vezérlés) és a camera-log-data.js (adat) teszi.
import { ymd, logName, hhmm, LOG_PRESETS, LOG_LABELS, logLabel, LOG_DUR, LOG_QUIET, LOG_RARE, logKind, logCarInfo, mmdd, logDay, logPlaces } from "../common/data.js";

/** @typedef {import("../common/domain/camera-log.js").LogEvent} LogEvent */
/** @typedef {import("../common/domain/camera-log.js").LogGroup} LogGroup */
/** @typedef {import("../common/domain/camera-log.js").LogFilter} LogFilter */
/** @typedef {import("../common/domain/camera-log.js").LogFilterPart} LogFilterPart */

// az ablak váza: fejléc, szűrősáv, kép (háttér, idővonal, klip), lista
/** @param {{ header: string, ratio: number, bg?: string }} o @returns {string} */
export const logShellHtml = ({ header, ratio, bg }) =>
  `<div class="hd">${header}</div>` +
  `<div class="lgcols"><div class="lgl"><section class="rs" data-k="flt" style="--i:0"></section>` +
  `<section class="rs lgpic" style="--i:1;aspect-ratio:${ratio.toFixed(4)}">` +
  (bg ? `<img class="lgbg" src="${bg}" alt="">` : "") + `<div class="lgsvg" data-k="svg"></div><div class="lgclip" data-k="clip"></div></section>` +
  `</div><div class="lgr"><section class="rs" data-k="ls" style="--i:2"></section></div></div>`; // az idősáv (lejátszás, csúszka) kikerült
// vissza az élőképhez (ugyanabban a keretben)
export const LOG_LIVE_BUTTON = `<button class="lgcb" data-lcam title="Vissza az élőképhez"><ha-icon icon="mdi:cctv"></ha-icon><span>Élőkép</span></button>`;

// az idővonal a kép helyén – px-ben a kép mostani méretéhez (pw × ph; minden kitöltéskor újramérve, az első, még elrendezés előtti
// kitöltésnél becsült méret). Tengely lent, alatta az órák; a csoportok ikonjai fölötte, sávonként egymás fölött. first: az időszak első rajza
// (csak ekkor úsznak be az ikonok – a folyamatban lévő időszakok tengelye a mostig tart, így a kép percenként újraépül)
/** @param {{ pw: number, ph: number, grps: LogGroup[], a: number, b: number, selected: string | null, first: boolean, isSeen: (id: string) => boolean }} o @returns {string} */
export function logTimelineHtml({ pw, ph, grps, a, b, selected, first, isSeen }) {
  const IC = pw < 420 ? 34 : 44, GAP = 6, TL = 15, PAD = IC / 2 + 8, axY = ph - 30, span = Math.max(1, b - a); // TL: az ikon fölötti időpont
  /** @param {number} ts */
  const xp = (ts) => PAD + (Math.min(Math.max(ts, a), b) - a) / span * (pw - 2 * PAD);
  // órajelek: rövid időszaknál óránként, hosszabbnál 2 / 3 óránként, több napnál naponta (éjfélkor, dátummal)
  const H = span / 3600, step = H <= 7 ? 1 : H <= 14 ? 2 : H <= 30 ? 3 : 24, ticks = [];
  const d = new Date(a * 1000); d.setMinutes(0, 0, 0);
  if (step === 24) d.setHours(0);
  for (let k = 0; k < 400 && d.getTime() / 1000 <= b; k++, d.setHours(d.getHours() + 1)) {
    const ts = d.getTime() / 1000;
    if (ts < a || (step === 24 ? d.getHours() !== 0 : d.getHours() % step)) continue;
    ticks.push(`<i class="lgtk" style="left:${xp(ts).toFixed(1)}px;top:${axY}px"></i><span class="lgtx" style="left:${xp(ts).toFixed(1)}px;top:${axY + 9}px">` +
      `${step === 24 ? mmdd(ts) : String(d.getHours()).padStart(2, "0") + ":00"}</span>`);
  }
  // sávok: balról jobbra, az első szabad sávba (ha nincs, és nem fér több, a legrégebben szabaduló sávba – fedve)
  /** @type {number[]} */
  const lanes = [], stems = [];
  const maxL = Math.max(1, Math.floor((axY - 10) / (IC + GAP + TL)));
  const chips = grps.map((g) => {
    const x = xp(g.evs[0].start_time);
    let ln = lanes.findIndex((r) => x - r >= IC + 8);
    if (ln < 0) ln = lanes.length < maxL ? lanes.length : lanes.indexOf(Math.min(...lanes));
    lanes[ln] = x;
    const [n, ic, col] = logLabel(g.label), seen = g.ids.every((id) => isSeen(id)), k = g.evs.length, y = axY - 8 - IC - ln * (IC + GAP + TL);
    stems.push(`<i class="lgst" style="left:${x.toFixed(1)}px;top:${(y + IC).toFixed(0)}px;height:${(axY - y - IC).toFixed(0)}px;--c:${col}"></i>`); // a pálcák az ikonok alatt
    return `<button class="lgev${seen ? " seen" : ""}${selected && g.ids.includes(selected) ? " on" : ""}" data-ev="${g.rep.id}" title="${hhmm(g.evs[0].start_time)} ${n}${logCarInfo(g.evs) ? ` – ${logCarInfo(g.evs)}` : ""}" ` +
      `style="left:${x.toFixed(1)}px;top:${y.toFixed(0)}px;width:${IC}px;height:${IC}px;--c:${col};--mdc-icon-size:${Math.round(IC * .56)}px">` +
      `<ha-icon icon="${ic}"></ha-icon><span class="lgevt">${hhmm(g.evs[0].start_time)}</span>${k > 1 ? `<b>${k}</b>` : ""}</button>`;
  }).join("");
  return `<div class="lgtv${first ? "" : " noin"}"><i class="lgax" style="top:${axY}px;left:${PAD - 6}px;right:${PAD - 6}px"></i>${ticks.join("")}${stems.join("")}${chips}` +
    (grps.length ? "" : `<div class="lgtv0">Nem volt esemény</div>`) + `</div>`;
}

// az időköz a sávon: órás időszak „… óta”, lezárt nap „egész nap”, különben tól–ig
/** @param {string} range @param {number} a @param {number} b @returns {string} */
export function logSpanText(range, a, b) {
  const long = b - a > 86400 + 3600;
  return /^\d+$/.test(range) ? (long ? `${new Date(a * 1000).toLocaleDateString("hu-HU", { month: "short", day: "numeric" })} óta`
    : `${ymd(new Date(a * 1000)) === ymd(new Date()) ? "" : "tegnap "}${hhmm(a)} óta`)
    : range.startsWith("d:") ? "egész nap" : `${hhmm(a)}–${hhmm(b)}`;
}
// az ablak fejlécének összegzése
/** @param {{ loaded: boolean, shown: number, hidden: number, error: boolean }} o @returns {string} */
export const logSummaryText = ({ loaded, shown, hidden, error }) =>
  [loaded ? `${shown} esemény` : "betöltés…", loaded && hidden ? `${hidden} szűrve` : "", error ? "hiba a lekérésnél" : ""].filter(Boolean).join(" · ");

/** @param {boolean} on @param {string} data @param {string} html @param {number} [cnt] @param {boolean} [z] */
const chip = (on, data, html, cnt, z) => `<button class="${on ? "on" : ""}${z ? " z" : ""}" ${data}>${html}${cnt != null ? `<b>${cnt}</b>` : ""}</button>`;

// szűrősáv: ‹ időszak › és Szűrő; alatta (lebegve) a nyitott panel – "d": időszak, "f": szűrő
/**
 * @param {{ range: string, panel: string | null, filter: LogFilter, active: number, prev: string | null, next: string | null, day: string,
 *   camEvents: LogEvent[], passes: (e: LogEvent, skip?: LogFilterPart) => boolean, isSeen: (id: string) => boolean, segLens: string }} o
 * @returns {string}
 */
export function logFilterHtml({ range, panel, filter: f, active, prev, next, day, camEvents: camEv, passes, isSeen, segLens }) {
  let pan = "";
  if (panel === "d") {
    const night = /^(night|n:)/.test(range), today = ymd(new Date());
    pan = `<div class="lgpt">Gyors választás</div><div class="lgchips">${LOG_PRESETS.map(([k, n, ic]) => {
      const rangeKey = k === "yesterday" ? (() => { const y = new Date(); y.setDate(y.getDate() - 1); return `d:${ymd(y)}`; })() : k;
      return chip(rangeKey === range, `data-lr="${k}"`, `<ha-icon icon="${ic}"></ha-icon>${n}`);
    }).join("")}</div>` +
      `<div class="lgpt">Nap</div><div class="lgdrow"><input class="lgdin" type="date" max="${today}" value="${day && day <= today ? day : ""}">` +
      `<div class="vseg seg" data-seg="lmode" style="--n:2;--i:${night ? 1 : 0}">` + // csúszó lencsés választó (segLens)
      `<button class="${night ? "" : "on"}" data-lmode="d">Egész nap</button><button class="${night ? "on" : ""}" data-lmode="n">Éjszaka</button>${segLens}</div></div>`;
  } else if (panel === "f") {
    /** @param {LogFilterPart} skip @param {(e: LogEvent) => boolean} fn */
    const cnt = (skip, fn) => camEv.filter((e) => passes(e, skip) && fn(e)).length;
    // minden ismert fajta mindig külön gombként (esemény nélkül 0-val, halványan); ismeretlen címke csak ha van ilyen esemény
    const labels = [...new Set([...Object.keys(LOG_LABELS), ...camEv.map(logKind)])].filter((l) => !LOG_RARE.has(l) || f.t.has(l) || camEv.some((e) => logKind(e) === l)); // a hangok csak akkor, ha volt ilyen
    const places = [...new Set([...camEv.flatMap(logPlaces), ...f.x])].sort((x, y) => Number(x === "Utca") - Number(y === "Utca") || x.localeCompare(y, "hu"));
    pan = `<div class="lgpt">Mi</div><div class="lgchips">${chip(!f.t.size, `data-lft=""`, "Mind", cnt("t", (e) => !LOG_QUIET.has(e.label)))}` +
      labels.map((l) => { const [n, ic, col] = logLabel(l), k = cnt("t", (e) => logKind(e) === l);
        return chip(f.t.has(l), `data-lft="${l}"`, `<ha-icon icon="${ic}" style="color:rgb(${col})"></ha-icon>${n}`, k, !k); }).join("") + `</div>` +
      `<div class="lgpt">Hol</div><div class="lgchips">${places.map((z) => { const k = cnt("x", (e) => logPlaces(e).includes(z));
        return chip(!f.x.has(z), `data-lfx="${z}"`, `<ha-icon icon="${z === "Utca" ? "mdi:road-variant" : "mdi:map-marker-outline"}"></ha-icon>${z}`, k, !k); }).join("") ||
        `<span class="lgnone">Nincs esemény</span>`}</div>` +
      `<div class="lgpt">Állapot</div><div class="lgchips">${chip(!f.nw, `data-lnw="0"`, "Mind", cnt("nw", () => true))}` +
      chip(f.nw, `data-lnw="1"`, `<ha-icon icon="mdi:eye-off-outline"></ha-icon>Csak új`, cnt("nw", (e) => !isSeen(e.id))) + `</div>` +
      `<div class="lgpt">Időtartam</div><div class="lgchips">${LOG_DUR.map(([d, n]) => chip(f.dur === d, `data-ldur="${d}"`, String(n))).join("")}</div>` +
      `<div class="lgpf"><button data-lrst${active ? "" : " disabled"}><ha-icon icon="mdi:filter-remove-outline"></ha-icon>Alaphelyzet</button>` +
      `<button class="ok" data-lpan="">Kész</button></div>`;
  }
  return `<div class="lgflt"><div class="lgbar">` +
    `<button class="lgnav" data-lsh="-1" title="Előző"${prev ? "" : " disabled"}><ha-icon icon="mdi:chevron-left"></ha-icon></button>` +
    `<button class="lgdate${panel === "d" ? " on" : ""}" data-lpan="d"><ha-icon icon="mdi:calendar-blank-outline"></ha-icon><span>${logName(range)}</span>` +
    `<small></small><ha-icon class="dd" icon="mdi:menu-down"></ha-icon></button>` +
    `<button class="lgnav" data-lsh="1" title="Következő"${next ? "" : " disabled"}><ha-icon icon="mdi:chevron-right"></ha-icon></button>` +
    `<button class="lgfb${panel === "f" ? " on" : ""}${active ? " act" : ""}" data-lpan="f"><ha-icon icon="mdi:filter-variant"></ha-icon>Szűrő${active ? `<b>${active}</b>` : ""}</button>` +
    `</div>${pan ? `<div class="lgpan">${pan}</div>` : ""}</div>`;
}

// klip a kép helyén (a kiválasztott eseményé); se nélkül üres
/** @param {{ selected: boolean, url: string | null | undefined, err: boolean }} o @returns {string} */
export const logClipHtml = ({ selected, url, err }) => selected ? (url ? `<video src="${url}" autoplay muted playsinline controls></video>`
  : `<div class="lgwait">${err ? "A klip nem érhető el" : "Klip betöltése…"}</div>`) +
  `<button class="lgback" data-lback><ha-icon icon="mdi:chart-timeline-variant"></ha-icon>Idővonal</button>` : "";

// eseménylista (legújabb elöl; egy sor = egy csoport, logGroups: a sor ideje a legkorábbi kezdés, a helyei / időtartama az összesé); ha az időszak
// több napra nyúlik (days – az éjszakát kivéve), napfejlécek
/**
 * @param {{ grps: LogGroup[], rows: number, days: boolean, selected: string | null, isSeen: (id: string) => boolean, loaded: boolean, hidden: number }} o
 * @returns {string}
 */
export function logListHtml({ grps, rows: max, days, selected, isSeen, loaded, hidden }) {
  let pd = "";
  const rows = [...grps].reverse().slice(0, max).map((g) => {
    const e = g.evs[0], k = g.evs.length;
    const dd = days ? ymd(new Date(e.start_time * 1000)) : "", hd = dd && dd !== pd ? `<div class="lgday">${logDay(dd)}</div>` : "";
    pd = dd || pd;
    const [n, ic, col] = logLabel(g.label), z = [...new Set(g.evs.flatMap(logPlaces))].join(", ");
    const car = logCarInfo(g.evs); // rendszám, ha a Frigate leolvasta
    const dur = g.end < Infinity ? Math.max(1, Math.round(g.end - e.start_time)) : null;
    const seen = g.ids.every((id) => isSeen(id));
    return hd + `<div class="lgrow${selected && g.ids.includes(selected) ? " on" : ""}${seen ? " seen" : " new"}" data-ev="${g.rep.id}">` +
      `<b>${hhmm(e.start_time)}</b><ha-icon icon="${ic}" style="color:rgb(${col})"></ha-icon><span>${n}${k > 1 ? ` ×${k}` : ""}${car ? ` – ${car}` : ""}<small>${z}${dur ? ` · ${dur < 60 ? `${dur} mp` : `${Math.round(dur / 60)} perc`}` : ""}${seen ? " · megnézve" : ""}</small></span>` +
      `<ha-icon class="pl" icon="${seen ? "mdi:check-circle-outline" : "mdi:play-circle-outline"}"></ha-icon></div>`;
  }).join("") + (grps.length > max ? `<button class="lgall" data-lmore><ha-icon icon="mdi:chevron-down"></ha-icon>Régebbiek (${grps.length - max})</button>` : "");
  const newCount = grps.filter((g) => !g.ids.every((id) => isSeen(id))).length;
  return `<div class="rs-t lgh"><span>Események${newCount ? ` · <em>${newCount} új</em>` : ""}</span>` +
    (newCount ? `<button class="lgall" data-lall title="Mind megnézettnek jelölése"><ha-icon icon="mdi:check-all"></ha-icon>Mind megnézve</button>` : "") +
    `</div><div class="rp-blk lglist">${rows || `<div class="lgnone">${!loaded ? "Betöltés…" : hidden
    ? `Nincs a szűrőnek megfelelő esemény (${hidden} rejtve)<button class="lgall" data-lrst><ha-icon icon="mdi:filter-remove-outline"></ha-icon>Szűrő törlése</button>`
    : "Nem volt esemény"}</div>`}</div>`;
}
