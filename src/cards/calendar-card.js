import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { GLASS_CARD_CSS, bindTap, bindScrollFade, tappedClass, runTapAction, HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { hasRestApi, defineElement, callApi, popupContent, withPopupContent } from "../common/ha-compat.js";
import { play, EASE, bindTapFx, FX_CSS, confirmFx, leave, shake } from "../common/animations.js";
import { TaskFeed } from "../common/task-feed.js";
import { tasksOfDay } from "../common/domain/tasks.js";
import { avatarHtml, taskRowHtml, TASK_ROW_CSS } from "./task-rows.js";
import { offlineNote } from "../common/domain/internet.js";

// =====================================================================================================================
// house-calendar-card – naptár az infó-oszlopba, a calendar-card-pro helyett. Napok csoportosítva (Ma, Holnap, Szombat ·
// nov. 1.), az esemény bal szélén és a személy fotójának gyűrűjén a naptár színe; többnapos esemény napjai („08:00-tól”, „Egész
// nap”, „09:00-ig”, „2/4. nap”); a most zajló esemény kiemelve, haladássávval; 3 órán belüli kezdésnél visszaszámlálás; a ma már
// lezajlott események nem látszanak. Adat: a HA naptár REST API-ja (5 percenként és a naptár állapotváltozásakor), percenként újrarajzol.
// Beállítás: { type: custom:house-calendar-card, calendars: [{ entity, name, color, person? }], days?: 5, max_events?: 5, visible_days?: (ennyi nap látszik, a többi görgethető; a max_events helyett), show_description?: false,
//   month_action?, tap_action? } – a havi naptárat (month_action, ha nincs: tap_action) a „Ma” fejlécre koppintás nyitja;
// az eseményre koppintva is az nyílik (lent): eseményre koppintva a havi naptár ablaka nyílik (month_action, ha nincs: tap_action), és ott az esemény
// részletei
//   látszanak: ha a művelet browser_mod ablak, amelynek tartalma custom:house-month-card, a tartalom kap egy focus: { id, day, start } beállítást
//   (a havi nézet a nap hónapját mutatja, kiválasztja a napot és megnyitja az eseményt; lásd cards/month-card.js). A kártyán belül nincs
//   részlet-nézet. A telefonos sávban (strip) az épp látszó eseményre koppintva ugyanez.
// max_events: ennyi esemény magas a lista; a többi görgetéssel érhető el, alul elhalványulás jelzi, hogy van még
// fill: true: a lista a keret által megadott magasságig ér (setFillHeight; a house-dashboard infó-oszlopában
//   álló tableten a 3D-s ház tetejéig, PC-n a dokkig, telefonon a ház legfelső jelölőjéig), annyi egész eseménnyel, amennyi elfér; álló tableten (setFillHeight exact) a teljes
//   magasságot kitölti: az alsó esemény elhalványulva, részben is látszhat
// calendars[].tasks: a személy todo-listája. A nap nyitott feladatai az eseményei
//   fölött, pipálható körrel (cards/task-rows.js); kipipálva a sor egy pillanatig áthúzva látszik, aztán eltűnik (a havi naptárban áthúzva marad).
//   A régebbi, kimaradt feladat nem jön át a mai napra (a havi naptárban a saját napján, pirossal). A feladatra (nem a körre) koppintva a havi naptár
//   nyílik azon a napon. A telefonos sávban (strip) nincs feladat.
// =====================================================================================================================
export const WEEKDAY_HEADINGS = ["Vasárnap", "Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat"];
export const MONTH_ABBR = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// a REST API időpontja: { dateTime } vagy egész napos { date: "ÉÉÉÉ-HH-NN" } (helyi idő szerint, a vége kizáró)
export const parseEventTime = (x) => (x.dateTime ? new Date(x.dateTime) : (([y, m, d]) => new Date(y, m - 1, d))(x.date.split("-").map(Number)));
export const formatHM = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
/** a HA naptár-REST egy eseménye (GET calendars/<entitás>) – a használt mezők; start / end: { dateTime } vagy egész napos { date }
 * @typedef {{ summary?: string, description?: string, location?: string, rrule?: string, uid?: string, recurrence_id?: string,
 *   start: { dateTime?: string, date?: string }, end: { dateTime?: string, date?: string } }} HaCalendarEvent */
// ---- a naptár-kártya és a havi nézet közös részei: betöltés, egy nap eseményei, az eseménysor és a stílusa ----
// az eredmény tömbjén a failed: a le nem töltött naptárak entitásai (a naptár-kártya ebből tudja, hogy a lista hiányos; a havi nézetnek
// a tömb ugyanaz) – a hibás naptár nem ad szó nélkül üres listát
export const loadCalendarEvents = async (h, cals, st, en) => { const failed = [], evs = (await Promise.all(cals.map((cal) =>
  callApi(h, "GET", `calendars/${cal.entity}?start=${encodeURIComponent(st.toISOString())}&end=${encodeURIComponent(en.toISOString())}`)
    .then((res) => /** @type {HaCalendarEvent[]} */ (res).map((e) => {
      // a részlet-nézethez a teljes leírás, a helyszín és az ismétlődés is; id: az esemény azonosítása újratöltés után
      const full = String(e.description || "").replace(/\r/g, "").split("\n").map((x) => x.trimEnd()).join("\n").trim().replace(/\n{3,}/g, "\n\n");
      return { cal, sum: (e.summary || "").trim(), desc: full.split("\n").map((x) => x.trim()).find(Boolean) || "", full,
        loc: String(e.location || "").trim(), rr: e.rrule || "", id: `${cal.entity}|${e.uid || e.summary}|${e.recurrence_id || JSON.stringify(e.start)}`,
        s: parseEventTime(e.start), e: parseEventTime(e.end), ad: !!e.start.date };
    }))
    .catch((err) => { console.warn("house-calendar", cal.entity, err); failed.push(cal.entity); return []; })))).flat();
  /** @type {any} */ (evs).failed = failed;
  return evs; };
// a [d0, d1) nap eseményei: előbb az egész naposak / korábban kezdődők, aztán kezdés szerint; ma a már lezajlottak nélkül (past: true = azok is)
export const eventsOfDay = (evs, d0, d1, now, past) => evs.filter((e) => e.s < d1 && e.e > d0 && (past || !(d0 <= now && now < d1 && e.e <= now)))
  .sort((a, b) => (b.ad || b.s < d0) - (a.ad || a.s < d0) || a.s - b.s || a.sum.localeCompare(b.sum));
// egy esemény sora a [d0, d1) napon: idő (többnaposnál -tól / -ig / Egész nap), cím, alcím (Most / visszaszámlálás / k/n. nap / leírás), fotó
export const eventRowHtml = (e, d0, d1, now, h, desc) => {
  const isToday = d0 <= now && now < d1, starts = e.s >= d0, ends = e.e <= d1, whole = e.ad || (!starts && !ends);
  const n = Math.round((startOfDay(new Date(e.e - 1)) - startOfDay(e.s)) / 864e5) + 1, k = Math.round((d0 - startOfDay(e.s)) / 864e5) + 1;
  const tm = whole ? `<div class="tm ad">Egész nap</div>`
    : starts && ends ? `<div class="tm">${formatHM(e.s)}<small>${formatHM(e.e)}</small></div>`
    : starts ? `<div class="tm">${formatHM(e.s)}<small>-tól</small></div>` : `<div class="tm">${formatHM(e.e)}<small>-ig</small></div>`;
  const live = !e.ad && e.s <= now && e.e > now && isToday, mins = Math.round((e.s - now) / 60000);
  let sub = "", cls = "";
  if (live) { sub = "Most"; cls = "live"; }
  else if (isToday && !e.ad && mins > 0 && mins <= 180) { sub = mins < 60 ? `${mins} perc múlva` : `${Math.floor(mins / 60)} ó ${mins % 60} p múlva`; cls = "soon"; }
  const parts = [sub, n > 1 ? `${k}/${n}. nap` : "", desc ? e.desc : ""].filter(Boolean);
  // haladássáv csak a napon belüli eseménynél (többnaposnál a teljes hossz aránya félrevezető)
  const pg = live && starts && ends ? `<i class="pg" style="width:${Math.min(100, ((now - e.s) / (e.e - e.s)) * 100).toFixed(1)}%"></i>` : "";
  return `<div class="ev${live ? " now" : ""}" style="--ec:${escapeHtml(e.cal.color || "#e6c27a")}">${tm}` +
    `<div class="mn"><b>${escapeHtml(e.sum || "(nincs cím)")}</b>${parts.length ? `<small class="${cls}">${escapeHtml(parts.join(" · "))}</small>` : ""}</div>` +
    `${avatarHtml(e.cal, h)}${pg}</div>`;
};
export const EVENT_ROW_CSS = `.ev { position: relative; display: grid; align-items: center; gap: 10px; min-height: 44px;
        box-sizing: border-box; overflow: hidden;
        }
      .ev::before { content: ""; position: absolute; left: 0; top: 7px; bottom: 7px; width: 3px; border-radius: 0 3px 3px 0; background: var(--ec); }
      .tm { display: flex; flex-direction: column; line-height: 1.2; font-size: var(--fs-s, 14px); }
      .tm small { font-size: var(--fs-xs, 12px); font-weight: 400; }
      .mn { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
      .mn b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .mn small { font-size: var(--fs-xs, 12px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .av { position: relative; width: 24px; height: 24px; border-radius: 50%; box-shadow: 0 0 0 2px var(--ec);
        display: grid; place-items: center; font-size: 11px; font-weight: 600; overflow: hidden; }
      .av img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
      .pg { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--ec); opacity: .9; }
      .ev[data-i] { cursor: pointer; transition: background .2s; }`; // a koppintható sor stílusa (a naptár-kártya és a havi nézet közös része)

// ---- egy esemény részletei – csak a havi nézet használja (a naptár-kártya eseményéről is az nyílik, lásd _openMonth) ----
const BYDAY_LABELS = { MO: "hétfőn", TU: "kedden", WE: "szerdán", TH: "csütörtökön", FR: "pénteken", SA: "szombaton", SU: "vasárnap" };
export const DAY_SUFFIXES = "jén án án én én án én án én én én én án én én án én án én án én én án én én án én án én án én".split(" "); // 1-jén, 2-án … 20-án, 21-én … 31-én
const formatEventDate = (d) => `${d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}. ` : ""}${MONTH_ABBR[d.getMonth()]} ${d.getDate()}.`;
const formatDuration = (ms) => {
  const m = Math.round(ms / 60000);
  if (m >= 1440) { const d = Math.floor(m / 1440), hh = Math.round((m % 1440) / 60); return `${d} nap${hh ? ` ${hh} óra` : ""}`; }
  return m < 60 ? `${m} perc` : `${Math.floor(m / 60)} óra${m % 60 ? ` ${m % 60} perc` : ""}`;
};
// az iCal RRULE magyarul (a gyakori esetek; ami nem ismert, abból „Ismétlődő”)
export const describeRrule = (rr) => {
  if (!rr) return "";
  const p = Object.fromEntries(String(rr).split(";").map((x) => x.split("="))), n = +p.INTERVAL || 1;
  let t = { DAILY: n > 1 ? `${n} naponta` : "Naponta", WEEKLY: n === 2 ? "Kéthetente" : n > 1 ? `${n} hetente` : "Hetente",
    MONTHLY: n > 1 ? `${n} havonta` : "Havonta", YEARLY: n > 1 ? `${n} évente` : "Évente" }[p.FREQ];
  if (!t) return "Ismétlődő";
  if (p.BYDAY) t += ", " + p.BYDAY.split(",").map((x) => { const m = /^([+-]?\d)?([A-Z]{2})$/.exec(x); return m ? `${m[1] ? (+m[1] < 0 ? "utolsó " : `${+m[1]}. `) : ""}${BYDAY_LABELS[m[2]] || m[2]}` : x; }).join(", ");
  if (p.BYMONTHDAY) t += ", minden " + p.BYMONTHDAY.split(",").map((x) => (+x > 0 ? `${+x}-${DAY_SUFFIXES[+x - 1]}` : "utolsó napon")).join(", ");
  const parts = [t];
  if (p.UNTIL) { const u = p.UNTIL, d = new Date(+u.slice(0, 4), +u.slice(4, 6) - 1, +u.slice(6, 8)); parts.push(`${formatEventDate(d).slice(0, -1)}-ig`); }
  if (p.COUNT) parts.push(`${p.COUNT} alkalommal`);
  return parts.join(" · ");
};
// a részlet-nézet: nap (Ma / Holnap …), cím, időpont + hossz, állapot (most zajlik / múlva / lezajlott), naptár, ismétlődés, helyszín, teljes leírás
export const eventDetailHtml = (e, now, h) => {
  const today = startOfDay(now), d0 = startOfDay(e.s), last = new Date(e.e - 1), multi = +startOfDay(last) !== +d0;
  const dd = Math.round((d0 - today) / 864e5), rel = dd === 0 ? "Ma" : dd === 1 ? "Holnap" : dd === -1 ? "Tegnap" : "";
  const nd = Math.round((startOfDay(last) - d0) / 864e5) + 1;
  const tm = e.ad ? (multi ? `${formatEventDate(e.s)} – ${formatEventDate(last)}` : "Egész nap")
    : multi ? `${formatEventDate(e.s)} ${formatHM(e.s)} – ${formatEventDate(last)} ${formatHM(e.e)}` : `${formatHM(e.s)}${e.e > e.s ? ` – ${formatHM(e.e)}` : ""}`;
  const du = e.ad ? (multi ? `${nd} nap` : "") : e.e > e.s ? formatDuration(e.e - e.s) : "";
  const live = e.s <= now && e.e > now;
  let st = "", cls = "", pb = "";
  if (live) {
    if (!e.ad) { st = `Most zajlik · még ${formatDuration(e.e - now)}`; cls = "live"; pb = `<div class="pb"><i style="width:${Math.min(100, ((now - e.s) / (e.e - e.s)) * 100).toFixed(1)}%"></i></div>`; }
    else if (multi) { st = `${Math.round((today - d0) / 864e5) + 1}/${nd}. nap`; cls = "live"; }
  } else if (e.s > now) {
    if (dd === 0) { st = `${formatDuration(e.s - now)} múlva`; cls = "soon"; }
    else if (dd >= 2) st = `${dd} nap múlva`;
  } else st = "Lezajlott";
  const pic = e.cal.person && h?.states[e.cal.person]?.attributes.entity_picture, rr = describeRrule(e.rr);
  const row = (ic, body, c = "") => `<div class="rw${c}">${ic}<div>${body}</div></div>`;
  return `<div class="dt" style="--ec:${escapeHtml(e.cal.color || "#e6c27a")}">` +
    `<div class="k">${rel ? `<b>${rel}</b><span>·</span>` : ""}${WEEKDAY_HEADINGS[e.s.getDay()].toLowerCase()}<span>·</span>${formatEventDate(e.s)}</div>` +
    `<h3>${escapeHtml(e.sum || "(nincs cím)")}</h3>` +
    `<div class="tw"><span>${tm}</span>${du ? `<span class="du">${du}</span>` : ""}</div>` +
    (st ? `<div class="st ${cls}">${escapeHtml(st)}</div>` : "") + pb +
    `<div class="ln"></div>` +
    row(`<span class="av">${escapeHtml((e.cal.name || "?")[0])}${pic ? `<img src="${escapeHtml(pic)}" alt="" onerror="this.remove()">` : ""}</span>`, `${escapeHtml(e.cal.name || e.cal.entity)} naptára`, " who") +
    (rr ? row(`<ha-icon icon="mdi:repeat"></ha-icon>`, escapeHtml(rr)) : "") +
    (e.loc ? row(`<ha-icon icon="mdi:map-marker-outline"></ha-icon>`, escapeHtml(e.loc)) : "") +
    (e.full ? row(`<ha-icon icon="mdi:text"></ha-icon>`, escapeHtml(e.full), " ds") : "") +
    `</div>`;
};
// a részlet-nézet elemei lépcsőzetesen beúsznak (dir: 1 = jobbról, a listából nyitva)
export const animateEventDetail = (root, dir = 1) => root?.querySelectorAll(".dt > *").forEach((x, i) =>
  play(x, [{ opacity: 0, transform: `translateX(${dir * 14}px)` }, { opacity: 1, transform: "none" }], { duration: 320, delay: i * 35, easing: EASE.out, fill: "backwards" }));
