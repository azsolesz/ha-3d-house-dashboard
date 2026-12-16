import { HouseCard } from "../common/core/card.js";
import { animate, calm, confirmFx, shake } from "../common/animations.js"; // minden animáció a közös modulon megy át (sebesség, kikapcsoló)
import { escapeHtml, hm } from "../common/core/format.js";
import { nameDayOf } from "../common/name-days.js";
import { bindTapFx, TAP_FX_CSS } from "../camera/camera-controls.js";
import { POPUP_TOKENS, HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { WEEKDAY_HEADINGS, startOfDay, addDays, loadCalendarEvents, eventsOfDay, eventRowHtml, EVENT_ROW_CSS, eventDetailHtml, animateEventDetail, EVENT_DETAIL_CSS, EVENT_SKIN_CSS } from "./calendar-card.js";
import { hasRestApi, defineElement } from "../common/ha-compat.js";
import { TaskFeed } from "../common/task-feed.js";
import { tasksOfDay, isOverdue } from "../common/domain/tasks.js";
import { avatarHtml, taskRowHtml, TASK_ROW_CSS } from "./task-rows.js";
import { offlineNote } from "../common/domain/internet.js";

// house-month-card – havi naptár a „Havi” gomb ablakába, a HA beépített calendar kártyája helyett. Hétfővel kezdődő rács
// Lapozás: ‹ Ma › kapszula, vízszintes húzás (irány szerinti beúszás); a szomszéd hónapok előre betöltődnek.
// Hetenként egy CSS-rács – fölül a nap fejléce, alatta „sávok” (egész napos / többnapos esemény
// sávkiosztással: a hét napjain át egy darabban, a címe egyszer, teljes hosszban olvasható), alattuk a napon belüli események
// (pötty + idő + cím); ami nem fér ki: „+N”. A mai nap pezsgő korongban, a múlt halványabb, a kiválasztott nap pezsgő kerettel
// a magyar ünnepnapok piros számmal és névvel. Fölül a személyek (fotó + havi eseményszám) – koppintásra elrejthetők.
// Alul a kiválasztott nap: dátum-lap, ünnep / névnap, eseményei a naptár-kártya soraival.
// eseményre koppintva a nap-panel helyén az esemény részletei (mint a naptár-kártyán), „Vissza” gombbal; másik napnál bezárul.
// focus: { id, day: "ÉÉÉÉ-HH-NN", start: ISO } – a naptár-kártya eseményére koppintva nyílik az ablak ezzel: a nap hónapját mutatja
//   kiválasztja a napot, és az események megérkezése után magától megnyitja az esemény részleteit (id szerint; ha nincs, az adott nap azonos kezdésű
//   eseménye; ha az sincs, a nap eseményei látszanak), és szükség esetén a nap-panelt a látható részre görgeti (_revealAgenda)
//   Az így nyitott ablak idle_close mp (alap 60) érintés nélkül bezárul (mint a naptár-kártyán belüli részlet); a „Havi” gombról nyitott nem (alap 0)
// calendars[].tasks: a személy todo-listája. A rács napjaiban az események után a
//   feladatok gyűrűvel (kész: telt gyűrű, áthúzva; elmaradt: piros gyűrű); a nap-panelen az események alatt „Feladatok”: pipálható sorok (a pipa
//   visszavonható), mai és későbbi napnál „+ Feladat” gomb – az űrlap (szöveg, kié) saját, állandó DOM-rész a nap-panel alatt: az újrarajzolás nem
//   viszi el a begépelt szöveget. A felvett feladat a kiválasztott napra kerül (todo.add_item due_date). Egy személy elrejtése a feladatait is elrejti.
//   focus: { day } (esemény nélkül): csak a nap kiválasztása (a főoldal naptárában feladatra koppintva).
// Beállítás: { type: custom:house-month-card, calendars: [{ entity, name, color, person?, tasks? }], show_description?: true, max_rows?: 4, focus?, idle_close? }
//   max_rows: ennyi sor (sáv + esemény) fér egy napba; a régi max_chips is elfogadott
export const GRID_WEEKDAY_ABBR = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
export const MONTH_NAMES = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];
const GRID_MONTH_ABBR = ["jan", "febr", "márc", "ápr", "máj", "jún", "júl", "aug", "szept", "okt", "nov", "dec"];
const key = (d) => `${d.getFullYear()}-${d.getMonth()}`;
const EZ = "cubic-bezier(.2,.8,.3,1)", SPR = "cubic-bezier(.3,1.5,.5,1)";

// magyar munkaszüneti napok (h: igen = piros szám) és néhány jeles nap; a mozgó ünnepek a húsvétból (Meeus-algoritmus)
const FIXED_HOLIDAYS = { "0-1": "Újév", "2-15": "Nemzeti ünnep", "4-1": "A munka ünnepe", "7-20": "Államalapítás", "9-23": "Nemzeti ünnep",
  "10-1": "Mindenszentek", "11-24": "Szenteste", "11-25": "Karácsony", "11-26": "Karácsony" };
const NOTABLE_DAYS = { "1-14": "Valentin-nap", "9-31": "Halloween", "11-6": "Mikulás", "11-31": "Szilveszter" };
const easterDate = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
};
const holidayCache = {};
export const holidayOf = (d) => {
  const y = d.getFullYear();
  if (!holidayCache[y]) {
    const ea = easterDate(y), t = {};
    for (const [n, h] of [[-2, "Nagypéntek"], [0, "Húsvét"], [1, "Húsvéthétfő"], [49, "Pünkösd"], [50, "Pünkösdhétfő"]]) t[+addDays(ea, n)] = { n: h, h: true };
    const may1 = new Date(y, 4, 1);
    t[+addDays(may1, (7 - may1.getDay()) % 7)] = { n: "Anyák napja", h: false }; // május első vasárnapja
    holidayCache[y] = t;
  }
  const k = `${d.getMonth()}-${d.getDate()}`;
  return FIXED_HOLIDAYS[k] ? { n: FIXED_HOLIDAYS[k], h: true } : holidayCache[y][+d] || (NOTABLE_DAYS[k] ? { n: NOTABLE_DAYS[k], h: false } : null);
};