export const EVENT_DETAIL_CSS = `.dt { position: relative; padding: 0 2px 4px 16px; }
      .dt::before { content: ""; position: absolute; left: 0; top: 2px; bottom: 4px; width: 4px; border-radius: 4px; background: var(--ec); }
      .dt .k { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; text-transform: uppercase;
        }
      .dt .k span { opacity: .6; }
      .dt h3 { margin: 6px 0 8px; font-size: 21px; font-weight: 600; overflow-wrap: anywhere; }
      .dt .tw { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .dt .du { height: 22px; padding: 0 9px; border-radius: 11px; display: inline-grid; place-items: center; font-size: 12px; font-weight: 600;
        background: color-mix(in srgb, var(--ec) 20%, transparent); color: color-mix(in srgb, var(--ec) 70%, #fff); }
      .dt .st { display: flex; align-items: center; gap: 7px; margin-top: 6px; }
      .dt .st.soon, .dt .st.live { font-weight: 600; }
      .dt .st.live::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--ec); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ec) 30%, transparent); }
      .dt .pb { margin-top: 8px; overflow: hidden; }
      .dt .pb i { display: block; height: 100%; border-radius: 2px; background: var(--ec); }
      .dt .rw { display: flex; align-items: flex-start; gap: 10px; margin-top: 10px; line-height: 1.4; --mdc-icon-size: 18px; }
      .dt .rw > ha-icon { flex: none; width: 24px; display: flex; justify-content: center; margin-top: 1px; }
      .dt .rw.who { align-items: center; }
      .dt .rw > div { min-width: 0; }
      .dt .rw.ds > div { white-space: pre-wrap; overflow-wrap: anywhere; color: rgba(255,255,255,.9); }`;

// az eseménysor és a részlet-nézet kinézete (a naptár-kártya és a havi nézet közös része,
// a --d-* változókat a kártya adja: common/glass.js HOST_TOKENS_CSS). A sor halvány mező; a most zajló esemény a naptár színével árnyalt,
// belső gyűrűvel; a részletekben elválasztó vonal nincs.
export const EVENT_SKIN_CSS = `
      /* fejléc nagy „Ma”-val; az események sorai háttér nélkül, vékony körvonallal (a szabálykönyv
         kivétele: a naptár sorai keretesek), a színes csík és az arckép marad; „Egész nap” egy sorban.
         A havi (30 napos) naptárat a fejlécre koppintás nyitja – a fejléc a kártya
         teljes szélességében koppintható; az érintési felülete és a koppintás-hulláma a soránál nagyobb (::after,
         .rpl: a lista széléig és 8 px-szel a sor alá ér, az elrendezés nem változik) */
      .kh { position: relative; display: flex; align-items: baseline; gap: 10px; margin: 2px 2px 12px 2px; min-width: 0; cursor: pointer; transform-origin: 22px 50%; } /* a koppintás mozdulata a „Ma” körül */
      .kh b { font-size: 22px; font-weight: 600; color: rgb(var(--d-accent)); }
      .kh span { font-size: 13px; color: var(--d-t2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .kh::after, .kh > .rpl { content: ""; position: absolute; inset: -2px -2px -8px; border-radius: 12px; }
      .day.today { display: none; }
      .day { margin: 16px 2px 8px; }
      .day b { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); }
      .ev { background: none; box-shadow: inset 0 0 0 1px rgba(255,255,255,.11); border-radius: 14px; margin-bottom: 6px; padding: 8px 10px 8px 14px; }
      .ev { grid-template-columns: 60px minmax(0, 1fr) 26px; }
      .tm.ad { white-space: nowrap; font-size: 11.5px; }
      .mn b { font-size: 15px; }
      .ev.now { background: color-mix(in srgb, var(--ec) 12%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ec) 38%, transparent); }
      .ev[data-i]:active { background: var(--d-pressed); }
      .tm { font-weight: 600; }
      .tm small { color: var(--d-t3); }
      .tm.ad, .mn small { color: var(--d-t2); }
      .mn b { font-weight: 600; }
      .mn small.soon, .mn small.live { color: rgb(var(--d-accent)); font-weight: 600; }
      .av { background: var(--d-track); }
      .dt .k { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .dt .k b { color: rgb(var(--d-accent)); font-weight: 700; }
      .dt h3 { letter-spacing: -.01em; line-height: 1.15; }
      .dt .tw { font-size: 16px; font-weight: 600; }
      .dt .st { font-size: 13px; color: var(--d-t2); }
      .dt .st.soon, .dt .st.live { color: rgb(var(--d-accent)); }
      .dt .pb { height: 6px; border-radius: 3px; background: var(--d-track); }
      .dt .ln { border-top: 0; margin: 8px 0 0; }
      .dt .rw { font-size: 14px; }
      .dt .rw > ha-icon { color: var(--d-t3); }`;