export class HouseMonthCard extends HouseCard {
  setConfig(c) {
    if (!Array.isArray(c.calendars) || !c.calendars.length) throw new Error("calendars kell");
    this._c = { show_description: true, ...c };
    this._rows = Math.max(2, +(c.max_rows || c.max_chips) || 4);
    // az eseményről (focus) nyitott ablak idle_close mp (alap 60) érintés nélkül bezárul – mint a naptár-kártyán belüli részlet és a ház
    // ablakai; minden érintés, görgő, billentyű újraindítja. A „Havi” gombról nyitott ablak magától nem zárul (alap 0) – _armIdleClose
    this._idleS = Math.max(0, +(c.idle_close ?? (c.focus ? 60 : 0)) || 0);
    if (!this._idleBound) {
      this._idleBound = true;
      for (const t of ["pointerdown", "wheel", "keydown"]) this.addEventListener(t, () => this._armIdleClose(), { capture: true, passive: true });
    }
    this._armIdleClose();
    const t = startOfDay(new Date());
    this._m = new Date(t.getFullYear(), t.getMonth(), 1);
    this._sel = t;
    // focus – a megadott nap hónapja és napja; az esemény megnyitása a nap-panel első rajzolásakor (_renderAgenda), amint megvannak az események
    const fd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(c.focus?.day || ""));
    this._focus = null;
    if (fd) { const day = new Date(+fd[1], /** @type {any} */ (fd[2]) - 1, +fd[3]); this._sel = day; this._m = new Date(day.getFullYear(), day.getMonth(), 1); this._focus = { ...c.focus, date: day }; }
    this._detailId = null;
    this._cache = {};
    this._off = new Set(); // elrejtett naptárak (entity)
    // a feladatlisták; _flipped: az ablakban most átpipált feladatok – a helyükön maradnak (nem ugranak a lista aljára)
    this._taskFeed?.stop();
    this._flipped = new Set();
    this._taskFeed = new TaskFeed({ calendars: this._c.calendars, onChange: () => { this._renderGrid(); this._renderAgenda(); } });
    if (this.isConnected && this._hass) this._taskFeed.start(this._hass);
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; ${POPUP_TOKENS}
        --acc: var(--c-accent); --hol: var(--c-crit); --ln: rgba(255,255,255,.06); --lh: 21px; }
      ha-card { background: none; border: 0; box-shadow: none; padding: 2px 2px 8px; color: #eef1f5; /* mindig sötét üvegen: nem a HA alaptémájából */ font-variant-numeric: tabular-nums; }
      button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      ${TAP_FX_CSS}
      /* ---- fejléc: hónap, személyek, lapozó kapszula ---- */
      .mh { display: flex; align-items: flex-end; gap: 12px; margin: 0 4px 16px; }
      .ttl { flex: 1; min-width: 0; }
      .ttl h2 { margin: 0; display: flex; align-items: baseline; gap: 10px; line-height: 1.05; font-weight: 600;  font-size: 30px; letter-spacing: -.02em; }
      .ttl h2 span { font-weight: 300; letter-spacing: -.3px; }
      .lgs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
      .lg { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px 0 4px; border-radius: var(--r-pill);

        font-weight: 500; transition: opacity .25s, background .25s, border-color .25s, transform .12s;  border: 0; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ec) 38%, transparent); background: color-mix(in srgb, var(--ec) 12%, transparent); font-size: 15px; }
      .lg .av { width: 28px; height: 28px; box-shadow: 0 0 0 2px var(--ec); font-size: 11px; }
      .lg em { font-style: normal; font-size: var(--fs-xs); font-weight: 600; color: color-mix(in srgb, var(--ec) 70%, #fff); }
      .lg.off {  background: var(--d-raised); box-shadow: none; opacity: .5; }
      .lg.off .av { filter: grayscale(1); box-shadow: 0 0 0 1.5px rgba(255,255,255,.3); }
      .lg:active { transform: scale(.95); }
      .nav { flex: none; display: flex; align-items: center; gap: 2px; height: 60px; padding: 4px; box-sizing: border-box; border-radius: var(--r-pill);
         border: 0; background: var(--d-surface); box-shadow: none; }
      .nav button { position: relative; overflow: hidden; height: 52px; min-width: 52px; display: grid; place-items: center; border-radius: var(--r-pill); --mdc-icon-size: 26px;
        color: rgba(255,255,255,.82); transition: background .25s, color .25s, box-shadow .25s; }
      .nav .td { padding: 0 20px; font-weight: 600;  font-size: 15px; }
      .nav .td.here { color: var(--txt-3); }
      .nav .td:not(.here) { color: #fff;
         background: rgba(var(--d-accent), .14); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .45); }
      .nav button:active {  background: var(--d-pressed); }
      /* ---- rács ---- */
      .gw { container-type: inline-size; }
      .wd { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); margin-bottom: 6px; }
      .wd span { padding: 0 9px; font-weight: 600; text-transform: uppercase; }
      .g { position: relative; border-radius: var(--r-tile); overflow: hidden; touch-action: pan-y;  border: 0; background: none; box-shadow: none; }
      /* a kiválasztott nap: a dokk szintválasztójának csúszó üveglencséje (rugózva átúszik, fénycsík fut rajta) */
      .lens { position: absolute; left: 0; top: 0; width: 0; height: 0; border-radius: var(--r-inner); pointer-events: none; overflow: hidden;
         background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
      .lens .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
         background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
      .dn, .hn { position: relative; z-index: 1; }
      .wk { position: relative; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); --hh: 32px; row-gap: 2px; min-height: 96px;  column-gap: 3px; }
      .wk + .wk {  border-top: 0; margin-top: 3px; }
      .c { grid-row: 1 / -1; position: relative; overflow: hidden; display: flex; align-items: flex-start; gap: 6px; padding: 5px 6px 0; box-sizing: border-box;
        min-width: 0; text-align: left; transition: background .25s, box-shadow .25s;  background: var(--d-surface); border-radius: var(--d-r-inner); }
      .wk > .c:not(:first-child) {  border-left: 0; }
      .c.we {  background: rgba(255,255,255,.075); }
            .dn { flex: none; min-width: 26px; height: 26px; padding: 0 5px; box-sizing: border-box; border-radius: 13px; display: inline-flex; align-items: center; justify-content: center;
        font-size: 15px; font-weight: 600; letter-spacing: -.2px; }
      .dn small { font-size: 11px; font-weight: 500; margin-right: 3px; color: var(--txt-2, rgba(255,255,255,.66)); }
      .c.ps .dn { color: rgba(255,255,255,.42); font-weight: 500; }
      .c.om .dn { color: rgba(255,255,255,.26); font-weight: 400; }
      .c.hd .dn { color: var(--hol); }
      .c.td .dn { background: var(--acc); color: #241c0e; font-weight: 800;  box-shadow: none; }
      .hn { min-width: 0; margin-top: 6px; font-size: 10.5px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        color: color-mix(in srgb, var(--hol) 85%, transparent); }
      .hn.nt { color: var(--txt-3, rgba(255,255,255,.48)); font-weight: 500; }
      .c.om .hn { opacity: .5; }
      /* sávok: egész napos / többnapos */
      .bar { z-index: 1; pointer-events: none; margin: 0 4px; padding: 0 7px; display: flex; align-items: center; gap: 4px; min-width: 0; border-radius: 7px;
        font-size: 12px; font-weight: 650; line-height: 1; white-space: nowrap; overflow: hidden; color: #12151b;
        background: linear-gradient(180deg, color-mix(in srgb, var(--ec) 92%, #fff), color-mix(in srgb, var(--ec) 78%, #1a1f28));
         box-shadow: none; }
      .bar span { overflow: hidden; text-overflow: ellipsis; }
      .bar.cl { margin-left: 0; border-top-left-radius: 0; border-bottom-left-radius: 0; padding-left: 5px; }
      .bar.cl::before { content: "‹"; font-size: 14px; opacity: .6; margin-top: -2px; }
      .bar.cr { margin-right: 0; border-top-right-radius: 0; border-bottom-right-radius: 0;
        -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 14px), rgba(0,0,0,.55)); mask-image: linear-gradient(90deg, #000 calc(100% - 14px), rgba(0,0,0,.55)); }
      .bar.ps { opacity: .42; }
      .bar.om { opacity: .35; }
      /* napon belüli események */
      .tl { z-index: 1; pointer-events: none; min-width: 0; display: flex; flex-direction: column; gap: 2px; padding: 1px 5px 7px 6px; }
      .te { display: flex; align-items: center; gap: 5px; height: 19px; min-width: 0; font-size: 12px; font-style: normal; font-weight: 500; white-space: nowrap; }
      .te::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--ec);  box-shadow: none; }
      .te time { flex: none; font-size: 11px; font-weight: 600; color: var(--txt-3, rgba(255,255,255,.5)); letter-spacing: -.2px; }
      .te span { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: rgba(255,255,255,.9); }
      .te.ps { opacity: .5; }
      .te.om { opacity: .35; }
      .te.nw span { color: #fff; font-weight: 600; }
      .te.nw time { color: var(--acc); }
      /* feladat a rácsban – a pötty helyén gyűrű; kész: telt, a cím áthúzva; elmaradt: piros gyűrű */
      .te.tq::before { width: 8px; height: 8px; box-sizing: border-box; background: none; box-shadow: inset 0 0 0 1.5px var(--ec); }
      .te.tq.ok::before { background: var(--ec); box-shadow: none; }
      .te.tq.ok span { text-decoration: line-through; color: var(--txt-3, rgba(255,255,255,.5)); }
      .te.tq.od::before { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--hol) 80%, transparent); }
      .more { align-self: flex-start; height: 18px; padding: 0 7px; border-radius: 9px; display: grid; place-items: center; font-size: 11px; font-weight: 600;
         background: var(--d-raised); color: var(--d-t2); }
      .wait { padding: 4px 6px; font-size: 12px;  color: var(--d-t3); }
      /* keskeny ablakban (telefon): a sávok vékony vonalak, az események pöttyök */
      @container (max-width: 560px) {
        .wk { --lh: 5px; --hh: 30px; min-height: 62px; }
        .c { padding: 4px 3px 0; justify-content: center; }
        .dn { font-size: 13px; min-width: 24px; height: 24px; }
        .dn small, .hn { display: none; }
        .bar { margin: 0 2px; padding: 0; border-radius: 3px; font-size: 0; background: var(--ec); }
        .bar.cl::before { display: none; }
        .bar.cl { margin-left: 0; } .bar.cr { margin-right: 0; -webkit-mask-image: none; mask-image: none; }
        .tl { flex-direction: row; flex-wrap: wrap; justify-content: center; gap: 3px; padding: 3px 2px 0; }
        .te { height: 7px; width: 7px; font-size: 0; gap: 0; }
        .te time, .te span { display: none; }
        .more { height: 14px; padding: 0 4px; font-size: 9px; }

        .mh { flex-wrap: wrap; }
      }
      /* ---- a kiválasztott nap ---- */
      .ag {  margin-top: 16px; padding: 16px 16px 12px; border: 0; background: var(--d-surface); box-shadow: none; border-radius: var(--d-r-block); }
      .agh { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; }
      .dl { flex: none; width: 52px; height: 56px; overflow: hidden; display: flex; flex-direction: column; align-items: center;
         background: var(--d-raised); box-shadow: none; border-radius: var(--d-r-inner); }
      .dl i { width: 100%; padding: 3px 0 2px; font-style: normal; font-size: 10px; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; text-align: center;
        background: color-mix(in srgb, var(--acc) 26%, transparent); color: var(--acc); }
      .dl b { flex: 1; display: grid; place-items: center; font-size: 24px; font-weight: 700; letter-spacing: -.5px; }
      .dl.td i { background: var(--acc); color: #241c0e; }
      .dl.hd i { background: color-mix(in srgb, var(--hol) 30%, transparent); color: var(--hol); }
      .agt { flex: 1; min-width: 0; }
      .agt h3 { margin: 0; font-weight: 600; letter-spacing: -.2px; }
      .agt p { margin: 3px 0 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 13px; color: var(--d-t2); }
      .agt p em { font-style: normal; color: var(--hol); font-weight: 600; }
      .agt p em.nt { color: #fff; font-weight: 500; }
      .cnt { flex: none; height: 26px; padding: 0 10px; border-radius: 13px; display: grid; place-items: center; font-size: 12px;
         background: rgb(var(--d-accent)); color: #241c0e; font-weight: 700; }
      .none { display: flex; align-items: center; gap: 10px; padding: 8px 4px 6px; --mdc-icon-size: 20px;  font-size: 13px; color: var(--d-t2); }
      .none ha-icon { color: color-mix(in srgb, var(--acc) 70%, transparent); }
      ${EVENT_ROW_CSS}
      ${EVENT_DETAIL_CSS}
      ${TASK_ROW_CSS}
      /* a nap feladatai és az új feladat űrlapja */
      .tsh { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 14px 2px 8px; }
      .tsh b { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); }
      .tadd, .nf .who button, .nf .cnl, .nf .add { position: relative; overflow: hidden; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px;
        padding: 0 14px; border-radius: var(--r-pill); background: var(--d-raised); font-size: 14px; font-weight: 500; --mdc-icon-size: 18px; transition: transform .12s, background .2s; }
      .tadd ha-icon, .nf .add ha-icon { color: rgb(var(--d-accent)); }
      .tadd:active, .nf button:active { transform: scale(.95); background: var(--d-pressed); }
      .tnone { padding: 2px 4px 6px; font-size: 13px; color: var(--d-t2); }
      .nf { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; padding: 16px; border-radius: var(--d-r-block); background: var(--d-surface); }
      .nf[hidden] { display: none; }
      .nf .nft { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); }
      .nf input { box-sizing: border-box; width: 100%; height: 48px; padding: 0 16px; border: 0; outline: 0; border-radius: 24px; background: var(--d-raised); color: inherit;
        font: inherit; font-size: 16px; color-scheme: dark; }
      .nf input::placeholder { color: var(--d-t3); }
      .nf input:focus { box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); }
      .nf .who, .nf .nfb { display: flex; flex-wrap: wrap; gap: 8px; }
      .nf .who button { padding-left: 4px; color: var(--d-t2); }
      .nf .who .av { width: 28px; height: 28px; box-shadow: 0 0 0 2px var(--ec); font-size: 11px; }
      .nf .who button.on { color: #fff; background: color-mix(in srgb, var(--ec) 16%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ec) 55%, transparent); }
      .nf .nfb { justify-content: flex-end; }
      .nf .add { background: rgba(var(--d-accent), .2); font-weight: 600; padding: 0 18px; }
      .nf .hint { min-height: 18px; font-size: 13px; color: var(--d-t2); }
      .nf .hint.bad { color: rgb(var(--d-warn)); }
      .dx { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 4px; height: 36px; padding: 0 14px 0 8px; margin-bottom: 14px;
        border-radius: var(--r-pill); font-weight: 500; --mdc-icon-size: 20px;
        transition: transform .12s, background .2s;  border: 0; background: var(--d-raised); box-shadow: none; font-size: 15px; }
      .dx:active { transform: scale(.95);  background: var(--d-pressed); }
      /* kinézet A rács vonalai helyett a napok külön halvány mezők kis réssel (a lencse a mezőn belül ül); a személy-szűrők árnyalt kapszulák belső gyűrűvel az elrejtett szürke emelt kapszula; a lapozó halvány mezőben, a „Ma” árnyalt arany + gyűrű; a nap-panel halvány blokk; a napi eseményszám arany jelvény; külső fények és fénycsíkok nélkül. */
      ${HOST_TOKENS_CSS}
      ${EVENT_SKIN_CSS}
      .ttl h2 span { font-size: 21px; color: var(--d-t3); }
      .wd span { font-size: var(--d-label-size); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .wd span.we { color: color-mix(in srgb, var(--acc) 75%, transparent); } .wd span.on { color: var(--acc); }
      .c:active { background: var(--d-pressed); }
      .c.td { background: rgba(var(--d-accent), .12); }
      .c.om { background: rgba(255,255,255,.025); }
      /* a kiválasztott nap lencséje semleges fehér (a választók közös lencséje: --d-sel-bg / --d-sel-sh); az arany
         csak a mai nap hangsúlya marad (.c.td) */
      .dl.td { background: rgba(var(--d-accent), .2); }
      .agt h3 { font-size: 16px; }
      @container (max-width: 560px) { .wk { column-gap: 2px; } .wk + .wk { margin-top: 2px; } .ttl h2 { font-size: 26px; } }
    </style><ha-card><div class="mh"><div class="ttl"><h2></h2><div class="lgs"></div></div>
      <div class="nav"><button class="pv" title="Előző hónap"><ha-icon icon="mdi:chevron-left"></ha-icon></button><button class="td">Ma</button>
      <button class="nx" title="Következő hónap"><ha-icon icon="mdi:chevron-right"></ha-icon></button></div></div>
      <div class="gw"><div class="wd">${GRID_WEEKDAY_ABBR.map((d, i) => `<span${i >= 5 ? ' class="we"' : ""}>${d}</span>`).join("")}</div><div class="g"></div></div><div class="ag"></div>
      <div class="nf" hidden><div class="nft"></div>
        <input class="tx" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="Mi a feladat?" aria-label="A feladat szövege">
        <div class="who"></div>
        <div class="nfb"><button class="cnl">Mégse</button><button class="add"><ha-icon icon="mdi:plus"></ha-icon>Felveszem</button></div>
        <div class="hint"></div></div></ha-card>`;
    const r = this.shadowRoot;
    bindTapFx(r.querySelector(".mh"), ".nav button, .lg");
    r.querySelector(".pv").addEventListener("click", () => this._go(-1));
    r.querySelector(".nx").addEventListener("click", () => this._go(1));
    r.querySelector(".td").addEventListener("click", () => {
      const t = startOfDay(new Date()), d = Math.sign(t.getFullYear() * 12 + t.getMonth() - (this._m.getFullYear() * 12 + this._m.getMonth()));
      if (!d) { this._pick(t); this._fxToday(0); return; }
      this._focus = null;
      this._sel = t; this._m = new Date(t.getFullYear(), t.getMonth(), 1); this._dir = d; this._load();
    });
    // személy ki/be: eltűnéskor előbb elhalványulnak a sávjai, megjelenéskor beúsznak
    r.querySelector(".lgs").addEventListener("click", (e) => {
      const b = e.target.closest(".lg");
      if (!b) return;
      this._focus = null; // lásd a nap-panel kattintását
      // az állapot azonnal vált (gyors dupla koppintásnál sem kétszer); a rajzolás mindig a friss állapotból dolgozik
      const en = b.dataset.e, k = b.dataset.k, on = this._off.has(en), els = [...r.querySelectorAll(`.g [data-k="${k}"], .ag [data-k="${k}"]`)];
      on ? this._off.delete(en) : this._off.add(en);
      b.classList.toggle("off", !on);
      const done = () => { this._render(); if (!this._off.has(en)) this._fxShow(k); };
      if (on || calm() || !els.length) { done(); return; }
      Promise.all(els.map((x) => animate(x, [{ opacity: 0, transform: "scale(.92)" }], { duration: 200, easing: "ease-in", fill: "forwards" }).finished)).then(done, done);
    });
    // a nap-panelen eseményre koppintás → részletek; „Vissza” → a nap eseményei
    bindTapFx(r.querySelector(".ag"), ".dx, .tadd, .tk");
    r.querySelector(".ag").addEventListener("click", (e) => {
      // feladat – a kör pipál / visszavon; „+ Feladat”: az űrlap
      const tk = e.target.closest(".tk"), task = tk && this._agendaTasks?.find((t) => t.uid === tk.dataset.t);
      if (task) { if (e.target.closest(".ck")) this._toggleTask(task); return; }
      if (e.target.closest(".tadd")) { this._openForm(); return; }
      if (e.target.closest(".dx")) { this._focus = null; this._detailId = null; this._renderAgenda(); this._fxAgenda(0); return; } // a bezárás után a
      const ev = !this._detailId && this._agendaEvents?.[+e.target.closest(".ev[data-i]")?.dataset.i];                    // függő focus (egy naptár hibája miatt) már nem nyit
      if (!ev) return;
      this._focus = null;
      this._detailId = ev.id;
      this._detailDay = this._sel;
      this._renderAgenda();
      if (!calm()) animateEventDetail(r.querySelector(".ag"), 1);
    });
    const nf = r.querySelector(".nf");
    bindTapFx(nf, "button");
    nf.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.l) { this._formList = b.dataset.l; this._renderForm(); this._hint(""); }
      else if (b.classList.contains("cnl")) this._closeForm();
      else if (b.classList.contains("add")) this._addTask();
    });
    nf.querySelector(".tx").addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter") { e.preventDefault(); this._addTask(); } });
    this._formList = null;
    const g = r.querySelector(".g");
    // napra koppintás: kiválasztás (más hónap napjánál oda is lapoz); vízszintes húzás: hónapváltás
    let px = null;
    g.addEventListener("pointerdown", (e) => {
      px = [e.clientX, e.clientY];
      const c = e.target.closest(".c");
      if (c && !calm()) { // fodrozódás a koppintás helyéről
        const q = c.getBoundingClientRect(), d = Math.hypot(q.width, q.height) * 2, w = document.createElement("span"), i = document.createElement("i");
        w.className = "rpl";
        i.style.cssText = `left:${e.clientX - q.left - d / 2}px;top:${e.clientY - q.top - d / 2}px;width:${d}px;height:${d}px`;
        w.appendChild(i); c.appendChild(w);
        animate(i, [{ transform: "scale(.05)", opacity: .45 }, { transform: "scale(1)", opacity: 0 }], { duration: 650, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => w.remove();
      }
    });
    g.addEventListener("pointerup", (e) => {
      if (!px) return;
      const dx = e.clientX - px[0], dy = e.clientY - px[1];
      px = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { this._swiped = performance.now(); this._go(dx < 0 ? 1 : -1); }
    });
    g.addEventListener("click", (e) => {
      if (this._swiped && performance.now() - this._swiped < 400) { this._swiped = 0; return; } // csak a húzást közvetlenül követő click (egér); érintésnél nem jön
      const c = e.target.closest(".c");
      if (!c) return;
      const [y, m, d] = c.dataset.d.split("-").map(Number), day = new Date(y, m - 1, d);
      this._focus = null;
      if (m - 1 !== this._m.getMonth() || y !== this._m.getFullYear()) { this._sel = day; this._dir = Math.sign(+day - +this._m); this._m = new Date(y, m - 1, 1); this._load(); }
      else this._pick(day);
    });
  }

  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (this.isConnected) this._taskFeed.start(h);
    if (first || this._stale(this._cache[key(this._m)])) this._load();
  }

  // a lencse méretfigyelője csak csatolt állapotban fut
  connectedCallback() { super.connectedCallback(); if (this._roEl?.isConnected) this._ro?.observe(this._roEl); this._armIdleClose(); if (this._hass) this._taskFeed?.start(this._hass); }
  disconnectedCallback() { super.disconnectedCallback(); this._ro?.disconnect(); clearTimeout(this._idleT); this._taskFeed?.stop(); }

  // érintés nélküli zárás (idle_close, lásd setConfig) – csak a kártyát tartó browser_mod ablakot zárja (a closeDialog-jával, mint az ablak saját
  // X-e), nem a legutóbb nyitottat; ablakon kívül (pl. dashboardba téve) nem jár, leválva sem
  _armIdleClose() {
    clearTimeout(this._idleT);
    if (!(this._idleS > 0) || !this.isConnected || !this._hostPopup()) return;
    this._idleT = setTimeout(() => { const p = this.isConnected && this._hostPopup(); if (p?.open) p.closeDialog(); }, this._idleS * 1000);
  }
  // a kártyát tartó ablak a shadow-gyökereken át felfelé, ha van: browser_mod (browser-mod-popup*) vagy a keret saját ablaka (house-frame-dialog,
  // mindkettőnek van open-je és closeDialog-ja)
  _hostPopup() {
    for (let n = /** @type {any} */ (this); n; n = n.parentNode || n.host) if (/^(browser-mod-popup|house-frame-dialog)/i.test(n.nodeName || "") && typeof n.closeDialog === "function") return n;
    return null;
  }

  getCardSize() { return 10; }

  _go(n) {
    this._focus = null;
    this._m = new Date(this._m.getFullYear(), this._m.getMonth() + n, 1);
    const t = startOfDay(new Date());
    this._sel = this._m.getMonth() === t.getMonth() && this._m.getFullYear() === t.getFullYear() ? t : this._m;
    this._dir = n;
    this._load();
  }

  // a rács: a hónap első napját tartalmazó hét hétfőjétől mindig 6 hét (lapozáskor nem ugrál az ablak magassága)
  _grid(m = this._m) {
    return { st: addDays(m, -((m.getDay() + 6) % 7)), weeks: 6 };
  }

  // a részben vagy egészen sikertelen lekérés (evs.failed) nem marad örökre a tárban: egy perc múlva újra próbálja (_stale)
  _fetch(m) {
    const h = this._hass, k = key(m), c = this._cache[k];
    if (!hasRestApi(h) || (c && !this._stale(c))) return c;
    const { st, weeks } = this._grid(m);
    return (this._cache[k] = loadCalendarEvents(h, this._c.calendars, st, addDays(st, weeks * 7)).then((evs) => Object.assign(evs, { at: Date.now() }),
      (e) => { console.warn("house-month-card", e); return Object.assign([], { failed: this._c.calendars.map((x) => x.entity), at: Date.now() }); }));
  }
  _stale(c) { return Array.isArray(c) && /** @type {any} */ (c).failed?.length > 0 && Date.now() - /** @type {any} */ (c).at > 60000; }

  async _load() {
    const m = this._m;
    this._render();
    const p = this._fetch(m);
    if (p?.then) { this._cache[key(m)] = await p; if (+m === +this._m) this._render(); }
    // a szomszéd hónapok előre (lapozáskor azonnal ott vannak)
    for (const n of [1, -1]) {
      const mm = new Date(m.getFullYear(), m.getMonth() + n, 1), q = this._fetch(mm);
      if (q?.then) q.then((v) => { this._cache[key(mm)] = v; });
    }
  }

  // egy nap kijelölése a látszó hónapban: csak az osztályok változnak (a fodrozódás megmarad), a nap-panel
  // újrarajzolódik
  _pick(day) {
    const r = this.shadowRoot, prev = this._sel;
    this._sel = day;
    this._focus = null;
    this._detailId = null; // napra koppintás (akár ugyanarra is): a részlet-nézet bezárul
    const k = `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`;
    r.querySelectorAll(".c.sel").forEach((c) => c.classList.remove("sel"));
    const c = r.querySelector(`.c[data-d="${k}"]`);
    c?.classList.add("sel");
    this._renderHead();
    this._renderAgenda();
    this._lensTo(true);
    if (calm() || +prev === +day) return;
    animate(c?.querySelector(".dn"), [{ transform: "scale(.7)" }, { transform: "scale(1.18)" }, { transform: "none" }], { duration: 420, easing: SPR });
    this._fxAgenda(Math.sign(+day - +prev));
  }

  _render() {
    const r = this.shadowRoot, h = this._hass;
    if (!r || !h) return;
    const raw = this._cache[key(this._m)], loaded = Array.isArray(raw);
    this._renderHead();
    this._renderGrid();
    this._renderAgenda();
    if (this._reveal) { this._reveal = false; this._revealAgenda(); }
    // animációk: első megnyitás – csak a mai nap pattan fel (design); hónapváltás (irány szerint). Megnyitáskor és
    // az adat megérkezésekor a rács, a sávok és a napi lista nem úszik be – az adat azonnal látszik
    if (calm()) { this._dir = 0; return; }
    const dir = this._dir, first = !this._shown && loaded;
    if (first) { this._shown = true; this._fxToday(120); }
    else if (dir) { this._fxGrid(dir * 36); this._fxAgenda(dir); if (loaded) this._fxToday(260); }
    this._dir = 0;
  }

  _renderHead() {
    const r = this.shadowRoot, h = this._hass, m = this._m, today = startOfDay(new Date()), raw = this._cache[key(m)];
    const isNow = m.getFullYear() === today.getFullYear() && m.getMonth() === today.getMonth();
    r.querySelector("h2").innerHTML = `${MONTH_NAMES[m.getMonth()].replace(/^./, (x) => x.toUpperCase())}<span>${m.getFullYear()}</span>`;
    r.querySelector(".nav .td").classList.toggle("here", isNow && +this._sel === +today);
    r.querySelectorAll(".wd span").forEach((s, i) => s.classList.toggle("on", isNow && (today.getDay() + 6) % 7 === i));
    // személyek: fotó, név, a hónap eseményeinek száma; koppintásra ki/be
    const m1 = new Date(m.getFullYear(), m.getMonth() + 1, 1), lg = r.querySelector(".lgs");
    const html = this._c.calendars.map((cal, k) => {
      const pic = cal.person && h.states[cal.person]?.attributes.entity_picture, ec = escapeHtml(cal.color || "#e6c27a");
      const n = Array.isArray(raw) ? raw.filter((e) => e.cal === cal && e.s < m1 && e.e > m).length : "";
      return `<button class="lg${this._off.has(cal.entity) ? " off" : ""}" data-e="${escapeHtml(cal.entity)}" data-k="${k}" style="--ec:${ec}" title="Megjelenítés ki/be">` +
        `<span class="av">${escapeHtml((cal.name || "?")[0])}${pic ? `<img src="${escapeHtml(pic)}" alt="" onerror="this.remove()">` : ""}</span>${escapeHtml(cal.name || cal.entity)}${n !== "" ? `<em>${n}</em>` : ""}</button>`;
    }).join("");
    if (lg._h === html) return;
    const bump = lg._h && lg._mk !== key(m);
    lg.innerHTML = lg._h = html;
    lg._mk = key(m);
    // másik hónap: a havi számok felpörögnek
    if (bump && !calm()) lg.querySelectorAll("em").forEach((x, i) => animate(x, [{ opacity: 0, transform: "translateY(-7px)", offset: 0 }], { duration: 360, delay: i * 50, easing: SPR, fill: "backwards" }));
  }

  _renderGrid() {
    const r = this.shadowRoot, m = this._m, now = new Date(), today = startOfDay(now), raw = this._cache[key(m)];
    const evs = Array.isArray(raw) ? raw.filter((e) => !this._off.has(e.cal.entity)) : null, ki = (e) => this._c.calendars.indexOf(e.cal);
    const { st, weeks } = this._grid(), R = this._rows, tasks = this._visibleTasks();
    let g = "";
    for (let w = 0; w < weeks; w++) {
      const ws = addDays(st, w * 7), we = addDays(ws, 7), col = (d) => Math.round((startOfDay(d) - ws) / 864e5);
      // sávok: egész napos vagy több napra átnyúló esemény; sávkiosztás (az első szabad sor, ahol a sáv elfér)
      const segs = (evs || []).filter((e) => e.s < we && e.e > ws && (e.ad || startOfDay(e.s) < startOfDay(new Date(e.e - 1))))
        .map((e) => /** @type {any} */ ({ e, a: Math.max(0, col(e.s)), b: Math.min(6, col(new Date(e.e - 1))) }))
        .sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a) || x.e.s - y.e.s);
      const lanes = [];
      for (const s of segs) { let l = lanes.findIndex((end) => end < s.a); if (l < 0) l = lanes.push(-1) - 1; lanes[l] = s.b; s.l = l; }
      const nl = Math.min(lanes.length, R - 1), hid = Array(7).fill(0);
      let bars = "";
      for (const s of segs) {
        if (s.l >= nl) { for (let i = s.a; i <= s.b; i++) hid[i]++; continue; }
        const cl = s.e.s < ws, cr = new Date(s.e.e - 1) >= we;
        const past = startOfDay(new Date(s.e.e - 1)) < today, om = addDays(ws, s.b).getMonth() !== m.getMonth() && addDays(ws, s.a).getMonth() !== m.getMonth();
        bars += `<div class="bar${cl ? " cl" : ""}${cr ? " cr" : ""}${past ? " ps" : ""}${om ? " om" : ""}" data-k="${ki(s.e)}" data-w="${w}" data-a="${s.a}" ` +
          `style="--ec:${escapeHtml(s.e.cal.color || "#e6c27a")};grid-row:${s.l + 2};grid-column:${s.a + 1}/${s.b + 2}"><span>${escapeHtml(s.e.sum || "(nincs cím)")}</span></div>`;
      }
      let cells = "", tls = "";
      for (let i = 0; i < 7; i++) {
        const d0 = addDays(ws, i), d1 = addDays(d0, 1), om = d0.getMonth() !== m.getMonth(), hol = holidayOf(d0);
        const cls = ["c", om && "om", +d0 === +today && "td", d0 < today && "ps", +d0 === +this._sel && "sel", i >= 5 && "we", hol?.h && "hd"].filter(Boolean).join(" ");
        const lbl = d0.getDate() === 1 && !(+d0 === +today) ? `<small>${GRID_MONTH_ABBR[d0.getMonth()]}</small>${d0.getDate()}` : d0.getDate();
        cells += `<button class="${cls}" data-d="${d0.getFullYear()}-${d0.getMonth() + 1}-${d0.getDate()}" style="grid-column:${i + 1}">` +
          `<span class="dn">${lbl}</span>${hol ? `<span class="hn${hol.h ? "" : " nt"}">${escapeHtml(hol.n)}</span>` : ""}</button>`;
        if (!evs) { if (i === 0 && w === 0) tls += `<div class="tl" style="grid-row:${nl + 2};grid-column:1/8"><span class="wait">Betöltés…</span></div>`; continue; }
        const tm = evs.filter((e) => !e.ad && e.s >= d0 && e.s < d1 && startOfDay(e.s) >= startOfDay(new Date(e.e - 1))).sort((a, b) => a.s - b.s || a.sum.localeCompare(b.sum));
        // a nap feladatai az események után (a határidő nélküliek a mai napnál)
        const tks = tasksOfDay(tasks, d0, today, true, this._flipped);
        const items = tm.map((e) => {
          const st2 = e.e <= now ? " ps" : e.s <= now ? " nw" : "";
          return `<i class="te${st2}${om ? " om" : ""}" data-k="${ki(e)}" style="--ec:${escapeHtml(e.cal.color || "#e6c27a")}"><time>${hm(e.s)}</time><span>${escapeHtml(e.sum || "(nincs cím)")}</span></i>`;
        }).concat(tks.map((x) => `<i class="te tq${x.done ? " ok" : isOverdue(x, today) ? " od" : ""}${om ? " om" : ""}" data-k="${this._c.calendars.indexOf(x.cal)}" ` +
          `style="--ec:${escapeHtml(x.cal.color || "#e6c27a")}"><span>${escapeHtml(x.text)}</span></i>`));
        const slots = R - nl, tot = items.length + hid[i], show = tot > slots ? slots - 1 : items.length;
        let t = items.slice(0, show).join("");
        if (tot > show) t += `<span class="more">+${tot - show}</span>`;
        if (t) tls += `<div class="tl" data-w="${w}" data-a="${i}" style="grid-row:${nl + 2};grid-column:${i + 1}">${t}</div>`;
      }
      g += `<div class="wk" style="grid-template-rows:var(--hh) ${nl ? `repeat(${nl},var(--lh)) ` : ""}1fr">${cells}${bars}${tls}</div>`;
    }
    r.querySelector(".g").innerHTML = g + `<div class="lens"><i class="sh"></i></div>`;
    this._lensTo(false);
  }

  // a lencse a kiválasztott napra; anim: rugózva átúszik az előző helyéről (útközben megnyúlik), és fénycsík fut végig rajta
  _lensTo(anim) {
    const g = this.shadowRoot.querySelector(".g"), ln = g?.querySelector(".lens"), s = this._sel;
    const c = g?.querySelector(`.c[data-d="${s.getFullYear()}-${s.getMonth() + 1}-${s.getDate()}"]`);
    if (!ln) return;
    // új váz (setConfig) után az új rácsot figyeli (így a lencse követi az átméretezést)
    if (this._roEl !== g) { this._ro?.disconnect(); this._ro ||= new ResizeObserver(() => this._lensTo(false)); this._ro.observe(g); this._roEl = g; }
    if (!c || !c.offsetWidth) { ln.style.opacity = /** @type {any} */ (0); return; }
    const wk = c.parentElement, q = [wk.offsetLeft + c.offsetLeft + 3, wk.offsetTop + c.offsetTop + 3, c.offsetWidth - 6, c.offsetHeight - 6];
    const old = ln._q;
    ln._q = q;
    Object.assign(ln.style, { opacity: 1, transform: `translate(${q[0]}px, ${q[1]}px)`, width: `${q[2]}px`, height: `${q[3]}px` });
    if (!anim || !old || calm() || old.join() === q.join()) return;
    const mid = [Math.min(old[0], q[0]), Math.min(old[1], q[1])], far = Math.hypot(q[0] - old[0], q[1] - old[1]) > 1.5 * q[2];
    const kf = [{ transform: `translate(${old[0]}px, ${old[1]}px)`, width: `${old[2]}px`, height: `${old[3]}px` }];
    // szomszéd napnál a lencse megnyúlik a két nap fölött, távolabbra egyben úszik
    if (!far) kf.push({ offset: .45, transform: `translate(${mid[0]}px, ${mid[1]}px)`, width: `${Math.abs(q[0] - old[0]) + q[2]}px`, height: `${Math.abs(q[1] - old[1]) + q[3]}px` });
    kf.push({ transform: `translate(${q[0]}px, ${q[1]}px)`, width: `${q[2]}px`, height: `${q[3]}px` });
    animate(ln, kf, { duration: far ? 520 : 600, easing: far ? SPR : "cubic-bezier(.45,0,.35,1)" });
    animate(ln.firstChild, [{ transform: "translateX(-120%) skewX(-20deg)", opacity: 0 }, { opacity: 1, offset: .4 }, { transform: "translateX(260%) skewX(-20deg)", opacity: 0 }],
      { duration: 760, delay: 180, easing: "ease-in-out" });
  }

  // a kiválasztott nap: dátum-lap, ünnep / névnap, az események
  _renderAgenda() {
    const r = this.shadowRoot, h = this._hass, now = new Date(), today = startOfDay(now), raw = this._cache[key(this._m)];
    const evs = Array.isArray(raw) ? raw.filter((e) => !this._off.has(e.cal.entity)) : null;
    // nyitott részlet-nézet (másik nap / elrejtett személy / eltűnt esemény: bezárul)
    // focus: a betöltött hónapban az esemény megkeresése (id, majd ugyanaz a kezdés a napon), és megnyitása – egyszer
    const f = this._focus;
    if (f && evs && +f.date === +this._sel) {
      const dayEvs = eventsOfDay(evs, f.date, addDays(f.date, 1), now, true), fe = dayEvs.find((e) => e.id === f.id) || dayEvs.find((e) => f.start && e.s.toISOString() === f.start);
      // ha nincs meg, és egy naptár nem töltődött le, a focus megmarad: a percenkénti újratöltés (_stale) után nyílik meg; addig a nap eseményei látszanak
      if (fe || !raw?.failed?.length) this._focus = null;
      if (fe) { this._detailId = fe.id; this._detailDay = f.date; }
      if (!f.shown) { f.shown = true; this._reveal = true; } // a nap-panel egyszer kerül a látható részre
    }
    const dev = this._detailId && evs && +this._detailDay === +this._sel ? evs.find((e) => e.id === this._detailId) : null;
    if (!dev) this._detailId = null;
    else {
      r.querySelector(".ag").innerHTML = `<button class="dx"><ha-icon icon="mdi:chevron-left"></ha-icon>Vissza</button>${eventDetailHtml(dev, now, h)}`;
      this._agendaTasks = [];
      this._closeForm(false);
      return;
    }
    const s0 = this._sel, s1 = addDays(s0, 1), day = evs ? eventsOfDay(evs, s0, s1, now, true) : null, hol = holidayOf(s0), nn = nameDayOf(s0);
    this._agendaEvents = day || [];
    const rel = +s0 === +today ? "Ma" : +s0 === +addDays(today, 1) ? "Holnap" : +s0 === +addDays(today, -1) ? "Tegnap" : "";
    const dname = WEEKDAY_HEADINGS[s0.getDay()], title = rel ? `${rel}, ${dname.toLowerCase()}` : dname;
    const sub = [`${s0.getFullYear() !== today.getFullYear() ? `${s0.getFullYear()}. ` : ""}${MONTH_NAMES[s0.getMonth()]} ${s0.getDate()}.`,
      hol ? `<em${hol.h ? "" : ' class="nt"'}>${escapeHtml(hol.n)}</em>` : "", nn ? `${escapeHtml(nn)} névnapja` : ""].filter(Boolean).join(" · ");
    r.querySelector(".ag").innerHTML = `<div class="agh"><div class="dl${+s0 === +today ? " td" : hol?.h ? " hd" : ""}"><i>${GRID_MONTH_ABBR[s0.getMonth()]}</i><b>${s0.getDate()}</b></div>` +
      `<div class="agt"><h3>${title}</h3><p>${sub}</p></div>${day?.length ? `<span class="cnt">${day.length} esemény</span>` : ""}</div>` +
      (day === null ? `<div class="none">Betöltés…</div>`
        : day.length ? day.map((e, i) => eventRowHtml(e, s0, s1, now, h, this._c.show_description).replace('<div class="ev', `<div data-k="${this._c.calendars.indexOf(e.cal)}" data-i="${i}" class="ev`)).join("")
        : `<div class="none"><ha-icon icon="mdi:calendar-blank-outline"></ha-icon>${hol?.h ? "Ünnepnap – nincs esemény" : s0.getDay() % 6 === 0 ? "Szabad hétvégi nap" : "Nincs esemény ezen a napon"}</div>`) +
      (raw?.failed?.length
        ? `<div class="none">${raw.failed.length > 1
        ? `${raw.failed.length} naptár`
        : "Egy naptár"} most nem érhető el${offlineNote(h)}</div>` : "") +
      this._tasksHtml(s0, today);
    // az űrlap a kiválasztott napé: múlt napra váltva bezárul, különben a fejléce az új nap
    if (s0 < today) this._closeForm(false); else this._renderForm();
  }

  // ---- napi feladatok ----
  _taskCals() { return this._c.calendars.filter((c) => c.tasks); }
  // a látható személyek feladatai, mindegyikhez a naptár-beállítása (szín, név, fotó)
  /** @returns {import("../common/domain/tasks.js").CalendarTask[]} */
  _visibleTasks() {
    return this._taskFeed.tasks(this._c.calendars.filter((cal) => !this._off.has(cal.entity)));
  }
  // a nap-panel „Feladatok” része: pipálható sorok, mai / későbbi napnál „+ Feladat”; feladatlista nélkül semmi
  _tasksHtml(s0, today) {
    if (!this._taskCals().length) { this._agendaTasks = []; return ""; }
    const list = tasksOfDay(this._visibleTasks(), s0, today, true, this._flipped);
    this._agendaTasks = list;
    const add = s0 >= today ? `<button class="tadd"><ha-icon icon="mdi:plus"></ha-icon>Feladat</button>` : "";
    const rows = list.map((t) => taskRowHtml(t, t.cal, this._hass, isOverdue(t, today), this._c.show_description).replace('<div class="tk', `<div data-k="${this._c.calendars.indexOf(t.cal)}" class="tk`)).join("");
    if (!rows && !add) return "";
    return `<div class="tsh"><b>Feladatok${list.length ? ` · ${list.filter((t) => t.done).length}/${list.length}` : ""}</b>${add}</div>` + (rows || `<div class="tnone">Nincs feladat erre a napra</div>`);
  }
  // pipa / visszavonás: azonnal látszik (a kör felpattan), a HA-nak elküldve; hibánál visszaáll, a kör megrázkódik
  _toggleTask(t) {
    const sent = this._taskFeed.flipDone(t, !t.done); // a tárolt feladat azonnal átvált, hibánál visszaáll
    if (!sent) return;
    navigator.vibrate?.(20);
    this._flipped.add(t.uid);
    this._renderGrid(); this._renderAgenda();
    const ring = () => [...this.shadowRoot.querySelectorAll(".ag .tk")].find((x) => /** @type {HTMLElement} */ (x).dataset.t === t.uid)?.querySelector(".ck span");
    confirmFx(ring());
    sent.then((ok) => {
      if (ok) return;
      this._renderGrid(); this._renderAgenda(); shake(ring());
    });
  }
  _openForm() {
    const nf = this.shadowRoot.querySelector(".nf"), cals = this._taskCals();
    if (cals.length === 1) this._formList = cals[0].tasks;
    nf.hidden = false;
    this._renderForm();
    this._hint("");
    nf.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
    /** @type {HTMLInputElement} */ (nf.querySelector(".tx")).focus({ preventScroll: true });
  }
  _closeForm(clear = true) {
    const nf = this.shadowRoot?.querySelector(".nf");
    if (!nf || nf.hidden) return;
    nf.hidden = true;
    if (clear) { /** @type {HTMLInputElement} */ (nf.querySelector(".tx")).value = ""; this._formList = null; }
  }
  // az űrlap fejléce (a kiválasztott nap) és a személy-választó; csak a változott rész íródik újra
  _renderForm() {
    const nf = this.shadowRoot.querySelector(".nf");
    if (nf.hidden) return;
    const s0 = this._sel, today = startOfDay(new Date()), d = +s0 - +today;
    const head = `Új feladat · ${d === 0 ? "ma" : d === 86400000 ? "holnap" : `${MONTH_NAMES[s0.getMonth()]} ${s0.getDate()}.`}`;
    const nft = nf.querySelector(".nft");
    if (nft.textContent !== head) nft.textContent = head;
    const who = this._taskCals().map((c) => `<button data-l="${escapeHtml(c.tasks)}" class="${this._formList === c.tasks ? "on" : ""}" style="--ec:${escapeHtml(c.color || "#e6c27a")}">` +
      `${avatarHtml(c, this._hass)}${escapeHtml(c.name || c.tasks)}</button>`).join("");
    const w = nf.querySelector(".who");
    if (w._h !== who) { w.innerHTML = w._h = who; }
  }
  _hint(text, bad = false) {
    const el = this.shadowRoot.querySelector(".nf .hint");
    el.textContent = text; el.classList.toggle("bad", bad);
  }
  _addTask() {
    const nf = this.shadowRoot.querySelector(".nf"), tx = /** @type {HTMLInputElement} */ (nf.querySelector(".tx")), btn = nf.querySelector(".add");
    const text = tx.value.trim(), list = this._formList, day = this._sel;
    const miss = !text ? "Írd be, mi a feladat" : !list ? "Válaszd ki, kié a feladat" : "";
    if (miss) { this._hint(miss, true); shake(btn); return; }
    if (this._saving) return; // dupla koppintás: ne kerüljön fel kétszer
    this._saving = true;
    this._taskFeed.add(list, text, day).then((ok) => {
      this._saving = false;
      if (!ok) { this._hint("A felvétel nem sikerült – próbáld újra", true); shake(btn); return; }
      tx.value = "";
      confirmFx(btn);
      this._hint(`Felvéve: ${text}`);
    });
  }

  // ---- animációk (egyszeriek, a Web Animations API-val; „csökkentett mozgás” beállításnál nincsenek) ----
  // hónapváltás: a rács a váltás irányából (dx) beúszik; a sávok balról jobbra kinyílnak, az események utánuk
  _fxGrid(dx) {
    const r = this.shadowRoot, g = r.querySelector(".g");
    animate(g, [{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: "none" }], { duration: 340, easing: EZ });
    animate(r.querySelector("h2"), [{ opacity: 0, transform: `translate(${dx / 2}px, 0px)` }, { opacity: 1, transform: "none" }], { duration: 380, easing: EZ });
    const base = 90, wd = 30;
    g.querySelectorAll(".bar").forEach((b) => animate(b, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
      { duration: 480, delay: base + (+b.dataset.w || 0) * wd + (+b.dataset.a || 0) * 28, easing: EZ, fill: "backwards" }));
    g.querySelectorAll(".tl").forEach((t) => animate(t, [{ opacity: 0, transform: "translateY(5px)", offset: 0 }],
      { duration: 360, delay: base + 120 + (+t.dataset.w || 0) * wd + (+t.dataset.a || 0) * 22, easing: EZ, fill: "backwards" }));
    g.querySelectorAll(".hn").forEach((x) => animate(x, [{ opacity: 0, transform: "translateX(-4px)", offset: 0 }], { duration: 400, delay: base + 200, easing: EZ, fill: "backwards" }));
  }

  // a mai nap korongja felpattan, körülötte egyszer kifut egy pezsgő gyűrű
  _fxToday(delay) {
    const dn = this.shadowRoot.querySelector(".c.td .dn");
    if (!dn || calm()) return;
    animate(dn, [{ transform: "scale(.4)" }, { transform: "scale(1.22)", offset: .55 }, { transform: "none" }], { duration: 560, delay, easing: SPR, fill: "backwards" });
    animate(dn, [{ boxShadow: "0 0 0 0 color-mix(in srgb, var(--acc) 70%, transparent)" }, { boxShadow: "0 0 0 18px color-mix(in srgb, var(--acc) 0%, transparent)", offset: .7 }],
      { duration: 1000, delay: delay + 200, easing: "ease-out" });
  }

  // a focus-szal nyitott ablakban a nap-panel a hónaprács alatt van – ha kilóg az ablakból, a legkisebb mozdulattal a látható részre görget
  // (calm() / csökkentett mozgás: ugrás nélkül, azonnal); a rács és az animációk rajzolása után fut
  _revealAgenda() {
    const a = this.shadowRoot.querySelector(".ag");
    requestAnimationFrame(() => a?.isConnected && a.scrollIntoView({ block: "nearest", inline: "nearest", behavior: calm() ? "auto" : "smooth" }));
  }

  // a nap-panel: a dátum-lap átfordul, a címek és az események lépcsőzetesen beúsznak (dir: a lapozás / a választás iránya)
  _fxAgenda(dir) {
    const a = this.shadowRoot.querySelector(".ag");
    if (!a || calm()) return;
    if (this._detailId) { animateEventDetail(a, dir || 1); return; } // nyitott részleteknél nincs dátum-lap / sor (a focus-szal nyitott ablak első rajzolása)
    animate(a.querySelector(".dl"), [{ transform: `perspective(300px) rotateX(${dir < 0 ? -90 : 90}deg)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 460, easing: SPR });
    a.querySelectorAll(".agt > *, .cnt").forEach((x, i) => animate(x, [{ opacity: 0, transform: `translateX(${(dir || 1) * 10}px)`, offset: 0 }], { duration: 340, delay: 40 + i * 50, easing: EZ, fill: "backwards" }));
    a.querySelectorAll(".ev, .none").forEach((x, i) => animate(x, [{ opacity: 0, transform: "translateY(8px) scale(.98)", offset: 0 }], { duration: 380, delay: 120 + i * 60, easing: EZ, fill: "backwards" }));
  }

  // egy személy újra látszik: a sávjai és eseményei felbukkannak
  _fxShow(k) {
    if (calm()) return;
    this.shadowRoot.querySelectorAll(`[data-k="${k}"]:not(.lg)`).forEach((x, i) =>
      animate(x, [{ opacity: 0, transform: "scale(.85)", offset: 0 }], { duration: 360, delay: Math.min(i * 18, 300), easing: SPR, fill: "backwards" }));
  }
}
defineElement("house-month-card", HouseMonthCard, { name: "Havi naptár (Nappali)", description: "Hónap-rács személyszínekkel, többnapos sávokkal, ünnepnapokkal, animációkkal, a kiválasztott nap eseményei alatta" });