export class HouseCalendarCard extends HouseCard {
  setConfig(c) {
    if (!Array.isArray(c.calendars) || !c.calendars.length) throw new Error("calendars kell");
    this._c = { days: 5, max_events: 5, show_description: false, ...c };
    this._events = null;
    this._failed = []; this._retryMs = 0; clearTimeout(this._retryTimer);
    // a személyek feladatlistái (calendars[].tasks); _closing: a most kipipált feladatok, az eltűnésükig a helyükön (áthúzva)
    this._taskFeed?.stop();
    this._closing = new Set();
    this._taskFeed = new TaskFeed({ calendars: this._c.calendars, onChange: () => this._render() });
    if (this.isConnected && this._hass) this._taskFeed.start(this._hass);
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      ${GLASS_CARD_CSS}
      ha-card { padding: 14px 12px 8px; }
      .day { display: flex; align-items: baseline; gap: 8px; }
      /* a sarokgomb közepével egy vonalban */
      .day span { font-size: var(--fs-xs, 12px); }
      .ls { overflow-y: auto; }
      /* görgetéskor a lista teteje a sarokgomb (Havi) sávjában teljesen eltűnik – különben a szöveg a gomb alá úszna */
      .ls.sc.fs:not(.fe) { -webkit-mask-image: linear-gradient(180deg, transparent 0 34px, #000 50px); mask-image: linear-gradient(180deg, transparent 0 34px, #000 50px); }
      .ls.sc.fs.fe { -webkit-mask-image: linear-gradient(180deg, transparent 0 34px, #000 50px, #000 calc(100% - 28px), transparent);
        mask-image: linear-gradient(180deg, transparent 0 34px, #000 50px, #000 calc(100% - 28px), transparent); }
      ${EVENT_ROW_CSS}
      ${TASK_ROW_CSS}
      /* az üres (és a hiba-) szöveg a „Ma” fejléc alatt */
      .none { padding: 7px 4px 8px; line-height: 18px; text-wrap: balance; font-size: 13px; color: var(--d-t2); }
      /* a hibajelzés (a lista alatt; a korábban betöltött események megmaradnak) */
      /* alul margó helyett belső térköz – a margó átcsúszott a .body-n (a kártya magassága hibasornál 2 px-szel változott,
         a ház 1 px-et ugrott) */
      .er { display: flex; align-items: center; gap: 6px; margin: 2px 4px 0; padding-bottom: 2px; font-size: var(--fs-xs, 12px); line-height: 16px;
        white-space: nowrap; --mdc-icon-size: 15px;  color: var(--d-t2); }
      .er ha-icon { flex: none; color: var(--c-accent, #e6c27a); }
      .er span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
      .body { min-height: 32px; }
      /* telefonon (strip) egy sor: a legközelebbi esemény; ha a napokban nincs, a kártya nem látszik */
      :host([strip][ures]) { display: none !important; }
      :host([strip]) ha-card { padding: 6px 10px 6px 12px; }
      :host([strip]) .body { min-height: 0; }
      .cs { display: flex; align-items: center; gap: 8px; height: 28px; font-size: var(--fs-s, 14px); }
      .cs::before { content: ""; flex: none; width: 3px; height: 18px; border-radius: 2px; background: var(--ec); }
      .cs .cw { flex: none; font-size: var(--fs-xs, 12px); white-space: nowrap;  color: var(--d-t2); }
      .cs .cw b { color: var(--c-accent, #e6c27a); font-weight: 600; margin-right: 3px; }
      .cs .cw.live b { color: var(--ec); }
      .cs .ct { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;  font-weight: 600; }
      .cs .av { flex: none; width: 22px; height: 22px; }
      /* telefonos két sáv (col attribútum): a két legközelebbi esemény, mindegyik két sorban (nap · idő, alatta a cím) */
      .cs.two { height: auto; align-items: center; padding: 3px 0; }
      .cs.two::before { align-self: stretch; height: auto; }
      .cs.two .c2 { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .cs.two + .cs.two { margin-top: 4px; }
      /* ---- kinézet – „Naptár” cím nincs, a hely az eseményeké ---- */
      ${HOST_TOKENS_CSS}
      ${EVENT_SKIN_CSS}
      .day span { color: var(--d-t3); }
      .day.today b { color: rgb(var(--d-accent)); }
      /* koppintás-hullám (a közös bindTapFx) a fejlécen és az eseményeken (.ev: pozicionált, vág) */
      ${FX_CSS}
    </style><ha-card><div class="body"><div class="wait">Naptár betöltése…</div></div></ha-card>`;
    // eseményre (a sávban az épp látszó sorra) koppintva a havi naptár nyílik, azon az eseményen; a „Ma” fejléc (a Havi gomb
    // helyett) – és a telefonos sávban az eseménytelen koppintás – a havi naptárat nyitja focus nélkül; a listában máshol az eseménytelen koppintás
    // nem csinál semmit. A fejléchez tartozik a fölötte lévő kártyaszél is (a kártya teteje és a fejléc alja közti sáv: legalább 44 px magas)
    bindTap(this.shadowRoot.querySelector("ha-card"), (e) => {
      // feladat – a körre koppintva kész, a sor többi részére a havi naptár azon a napon
      const path = e.composedPath(), tk = !this.hasAttribute("strip") && path.find((n) => n.classList?.contains("tk")), task = tk && this._taskRows?.get(tk.dataset.t);
      if (task) { if (path.some((n) => n.classList?.contains("ck"))) this._complete(task[0]); else this._openMonth(null, task[1]); return; }
      const row = e.composedPath().find((n) => n.classList?.contains(this.hasAttribute("strip") ? "cs" : "ev")), hit = row && this._tapRows?.[+row.dataset.i];
      if (hit) { this._openMonth(hit[0], hit[1]); return; }
      const monthBtn = this.shadowRoot.querySelector(".kh")?.getBoundingClientRect();
      if (this.hasAttribute("strip") || tappedClass(e, "kh") || (monthBtn && monthBtn.bottom > this.getBoundingClientRect().top && e.clientY <= monthBtn.bottom + 8)) this._openMonth();
    });
    // koppintás-hullám – csak látvány, a művelet a fenti bindTap-é (görgetés után nem nyit)
    bindTapFx(this.shadowRoot, ".kh, .ev[data-i], .tk");
    this._stateKey = null;
  }

  set hass(h) {
    this._hass = h;
    // a naptár állapota (következő esemény / folyamatban) változott: újratöltés
    const sk = this._c.calendars.map((x) => { const s = h.states[x.entity]; return `${s?.state}|${s?.attributes.message}|${s?.attributes.start_time}`; }).join("#");
    if (sk !== this._stateKey) { this._stateKey = sk; this._load(); }
    this._taskFeed.setHass(h);
  }

  getCardSize() { return 5; }

  // ennyi px-szel magasabb most a kártya átmenetileg (a kitöltős lista alatti hibasor, lásd _render) – a keret elrendezése
  // (a 3D-s ház és a kicsi szint helye, layout.js _infoTransient) ezt nem követi
  get transientHeight() { return this._transientH || 0; }

  // legfeljebb ennyivel nőhet így a kártya (a keret adja: álló tableten a 3D-s ház tetejéig maradó hely, máshol korlátlan); ha
  // változik, és most hibasor látszik, újrarajzol (a lista vagy rövidül, vagy nem)
  setTransientRoom(px) {
    if (px === this._trRoom) return;
    this._trRoom = px;
    if (this._c?.fill && this._failed?.length) this._render();
  }

  // fill: true: a keret adja meg, milyen magas lehet a kártya; a lista ehhez igazodik (lásd _render)
  setFillHeight(px, exact = false) {
    const v = px > 0 ? Math.floor(px) : 0;
    if (!this._c?.fill || (v === (this._fillHeight || 0) && exact === !!this._fillExact)) return;
    this._fillHeight = v;
    this._fillExact = exact;
    this._render();
  }

  connectedCallback() {
    super.connectedCallback();
    // a percenkénti frissítés a perc elejéhez igazítva (a „most” jelzés nem késik egy percet)
    clearTimeout(this._tick0); clearInterval(this._tick);
    this._tick0 = setTimeout(() => { this._render(); this._tick = setInterval(() => this._render(), 60000); }, 60500 - (Date.now() % 60000));
    this._reload = setInterval(() => this._load(), 300000);
    if (this._hass) { this._load(); this._taskFeed?.start(this._hass); }
  }

  disconnectedCallback() {
    super.disconnectedCallback(); clearTimeout(this._tick0); clearInterval(this._tick); clearInterval(this._reload); clearTimeout(this._retryTimer);
    this._taskFeed?.stop(); this._closing?.clear();
  }

  // a havi naptár megnyitása; ev + day (a lista napja, helyi YYYY-MM-DD): a havi nézet ezt az eseményt nyitja meg.
  // A művelet mély másolata kapja a focus-t (az élő beállítás nem módosul); ha nem browser_mod ablak custom:house-month-card tartalommal, a művelet
  // változatlanul fut (mint a fejlécre koppintva). Esemény nélkül, csak nappal (feladatra koppintva) a havi nézet azt a napot választja ki
  _openMonth(ev, day) {
    let a = this._c.month_action || this._c.tap_action;
    if (day && popupContent(a)?.type === "custom:house-month-card") {
      a = withPopupContent(a, {
        focus: { day: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`, ...(ev ? { id: ev.id, start: ev.s.toISOString() } : {}) },
        // telefonon (strip) a sávra koppintás az egyetlen út a havi nézethez: ott nem zárul magától (a 60 mp-es zárás a falitabletnek szól – month-card idle_close)
        ...(this.hasAttribute("strip") ? { idle_close: 0 } : {}),
      });
    }
    runTapAction(this, a, this._c.calendars[0].entity);
  }

  // ha egy naptár nem töltődött le, a korábban betöltött eseményei megmaradnak, a kártya jelzi a hibát (_render: .er), és rövidesen
  // újrapróbálja (30 mp, majd egyre ritkábban, legfeljebb 5 percenként) – különben a hibás naptár eseményei eltűnnének (az 5 perces újratöltéskor egy
  // pillanatnyi hiba is), és ha minden naptár hibázott, „Nincs esemény a következő 7 napban” állt, hibajelzés nélkül
  async _load() {
    const h = this._hass;
    if (!hasRestApi(h)) return;
    const seq = (this._loadSeq = (this._loadSeq || 0) + 1), cals = this._c.calendars, st = startOfDay(new Date());
    let evs, failed;
    try { evs = await loadCalendarEvents(h, cals, st, addDays(st, this._c.days)); failed = /** @type {any} */ (evs).failed || []; }
    catch (err) { console.warn("house-calendar-card", err); evs = []; failed = cals.map((c) => c.entity); }
    if (seq !== this._loadSeq) return; // közben újabb betöltés indult (annak az eredménye számít)
    if (failed.length && this._events) evs = evs.concat(this._events.filter((e) => failed.includes(e.cal.entity)));
    this._events = evs;
    this._failed = cals.filter((c) => failed.includes(c.entity));
    clearTimeout(this._retryTimer);
    if (failed.length) {
      this._retryMs = Math.min(300000, this._retryMs ? this._retryMs * 2 : 30000);
      this._retryTimer = setTimeout(() => { if (this.isConnected) this._load(); }, this._retryMs);
    } else this._retryMs = 0;
    this._render();
  }

  // a személyek feladatai a naptárak sorrendjében, mindegyikhez a naptár-beállítása (szín, név, fotó)
  /** @returns {import("../common/domain/tasks.js").CalendarTask[]} */
  _allTasks() {
    return this._taskFeed.tasks(this._c.calendars);
  }

  // kipipálás: a sor azonnal kész (áthúzva), a HA-nak elküldve; siker után egy pillanatig marad, aztán elhalványulva eltűnik. Hibánál visszaáll, a kör megrázkódik
  _complete(t) {
    if (this._closing.has(t.uid)) return;
    navigator.vibrate?.(20);
    this._closing.add(t.uid);
    this._render();
    const row = () => [...this.shadowRoot.querySelectorAll(".tk")].find((x) => /** @type {HTMLElement} */ (x).dataset.t === t.uid);
    confirmFx(row()?.querySelector(".ck span"));
    this._taskFeed.setDone(t, true).then((ok) => {
      if (!ok) { this._closing.delete(t.uid); this._render(); shake(row()?.querySelector(".ck span")); return; }
      this.later(() => {
        const drop = () => { this._closing.delete(t.uid); this._render(); }, el = row();
        if (el) leave(el, drop); else drop();
      }, 1100);
    });
  }

  _render() {
    const card = this.shadowRoot?.querySelector(".body"), h = this._hass;
    if (!card || !h || !this._events) return;
    const now = new Date(), today = startOfDay(now);
    // telefonos sáv: a legközelebbi (folyamatban lévő vagy következő) esemény egy sorban
    if (this.hasAttribute("strip")) {
      this._listKey = null;
      const col = this.hasAttribute("col"), fill = col && this._c.fill && this._fillHeight > 0, N = fill ? 8 : col ? 2 : 1, list = [];
      for (let i = 0; i < this._c.days && list.length < N; i++) { const d0 = addDays(today, i); for (const e of eventsOfDay(this._events, d0, addDays(today, i + 1), now)) if (list.length < N && !list.some((x) => x[0] === e)) list.push([e, i]); }
      this.toggleAttribute("ures", !list.length);
      // egy esemény sora; two: egymás alatt a nap és a cím (infó-oszlop), különben egy sorban (telefon)
      const row = (/** @type {any[]} */ [ev, di], i, two) => {
        const live = !ev.ad && ev.s <= now && ev.e > now, d0 = addDays(today, di);
        const day = di === 0 ? "Ma" : di === 1 ? "Holnap" : WEEKDAY_HEADINGS[d0.getDay()];
        const tm = ev.ad ? "egész nap" : live ? "most" : ev.s < d0 ? `${formatHM(ev.e)}-ig` : formatHM(ev.s);
        const text = `<span class="cw${live ? " live" : ""}"><b>${day}</b>${tm}</span><span class="ct">${escapeHtml(ev.sum || "(nincs cím)")}</span>`;
        return `<div class="cs${two ? " two" : ""}" data-i="${i}" style="--ec:${escapeHtml(ev.cal.color || "#e6c27a")}">${two ? `<span class="c2">${text}</span>` : text}` +
          `${avatarHtml(ev.cal, h)}</div>`;
      };
      card.innerHTML = col ? list.map((x, i) => row(x, i, true)).join("") : list.length ? row(list[0], 0, false) : "";
      if (fill) { // annyi esemény, amennyi a megadott magasságba elfér (legalább egy)
        const rows = [...card.children], room = this._fillHeight - (this.offsetHeight - card.offsetHeight);
        let n = 0;
        for (const r of rows) { if (r.offsetTop - rows[0].offsetTop + r.offsetHeight <= room) n++; else break; }
        for (const r of rows.slice(Math.max(1, n))) r.remove();
      }
      this._tapRows = list.map(([e, i]) => [e, addDays(today, i)]);
      this.dispatchEvent(new Event("house-strip", { bubbles: true, composed: true }));
      return;
    }
    let html = "";
    this._tapRows = []; // [esemény, a lista napja] soronként (a koppintás ezt keresi ki)
    this._taskRows = new Map(); // feladat uid → [feladat, a napja]
    const tasks = this._allTasks();
    // a lista élén nagy „Ma” a teljes dátummal (mint az időjárásnál a hőfok vezeti a kártyát);
    // a mai nap külön címkéje ilyenkor rejtve (CSS)
    const monthBtn = `<div class="kh" role="button" aria-label="Havi naptár"><b>Ma</b><span>${now.toLocaleDateString("hu-HU", { month: "long", day: "numeric" })}, ${now.toLocaleDateString("hu-HU", { weekday: "long" })}</span></div>`;
    for (let i = 0; i < this._c.days; i++) {
      const d0 = addDays(today, i), d1 = addDays(today, i + 1), evs = eventsOfDay(this._events, d0, d1, now), tks = tasksOfDay(tasks, d0, today, false, this._closing);
      if (!evs.length && !tks.length) continue;
      const title = i === 0 ? "Ma" : i === 1 ? "Holnap" : WEEKDAY_HEADINGS[d0.getDay()];
      html += `<div class="day${i === 0 ? " today" : ""}"><b>${title}</b><span>${MONTH_ABBR[d0.getMonth()]} ${d0.getDate()}.</span></div>`;
      for (const t of tks) { this._taskRows.set(t.uid, [t, d0]); html += taskRowHtml(this._closing.has(t.uid) ? { ...t, done: true } : t, t.cal, h, false, this._c.show_description); }
      for (const e of evs) html += eventRowHtml(e, d0, d1, now, h, this._c.show_description).replace('<div class="ev', `<div data-i="${this._tapRows.push([e, d0]) - 1}" class="ev`);
    }
    // hibajelzés, ha egy naptár nem töltődött le (a korábbi eseményei a listában maradnak); ha mind hibás és nincs mit mutatni, ez a szöveg
    const F = this._failed || [], allFailed = F.length && F.length === this._c.calendars.length;
    const erHtml = F.length ? `<div class="er"><ha-icon icon="mdi:calendar-alert"></ha-icon><span>${allFailed ? "A naptár most nem érhető el" : `${escapeHtml(F.map((c) => c.name || c.entity).join(" és "))} naptára most nem érhető el`}${offlineNote(h)}</span></div>` : "";
    // változatlan lista és méret mellett nem íródik újra
    const listKey = [monthBtn, html, erHtml, this._fillHeight, this._fillExact, this._trRoom, this._c.visible_days].join("\u0001");
    if (listKey === this._listKey && card.firstElementChild) return;
    this._listKey = listKey;
    this._transientH = 0; // csak a kitöltős ág állítja (lásd ott)
    // üres listánál (és ha minden naptár hibás) a szöveg a „Ma” fejléc alatt – a fejléc miatt a lista sosem üres, ezért külön ág kell az
    // „üres” és a „nem érhető el” szövegnek
    if (!html) { card.innerHTML = monthBtn + (allFailed ? `<div class="none">A naptár most nem érhető el${offlineNote(h)}</div>` : `<div class="none">Nincs esemény a következő ${this._c.days} napban</div>${erHtml}`); return; }
    // a lista max_events esemény magas (visible_days megadásakor: annyi nap,), a többi görgethető;
    // a percenkénti újrarajzolás nem ugrik vissza a tetejére
    const top = card.querySelector(".ls")?.scrollTop ?? 0;
    card.innerHTML = `<div class="ls sc">${monthBtn}${html}</div>${erHtml}`;
    const ls = card.firstElementChild, vd = +this._c.visible_days || 0;
    if (vd > 0) {
      const next = ls.querySelectorAll(".day")[vd]; // az első nem látszó nap fejléce
      if (next?.offsetTop) {
        ls.style.maxHeight = `${next.offsetTop - ls.offsetTop}px`;
        ls.scrollTop = top;
        bindScrollFade(ls, false);
      }
      return;
    }
    const evEls = ls.querySelectorAll(".ev, .tk");
    if (this._c.fill && this._fillHeight > 0) {
      // a lista annyi egész eseményig ér, amennyi a kártya megadott magasságába (a keret és a fejléc után) belefér
      // a hibasor (.er) nem növeli a kártyát – a lista a hibasor nélküli magasságánál ennyivel alacsonyabb (az alja
      // elhalványul, görgethető). Ha a hibasor a lista alá kerülne, a kártya ~20 px-szel nőne, és a 3D-s ház a hiba idejére lejjebb ugrana
      const er = card.querySelector(".er"), es = er && getComputedStyle(er), erH = er ? er.offsetHeight + (parseFloat(es.marginTop) || 0) + (parseFloat(es.marginBottom) || 0) : 0;
      const room = this._fillHeight - (this.offsetHeight - ls.offsetHeight - erH);
      let lh = ls.scrollHeight;
      if (lh > room + 1) {
        let fit = 0;
        for (const el of evEls) { const b = el.offsetTop - ls.offsetTop + el.offsetHeight + 4; if (b <= room) fit = b; else break; }
        lh = (!this._fillExact && fit) || Math.max(40, room);
      }
      // ha a hibasor a lista mellett is belefér a kitöltési magasságba (rövid lista, ill. az egész eseményekig vágott lista
      // alatti maradék) és a keret szerint is van alatta hely (setTransientRoom), a lista nem rövidül – különben mindig a hibasornyival (20 px) rövidebb lenne, így
      // 1 eseménynél az egyetlen esemény csak félig látszott (45 px-ből 29). A kártya ilyenkor a hibasornyival magasabb; ezt a keret átmenetinek veszi
      // (transientHeight → layout.js _infoTransient): a 3D-s ház és a kicsi szint nem mozdul. Ha nem fér el, marad a lista rövidítése (a kártya magassága változatlan)
      const keep = erH > 0 && lh + erH <= room && erH <= (this._trRoom ?? Infinity);
      this._transientH = keep ? erH : 0;
      if (lh < ls.scrollHeight || (erH && !keep)) {
        ls.style.maxHeight = `${Math.max(40, keep ? lh : lh - erH)}px`;
        ls.scrollTop = top;
        bindScrollFade(ls, false);
      }
      return;
    }
    const last = evEls[this._c.max_events - 1];
    if (evEls.length > this._c.max_events && last?.offsetHeight) {
      ls.style.maxHeight = `${last.offsetTop - ls.offsetTop + last.offsetHeight + 4}px`;
      ls.scrollTop = top;
      bindScrollFade(ls, false);
    }
  }
}
defineElement("house-calendar-card", HouseCalendarCard, { name: "Naptár (Nappali)", description: "Napok csoportosítva, személy fotójával, többnapos események, most zajló kiemelve, visszaszámlálás" });
