// =====================================================================================================================
// house-weather-card – időjárás az infó-oszlopba: fent ikon + nagy hőfok + ma ↑ / ↓, a jobb felső
// sarokban riasztás (a háromszögből nyíló lebegő ablakkal) vagy a következő csapadék; alatta folyamatosan futó adatszalag, az órák helyén
// hőmérséklet-görbe, alul legfeljebb 4 nap egész sorokban. Telefonon (strip attribútum) egy tömör sor. Adat: weather/subscribe_forecast.
// Beállítás: { type: custom:house-weather-card, entity, days?: 7, max_days?: 5 (legfeljebb 4 sor látszik), hours?: 24 (ennyi órát mutat előre a „Most”
//   után), step?: 1, curve_hours?: 7 (ennyi oszlop látszik egyszerre; a többi húzással), hourly_reset?: 60 (mp érintés nélkül, utána a görbe visszaúszik
//   a „Most”-hoz; 0 = soha), alerts?: true, outdoor_temp?, outdoor_hum?, alert_level_entity?, warning_entity?, storm_entity?, wind_dir_entity?,
//   rain_prob_entity?, hourly_action? (a görbe), daily_action? (a napok), tap_action? (a kártya többi része) }
// A görbe vízszintesen lapozható sáv (_render: órák; _hsBind) – nyugalomban 7 oszlop, húzással / görgővel a „Most” után 24 óra
//   (a holnapi azonos óráig)
// =====================================================================================================================
import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { CONDITION_LABELS, weatherIconSvg, tempColor, WET_CONDITIONS, isWetHour, outdoorTemp } from "../common/weather-icons.js";
import { GLASS_CARD_CSS, bindTap, bindScrollFade, tappedClass, runTapAction, HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles, iconOnCss } from "../common/design.js";
import { closeButtonCss } from "../common/popup-chrome.js";
import { defineElement, sunInfo, subscribeMessage, popupContent, withPopupContent } from "../common/ha-compat.js";
import { bindTapFx, FX_CSS, attention, growFrom, calm, play } from "../common/animations.js";
import { offlineNote } from "../common/domain/internet.js";

export const WEEKDAY_ABBR = ["V", "H", "K", "Sze", "Cs", "P", "Szo"];
// az adatszalag futásának sebessége (px/mp) és egy kör legrövidebb ideje (mp) – lásd _tick
const TICK_PX_S = 38, TICK_MIN_S = 12;
// a napok listája: egy sor magassága és a látható sorok felső határa
const DAY_ROW_PX = 34, DAY_ROWS_MAX = 4;
// tizedesvessző (hu-HU), mint a kártyák többi számánál („0,4 mm”, nem a nyers „0.4”)
export const huNum = (v, d = 1) => Number(v).toLocaleString("hu-HU", { maximumFractionDigits: d });
export { outdoorTemp }; // a kinti hőfok (common/weather-icons.js – a keret ablakának állapotsora is ezt használja)
// a kinti páratartalom – az outdoor_hum szenzor (sensor.kint_humidity), ha elérhető; különben az időjárás-entitás humidity-je. outdoor_hum
// nélkül nincs pára (a többi kártya – pl. szobapanel – kinézete nem változik): null
export const outdoorHum = (h, c, s) => {
  if (!c.outdoor_hum) return null;
  const o = h.states[c.outdoor_hum];
  const v = o && o.state !== "" && !["unavailable", "unknown"].includes(o.state) && isFinite(+o.state) ? +o.state : s?.attributes.humidity;
  return typeof v === "number" && isFinite(v) ? v : null;
};
// a napi és az órás előrejelzés feliratkozása (house-weather-card és house-forecast-card közös része; a kártyán: _subs, _forecast, _render).
//   Hibánál (pl. a HA újraindulásakor az időjárás-entitás még nincs kész) a _subs törlődik, és a kártya 15 mp múlva újra próbálkozik (utána 30, majd 60 mp-enként) – különben az oldal újratöltéséig „Előrejelzés betöltése…” maradna. A HA-újrakapcsolódás után a websocket-könyvtár maga iratkozik fel újra, de ha az nem sikerül, a hibát csendben elnyeli (a kártya erről nem tud): ezért a kapcsolat „ready” eseménye után 60 mp-cel, ha addig nem jött előrejelzés (sikeres feliratkozáskor a HA azonnal küldi), a kártya maga iratkozik fel újra.
export const subscribeForecast = (card, tag) => {
  const conn = card._hass?.connection;
  if (!conn || card._subs || !card.isConnected || card._fcRetryAt > Date.now()) return;
  const subs = (card._subs = ["daily", "hourly"].map((t) => subscribeMessage(card._hass, (ev) => {
    if (card._subs !== subs) return; // egy korábbi (lecserélt) feliratkozás késői üzenete
    card._forecast[t] = ev.forecast || [];
    card._fcAt = Date.now(); card._fcErr = false; card._fcFails = 0;
    card._render();
  }, { type: "weather/subscribe_forecast", forecast_type: t, entity_id: card._c.entity }).catch((e) => {
    console.warn(tag, t, e);
    if (card._subs === subs) { // a párja is leiratkozik; újrapróbálás egyre ritkábban
      unsubscribeForecast(card);
      card._fcErr = true;
      card._fcFails = (card._fcFails || 0) + 1;
      const ms = Math.min(60000, 15000 * 2 ** (card._fcFails - 1));
      card._fcRetryAt = Date.now() + ms;
      card._fcTimer = setTimeout(() => { card._fcRetryAt = 0; subscribeForecast(card, tag); }, ms); // (a hass-frissítések addig nem próbálkoznak: _fcRetryAt)
      card._render();
    }
    return null;
  })));
  if (card._fcConn !== conn && typeof conn.addEventListener === "function") {
    card._fcConn?.removeEventListener?.("ready", card._fcReady);
    card._fcConn = conn;
    card._fcReady = () => {
      const t0 = Date.now();
      clearTimeout(card._fcWatch);
      card._fcWatch = setTimeout(() => { if (card._subs && !(card._fcAt > t0)) { unsubscribeForecast(card); subscribeForecast(card, tag); } }, 60000);
    };
    conn.addEventListener("ready", card._fcReady);
  }
};
// all: a kártya lecsatolásakor / új beállításakor – a „ready”-figyelő és az újrapróbálás állapota is törlődik
export const unsubscribeForecast = (card, all = false) => {
  for (const p of card._subs || []) p.then((u) => u?.()).catch(() => {});
  card._subs = null;
  clearTimeout(card._fcTimer);
  if (!all) return;
  clearTimeout(card._fcWatch);
  card._fcConn?.removeEventListener?.("ready", card._fcReady);
  card._fcConn = card._fcReady = null;
  card._fcRetryAt = card._fcFails = 0;
  card._fcErr = false;
};
// a Beaufort-fokozatok magyarul (Időkép szélerősség-szenzor állapota)
const BEAUFORT_HU = { calm: "szélcsend", light_air: "gyenge szellő", light_breeze: "enyhe szél", gentle_breeze: "gyenge szél", moderate_breeze: "mérsékelt szél",
  fresh_breeze: "élénk szél", strong_breeze: "erős szél", high_wind: "igen erős szél", near_gale: "igen erős szél", gale: "viharos szél", fresh_gale: "viharos szél",
  strong_gale: "erős vihar", storm: "teljes vihar", whole_gale: "teljes vihar", violent_storm: "orkánszerű vihar", hurricane: "orkán" };
export class HouseWeatherCard extends HouseCard {
  setConfig(c) {
    if (!c.entity) throw new Error("entity kell");
    this._c = { days: 7, max_days: 5, hours: 24, step: 1, hourly_reset: 60, alerts: true, ...c };
    // az Időkép Weather & Forecast integráció riasztásai és kiegészítő szenzorai (weather.<p> → binary_sensor.<p>_…, sensor.<p>_…); a konfigban
    // felülírhatók: alert_level_entity, warning_entity, storm_entity, wind_dir_entity, rain_prob_entity. A riasztás és a figyelmeztetés az integráció
    // saját két szenzorából jön (alert_level_entity, warning_entity; alapból a sensor.*_riasztasi_szint_24_oran_belul és a
    // sensor.*_figyelmeztetes_24_oran_belul) – lásd _alerts
    const pfx = String(c.entity).split(".")[1] || "";
    this._x = { level: c.alert_level_entity, warn: c.warning_entity,
      storm: c.storm_entity || `binary_sensor.${pfx}_storm_next_hour`,
      wdir: c.wind_dir_entity || `sensor.${pfx}_wind_direction`, rprob: c.rain_prob_entity || `sensor.${pfx}_precipitation_probability` };
    this._forecast = { daily: null, hourly: null };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      ${GLASS_CARD_CSS}
      .now { display: flex; align-items: center; gap: 12px; }
      .wi { display: block; flex: none; width: 28px; height: 28px; }
      .wi svg { display: block; width: 100%; height: 100%; overflow: visible; }
      .wi.lg { width: 58px; height: 58px; margin: -4px 0 -4px -4px; }
      .t { font-weight: 300; line-height: 1;  font-size: 44px; letter-spacing: -.02em; }
      /* a ma ↑ / ↓ egymás alatt (keskenyebb, így a hőfok melletti blokk elfér); a hőérzet / szél / csapadék a hőfok mellett, legfeljebb három kis
         sorban – nem külön sorban a fejléc alatt, mert az lejjebb tolná az előrejelzést */
      /* a blokk a Radar gomb alatt kezdődik (margin-top: a gomb alja a sor tetejétől), legfeljebb 3 adattal (_render); ami nem fér el,
         ellipszissel rövidül. (A sor aljához igazítva 3 sornál a teteje a gomb alá futna, a 4. adat eltűnne, a hosszú szélsor
         ellipszis nélkül vágódna.) Három sornál a fejléc 16 px-szel magasabb, a napok listája
         ennyivel rövidebb (_fitAlerts), a kártya nem nő. */
      /* szűk helyen csak a szó (.v: „Hőérzet”, a szélirány) rövidül; az érték (.k) nem (a kis zsugorodási arány is levágná az utolsó betűt),
         csak ha egymagában sem fér el az ikon mellett (14 + 3 px) */
      .sum { margin: 10px 0 0; display: flex; align-items: center; gap: 6px; --mdc-icon-size: 16px;  font-size: 13px; }
      .sum ha-icon { flex: none; }
      /* a riasztás egy mondatként folyik („[⚠ Sárga figyelmeztetés] kiadós esőzésre”); a napok listája ennyivel rövidebb (_alFit) */
      .al { margin: 10px 0 0; line-height: 24px; color: var(--primary-text-color, #eef1f5);  font-size: 13px; }
      .al:not(.open) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } /* egy sor; koppintásra kinyílik (_toggleAlert) */
      .al.open { overflow-y: auto; } /* ami a kártya kerete miatt nem fér el, görgethető (_fitAlerts) */
      .al .ag { margin-right: 8px; } .al .ag:last-child { margin-right: 0; }
      .al .bd { display: inline-flex; vertical-align: top; align-items: center; gap: 5px; height: 22px; margin: 1px 5px 1px 0; padding: 0 9px 0 7px; border-radius: 999px;
        font-size: var(--fs-xs, 12px); font-weight: 600; line-height: 1; color: #14181f; --mdc-icon-size: 15px;  box-shadow: none; }
      .al .bd.o { background: #f0a35d; } .al .bd.r { background: #e05a4f; color: #fff; position: relative; }
      .al .bd.s { background: #8fb3e0; }
      .al .bd.r::after { content: ""; position: absolute; inset: -5px; border-radius: inherit; pointer-events: none;
        box-shadow: inset 0 0 0 5px #e05a4f; animation: alertPulse 1.6s ease-in-out infinite; }
      @keyframes alertPulse { 0%, 100% { opacity: .55; transform: scale(.9,.7); } 50% { opacity: 0; transform: scale(1.02,1); } }
      @media (prefers-reduced-motion: reduce) { .al .bd.r::after { display: none; } }
      .hr { display: flex; overflow-x: auto; --fd: 90deg;
         border: 0; margin: 12px 0 0; padding: 10px 2px 8px; border-radius: var(--d-r-block); background: var(--d-surface); }
      .hr > div { flex: 0 0 52px; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: var(--fs-xs, 12px); --mdc-icon-size: 22px;  color: var(--d-t2); }
      .hr b { font-size: var(--fs-s, 14px); color: var(--primary-text-color, #eef1f5); }
      .hr .dn { font-weight: 600; }
      .hr i { font-style: normal; font-size: var(--fs-xs, 12px); color: var(--c-hum, #7ec4e6); min-height: 14px; line-height: 14px; }
      .dl { display: flex; flex-direction: column; overflow-y: auto; }
      .d { flex: none; }
      .d { display: grid; grid-template-columns: 40px 28px 34px 30px 1fr 30px; align-items: center; gap: 6px; height: ${DAY_ROW_PX}px; font-size: var(--fs-s, 14px); --mdc-icon-size: 22px; }
      /* a min. / max. oszlop 36 px („−21°” 33,6 px), a csapadéké 40 px („13 mm” 39,8 px), a napnévé 34 px („Szo” 25 px) – szűkebben
         kétjegyű mínusznál a fokjel levágódna („-10'”), a csapadék és a minimum összeérne („13 mm-18°”). A sorok külön rácsok, ezért nem „auto” (elcsúsznának). */
      .d { grid-template-columns: 34px 28px 40px 36px 1fr 36px; }
      .d .n {  font-weight: 600; }
      .d .p { font-size: var(--fs-xs, 12px); color: var(--c-hum, #7ec4e6); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .d .lo { text-align: right;  color: var(--d-t2); }
      .d .hi { text-align: right;  font-weight: 600; }
      .bar { position: relative; border-radius: 3px;  height: 6px; background: var(--d-track); }
      .bar i { position: absolute; top: 0; bottom: 0; border-radius: 3px; }
      .bar b { position: absolute; top: 50%; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px rgba(14,18,25,.8); }
      /* telefonon (strip attribútum, a haz-nappali adja) egy tömör sor: most + a következő órák */
      :host([strip]) ha-card { padding: 6px 12px 6px 8px; }
      .st { display: flex; align-items: center; gap: 8px; height: 48px; }
      .st .wi.md { width: 38px; height: 38px; }
      .st .wi.md { flex: 0 1 38px; min-width: 24px; } /* kétjegyű mínusznál („−12°”, „↓ −18°”) az ikon kisebb lesz, a sor nem lóg ki a kártyából */
      .st .ts { font-size: 30px; font-weight: 300; letter-spacing: -1px; line-height: 1; }
      .st .hl { font-size: var(--fs-xs, 12px); line-height: 1.35; white-space: nowrap; }
      .st .ab { flex: none; width: 10px; height: 10px; border-radius: 50%; align-self: flex-start; margin-top: 6px; }
      .st .ab.o { background: #f0a35d; } .st .ab.r { background: #e05a4f; } .st .ab.s { background: #8fb3e0; }
      .st .sh { margin-left: auto; display: flex; }
      .st .sh > div { width: 44px; display: flex; flex-direction: column; align-items: center; gap: 1px; font-size: 11px; }
      .st .sh .wi { width: 20px; height: 20px; }
      .st .sh b { font-size: var(--fs-xs, 13px); color: var(--primary-text-color, #eef1f5); }
      .st .sh i { font-style: normal; color: var(--c-hum, #7ec4e6); }
      /* telefonos két sáv (col attribútum): fél szélességben két sor – fent most, alatta a következő órák */
      .st.col { flex-direction: column; align-items: stretch; height: auto; gap: 4px; padding: 2px 0; }
      .st.col .r1 { display: flex; align-items: center; gap: 8px; height: 42px; }
      .st.col .sh { margin-left: 0; justify-content: space-between; }
      .st.col .sh > div { width: auto; flex: 1; }
      /* a bővebb telefonos kártya: csapadék-sor, alatta a napok a tableti sorok szerint, fél szélességre szűkítve (a napi mm nélkül) */
      .st.col .sx { flex-direction: row; align-items: center; gap: 5px; padding-left: 4px; font-size: 13px; --mdc-icon-size: 16px; }
      .st.col .sx b { font-size: 13px; }
      .st.col .sd { margin-top: 2px; padding: 4px 0 2px 4px; border-top: 1px solid rgba(255,255,255,.07); }
      .st.col .d { grid-template-columns: 24px 20px 28px minmax(0, 1fr) 28px; gap: 5px; height: 26px; font-size: 13px; }
      .st.col .d .p { display: none; }
      .st.col .d .wi { width: 20px; height: 20px; }
      /* ---- kinézet: vonalak helyett halvány mezők, a betűméretek a közös skálán.
         A sormagasságok (a napok 34 px-e, a fejléc kis sorai) NEM változnak: a _fitAlerts ezekkel számol. A színes időjárás-ikonok a régiek. ---- */
      ${HOST_TOKENS_CSS}
      .sum { color: var(--d-t2); }
      /* a 2026-os fejléc: fent az ikon, a hőfok és mellette a ma ↑ / ↓ egymás alatt (állapotszöveg nélkül),
         a sarokgomb magasságában; alatta egyforma adatcsempék (ikon, érték, halvány címke). A pára bekerülésekor a hőfok melletti kis sor zsúfolt lett. */
      /* fent ikon + nagy hőfok + ma ↑ / ↓, a jobb felső sarokban riasztásnál nagy jelzés (szövege
         buborékban, amíg X-szel be nem zárják), különben az állapot szava; alatta folyamatosan futó adatszalag; az órák helyén hőmérséklet-görbe;
         alul a napok (csak egész sorok). Nincs „Előrejelzés” gomb – a kártyára koppintva nyílik. */
      .now.n26 { height: 66px; gap: 12px; } /* nagyobb hőfok, az ikon akkora, mint a szám */
      .n26 .wi.lg { width: 64px; height: 64px; margin: 0 0 0 -6px; }
      .n26 .t { font-size: 66px; font-weight: 300; line-height: 1; letter-spacing: -.03em; }
      .n26 .hl { display: flex; flex-direction: column; gap: 0; font-size: 13px; line-height: 17px; color: var(--d-t2); white-space: nowrap; }
      .n26 .cr { margin-left: auto; align-self: flex-start; min-width: 0; }
      .n26 .cr:has(.nx) { align-self: center; }
      /* a következő csapadék a sarokban: kis ikon, felül a fajtája, alatta mikor (halkan) */
      .nx { display: flex; flex-direction: column; align-items: flex-end; line-height: 18px; white-space: nowrap; --mdc-icon-size: 17px; }
      .nx b { display: inline-flex; align-items: center; gap: 5px; font-size: 14px; font-weight: 600; } .nx i { font-style: normal; font-size: 12.5px; color: var(--d-t2); }
      .nx.rn ha-icon { color: rgb(126,196,230); } .nx.sn ha-icon { color: #eef2f6; } .nx.th ha-icon { color: rgb(169,155,214); }
      /* az állapot szava halkan, a hőfok magasságában középen */
      .alc svg { display: block; filter: drop-shadow(0 2px 6px rgba(0,0,0,.35)); }
      .alc { position: relative; display: grid; place-items: center; width: 50px; height: 46px; margin: -2px -6px 0 0; border: 0; padding: 0; background: none;
        cursor: pointer; --mdc-icon-size: 40px; -webkit-tap-highlight-color: transparent; border-radius: 14px; }
      .alc.y { color: rgb(242,184,75); } .alc.o { color: rgb(240,163,93); }
      .alc.r { color: rgb(239,107,94); } .alc.s { color: rgb(143,179,224); }
      ${iconOnCss(".alc", ["weather-lightning"])}
      /* riasztás: lebegő üvegablak a legsúlyosabb szint színével halványan kitöltve, belső gyűrűvel (mint a bekapcsolt csempe), sarok 18 px,
         csőr nélkül; soronként ikon-kör + a szint (színes) + a típusok; a háromszögből nő ki és oda húzódik vissza (growFrom). Amíg nyitva van, az alatta
         lévő adatszalag rejtve (különben a szövege a széleknél kilátszik). A szint színe: --lv (ablak), --c (sor). */
      .alb { --lv: 242,184,75; position: absolute; z-index: 3; top: 70px; left: 10px; right: 10px; padding: 10px 52px 10px 10px; border-radius: 18px; cursor: default;
        background: linear-gradient(rgba(var(--lv),.12), rgba(var(--lv),.12)), var(--d-pop-bg, linear-gradient(180deg, rgba(24,28,36,.90), rgba(14,17,23,.93)));
        -webkit-backdrop-filter: var(--glass-blur, blur(22px) saturate(160%)); backdrop-filter: var(--glass-blur, blur(22px) saturate(160%));
        box-shadow: inset 0 0 0 1px rgba(var(--lv),.38), inset 0 1px 0 rgba(255,255,255,.08), 0 8px 24px rgba(0,0,0,.22); font-size: 13px; line-height: 1.3; color: var(--d-t2); }
      .alb.mv { -webkit-backdrop-filter: none; backdrop-filter: none; } /* mozgás közben elmosás nélkül (a közös minta) */
      .alb.o { --lv: 240,163,93; } .alb.r { --lv: 239,107,94; } .alb.s { --lv: 143,179,224; }
      .alb ~ .tk { visibility: hidden; }
      .alb .ar { --c: 242,184,75; display: flex; align-items: center; gap: 11px; } .alb .ar + .ar { margin-top: 8px; }
      .alb .ar.o { --c: 240,163,93; } .alb .ar.r { --c: 239,107,94; } .alb .ar.s { --c: 143,179,224; }
      .alb .ai { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: rgba(var(--c),.16); color: rgb(var(--c)); --mdc-icon-size: 19px; }
      .alb .at { display: flex; flex-direction: column; min-width: 0; }
      .alb .at b { font-size: 14.5px; font-weight: 600; color: rgb(var(--c)); } .alb .at span { font-size: 13px; color: var(--d-t2); }
      /* a figyelmeztetés bezárója a felugró ablakok közös gombja (common/popup-chrome.js), kisebb méretben */
      ${closeButtonCss(".alx", { size: "32px" })}
      .alx { position: absolute; top: calc(50% - 16px); right: 10px; --mdc-icon-size: 18px; }
      .alx::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; } /* 44 px-es érintési felület (a 32 px-es látvány marad) */
      /* adatszalag – folyamatosan fut. A tartalom kétszer áll egymás után (.g), a sor (.tr) pontosan egy példánnyi utat tesz meg (-50 %), így a kör
         vége észrevétlen; csak transform mozog, a sor saját rétegen (a kompozitor tolja, újrarajzolás nincs), a két szél elhalványul. Az álüveg
         miatt a kártya alatt nincs élő elmosás, ezért a mozgás olcsó. Ha minden kifér (.st), vagy csökkentett mozgásnál: áll (ilyenkor ujjal
         húzható). A kártya újrarajzolása nem indítja újra (negatív késleltetés a közös kezdőidőtől: _tick) */
      .tk { margin: 16px -14px 0; overflow: hidden; white-space: nowrap; font-size: 14px; color: var(--d-t2); --mdc-icon-size: 18px;
        -webkit-mask-image: linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent); }
      .tk .tr { display: inline-flex; will-change: transform; animation: wtk var(--tkd, 30s) linear infinite; animation-delay: var(--tkdl, 0s); }
      .tk .g { display: inline-flex; flex: none; }
      .tk .it { display: inline-flex; flex: none; align-items: center; gap: 7px; padding-right: 40px; } /* a köz az elemé: a két példány így pontosan egyforma széles */
      .tk.st { padding: 0 14px; overflow-x: auto; scrollbar-width: none; -webkit-mask-image: none; mask-image: none; }
      .tk.st::-webkit-scrollbar { display: none; }
      .tk.st .tr { will-change: auto; animation: none; } .tk.st .g + .g { display: none; }
      .tk.st .it:last-child { padding-right: 0; }
      .alb ~ .tk .tr { animation-play-state: paused; } /* a riasztás-ablak alatt rejtve van: addig ne is mozogjon */
      @keyframes wtk { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      @media (prefers-reduced-motion: reduce) { .tk .tr { animation: none; } }
      .tk ha-icon { flex: none; width: 18px; height: 18px;
        color: var(--d-t2); } /* rögzített méret – a _tick a beillesztés után azonnal mér, amikor az ikon még nincs kirajzolva */ .tk b { color: #fff;
        font-weight: 600; } .tk i { font-style: normal; color: var(--d-t3); }
      /* órák: hőmérséklet-görbe (ikonok fölötte, órák alatta), mint a részletes előrejelzésben */
      .hc2 { margin: 14px 0 0; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.07); cursor: pointer; }
      .hc2 .ic, .hc2 .lb { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); justify-items: center; }
      .hc2 .ic .wi { width: 24px; height: 24px; }
      .hc2 .cv { position: relative; height: 58px; margin-top: 2px; }
      .hc2 .cv > svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }
      .hc2 .dt { position: absolute; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%; background: rgb(126,196,230); }
      .hc2 .dt.nw { width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; background: #fff; }
      .hc2 .tv { position: absolute; transform: translate(-50%, -100%); margin-top: -7px; font-size: 13px; font-weight: 600; color: #fff; }
      .hc2 .pp { position: absolute; bottom: 1px; transform: translateX(-50%); font-size: 11px; line-height: 13px; font-weight: 600; color: rgb(126,196,230); }
      .hc2 .lb { margin-top: 2px; font-size: 12px; color: var(--d-t3); } .hc2 .lb .dn { color: rgb(var(--d-accent)); font-weight: 600; }
      /* lapozható sáv (.hs). A belseje (.hin) a látható szélesség --k-szorosa, így egy oszlop pontosan olyan széles, mint a nem lapozható sávban (curve_hours
         fér ki); a kártya széléig fut (mint az adatszalag), a két szélén csak a belső margó sávja halványodik (nyugalomban egyik oszlop sem halvány, jobbra
         a következő óra eleje kilátszik); az oszlopokon áll meg (az órák cellái a megállási pontok); görgetősáv nincs, a magassága a régi */
      .hc2 .hs { display: flex; margin: 0 -14px; padding: 0 14px; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scroll-snap-type: x mandatory;
        scroll-padding-inline: 14px; scrollbar-width: none; -webkit-user-select: none; user-select: none;
        -webkit-mask-image: linear-gradient(90deg, transparent, #000 14px, #000 calc(100% - 14px), transparent); mask-image: linear-gradient(90deg, transparent, #000 14px, #000 calc(100% - 14px), transparent); }
      .hc2 .hs::-webkit-scrollbar { display: none; }
      .hc2 .hs.drag { scroll-snap-type: none; cursor: grabbing; } /* egérrel húzva (PC): a megállás az elengedéskor (_hsBind) */
      .hc2 .hin { flex: none; width: calc(var(--k, 1) * 100%); }
      .hc2 .lb > span { justify-self: stretch; text-align: center; scroll-snap-align: start; }
      .n26 ~ .dl { margin-top: 10px; padding-top: 4px; border-top: 1px solid rgba(255,255,255,.07); }
      /* riasztás: a szint színe a jelentés (marad), fénycsík nélkül; a piros lüktetése háromszor fut le, nem végtelenül */
      .al .bd.y { background: rgb(var(--d-accent)); }
      .al .bd.r { animation-iteration-count: 3; }
      /* az órás sáv elválasztó vonalak helyett saját halvány mezőben */
      .hr b { font-weight: 600; }
      .hr .dn { color: rgb(var(--d-accent)); }
      .dl { margin-top: 8px; }
      /* telefonos sáv */
      .st .hl, .st .sh > div { color: var(--d-t2); }
      .st .sh b { font-weight: 600; }
      .st .ab.y { background: rgb(var(--d-accent)); }
      /* koppintás-hullám és mozdulat (a közös bindTapFx; a hullám rétege maga vág) az Előrejelzés gombon, az órás sáv óráin, a napokon,
         az adatcsempéken és a hőfokon – a hullám ezek alakját követi */
      ${FX_CSS}
      .d, .n26 .t, .hc2 { position: relative; }
      .d, .n26 .t { border-radius: var(--d-r-inner); }
    </style><ha-card><div class="wait">Időjárás betöltése…</div></ha-card>`;
    bindTap(this.shadowRoot.querySelector("ha-card"), (e) => {
      const c = this._c;
      if (this.hasAttribute("strip") && !tappedClass(e, "sd")) { runTapAction(this, c.hourly_action || c.tap_action, c.entity); return; } // a sáv: óránkénti előrejelzés, a napok sorai a napié
      // riasztás – a jelzés nyitja / zárja az ablakot, az X bezárja (és ez a riasztás többé nem nyitja magától); zárásnál
      // az ablak előbb visszahúzódik a háromszögbe (_closeBubble), utána rajzol újra
      const ax = tappedClass(e, "alx", "alc", "alb");
      if (ax === "alx") { this._closeBubble(() => { try { localStorage.setItem("house-weather-alert-closed", this._alKey || ""); } catch (er) { /* nem baj */ } this._albOpen = false; this._render(); }); return; }
      if (ax === "alc") { if (this._albVisible) this._closeBubble(() => { this._albOpen = false; this._render(); }); else { this._albOpen = true; this._render(); } return; }
      if (ax === "alb") return;
      const part = tappedClass(e, "hc2", "dl", "sd"), dayRow = part === "dl" || part === "sd";
      let a = (part === "hc2" ? c.hourly_action : dayRow ? c.daily_action : null) || c.tap_action;
      // egy napra koppintva a részletes ablak arra a napra áll és jelzi – a művelet mély másolata kapja a focus_day-t
      // (csak browser_mod ablak custom:house-forecast-card tartalommal; az élő beállítás nem változik)
      const day = dayRow && e.composedPath().find((n) => n.dataset?.day)?.dataset.day;
      if (day && popupContent(a)?.type === "custom:house-forecast-card") a = withPopupContent(a, { focus_day: day });
      runTapAction(this, a, c.entity);
    });
    // koppintás-hullám + ikonmozdulat – csak látvány, a művelet és a görgetés-szűrés a fenti bindTap-é (a hullám a lenyomáskor indul,
    // a bindTap a felengedéskor dönt: görgetés után nem nyit ablakot)
    bindTapFx(this.shadowRoot, ".d, .n26 .t, .alc, .hc2"); // a bezáró (.alx) mozgása a közös keretből
    this._hsBind(this.shadowRoot.querySelector("ha-card"));
    this._unsub();
    this._keyS = null;
  }

  // az órás sáv (.hs) kezelése. A figyelők a ha-card-on (setConfig-onként egyszer, elkapó fázisban), mert a sáv minden újrarajzoláskor új elem.
  //   Érintés: a böngésző görget (a vízszintes húzás a sávé, a függőleges a lapé). Amíg ujj van rajta, és utána a lendület végéig, a kártya nem rajzol újra (_hsBusy), a végén pótolja (_hsLater). Ha a böngésző átveszi a görgetést (pointercancel), a lenyomáskor indult koppintás-hullám elhalványul: ez húzás, nem koppintás. Egér (PC): húzással görget, elengedéskor a legközelebbi órára áll; a görgő függőleges forgatása óránként lapoz (a sáv végén a görgő a lapé). Koppintás a sávon: az órás előrejelzés ablaka (bindTap: görgetés után nem nyit).
  _hsBind(card) {
    const hsOf = (e) => e.composedPath().find((n) => n.classList?.contains("hs"));
    const fade = () => { for (const r of card.querySelectorAll(".hc2 > .rpl")) { const a = play(r, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }); if (a) a.onfinish = () => r.remove(); else r.remove(); } };
    // érintés a sávon: a visszaúszás órája ettől számít, és a sáv megnyugvása után újraindul (_hsLater → _armHourlyReset)
    const user = () => { this._hsUserT = performance.now(); clearTimeout(this._hrT); this._hsLater(); };
    // az ujj felemelése az ablakon figyelve: ha egy másik (a kártyán kívül tartott) ujj emelkedik fel utolsóként, azt a kártya nem látná
    const lift = (e) => {
      if (!this._hsTouch || e.touches.length) return;
      this._hsTouch = false;
      removeEventListener("touchend", lift, true); removeEventListener("touchcancel", lift, true);
      this._hsLater();
    };
    card.addEventListener("touchstart", (e) => {
      if (!hsOf(e)) return;
      this._hsTouch = true; user();
      addEventListener("touchend", lift, { capture: true, passive: true }); addEventListener("touchcancel", lift, { capture: true, passive: true });
    }, { capture: true, passive: true });
    // a görgetés (a kártya saját visszaállítása és visszaúszása is) csak a lendületet jelzi, érintésnek nem számít
    card.addEventListener("scroll", (e) => { if (e.target.classList?.contains("hs")) { this._hsScrollT = performance.now(); this._hsLater(); } }, { capture: true, passive: true });
    card.addEventListener("pointercancel", (e) => { if (hsOf(e)) fade(); }, true);
    card.addEventListener("pointerdown", (e) => {
      this._hsDragEnd?.(false); // egy korábbi egeres húzás, amelynek a felengedése elveszett (pl. az ablakon kívül)
      const hs = e.pointerType === "mouse" && e.button === 0 ? hsOf(e) : null;
      if (!hs || hs.scrollWidth - hs.clientWidth < 2) return;
      const x0 = e.clientX, s0 = hs.scrollLeft, id = e.pointerId;
      let moved = false;
      const mv = (ev) => {
        if (ev.pointerId !== id) return;
        const dx = ev.clientX - x0;
        // 10 px: ugyanaz, mint a koppintás határa (bindTap) – ami ennél kevesebbet mozdul, az koppintás (ablak), nem húzás
        if (!moved && Math.abs(dx) > 10) { moved = true; hs.classList.add("drag"); fade(); }
        if (moved) { hs.scrollLeft = s0 - dx; user(); }
      };
      const end = (settle) => {
        removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
        this._hsDrag = false; this._hsDragEnd = null;
        if (moved) {
          this._hsDragAt = performance.now(); // az utána jövő kattintás nem koppintás (lent: a gazdaelemen elnyelve)
          const w = settle && this._hsColW(hs);
          if (w) hs.scrollTo({ left: Math.round(hs.scrollLeft / w) * w, behavior: calm() ? "auto" : "smooth" });
          // a megállási pontok (scroll-snap) a lágy beállás után kapcsolnak vissza – közben ne ugorjon a sáv
          setTimeout(() => { if (!this._hsDrag) hs.classList.remove("drag"); }, w && !calm() ? 400 : 0);
        }
        this._hsLater();
      };
      const up = (ev) => { if (ev.pointerId === id) end(true); };
      this._hsDrag = true; this._hsDragEnd = end; user();
      // az ablakon, elkapó fázisban: a sávon kívül elengedve is véget ér
      addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    });
    // egeres húzás után a kattintás se ablakot ne nyisson, se koppintás-mozdulatot ne indítson (a bindTapFx a shadowRoot-on figyel, ezért a gazdaelemen
    // kell elnyelni, elkapó fázisban); a gazdaelemre egyszer kerül fel
    if (!this._hsClickGuard) {
      this._hsClickGuard = true;
      this.addEventListener("click", (ev) => { if (performance.now() - (this._hsDragAt || 0) < 350) { ev.stopPropagation(); ev.preventDefault(); } }, true);
    }
    card.addEventListener("wheel", (e) => {
      const hs = hsOf(e);
      if (!hs) return;
      user(); // a vízszintes görgetés (érintőpad, Shift + görgő) is érintés – a visszaúszás órája tőle számít
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // vízszintes görgetés: a böngészőé
      const w = this._hsColW(hs), max = hs.scrollWidth - hs.clientWidth, d = Math.sign(e.deltaY), now = performance.now();
      if (!w || max < 2 || (d < 0 && hs.scrollLeft < 1) || (d > 0 && hs.scrollLeft > max - 1)) return;
      e.preventDefault();
      // érintőpadon sok kicsi lépés jön: ~40 px-enként egy óra; egy lapozás közben a következő a célhoz képest számít (nem a félúton álló helyzethez);
      // új mozdulatnál (0,4 mp szünet után) a sum és a cél is elölről indul; sor- és lapnyi lépés (deltaMode 1 / 2): egy óra
      if (now - (this._hsWheelAt || 0) > 400) { this._hsWheelSum = 0; this._hsWheelTo = null; }
      this._hsWheelSum = (this._hsWheelSum || 0) + e.deltaY * (e.deltaMode ? 40 : 1);
      if (Math.abs(this._hsWheelSum) < 40) { this._hsWheelAt = now; return; }
      this._hsWheelSum = 0;
      const base = now - (this._hsWheelAt || 0) < 400 && this._hsWheelTo != null ? this._hsWheelTo : Math.round(hs.scrollLeft / w);
      this._hsWheelTo = Math.max(0, Math.min(Math.round(max / w), base + d)); this._hsWheelAt = now;
      hs.scrollTo({ left: this._hsWheelTo * w, behavior: calm() ? "auto" : "smooth" });
    }, { passive: false });
  }

  // egy óra (oszlop) szélessége a sávban (a belső szélesség / az oszlopok száma; a beúszó animáció nagyítása nem számít bele)
  _hsColW(hs) { const n = this._hcN, b = hs?.firstElementChild; return n && b ? b.offsetWidth / n : 0; }

  // a sáv foglalt: ujj / egér van rajta (8 mp-nél régebbi mozdulat nélkül már nem – elveszett felengedés ne tartsa vissza örökre a rajzolást),
  // vagy 0,3 mp-en belül görgött (lendület, lapozás)
  _hsBusy() {
    const t = performance.now(), held = t - (this._hsUserT || 0) < 8000;
    if (this._hsTouch && !held) this._hsTouch = false; // elveszett felengedés (pl. a sáv újraépült az ujj alatt): ne tartsa vissza tovább
    return ((this._hsTouch || this._hsDrag) && held) || t - (this._hsScrollT || 0) < 300;
  }

  // a sáv megnyugodott: az elhalasztott újrarajzolás, és indul a visszaúszás órája
  _hsLater() {
    clearTimeout(this._hsT);
    this._hsT = setTimeout(() => {
      this._hsT = 0;
      if (this._hsBusy()) { this._hsLater(); return; }
      if (this._dirty && this.isConnected) this._render();
      this._armHourlyReset();
    }, 320);
  }

  // hourly_reset mp-cel az utolsó érintés után a sáv visszaúszik a „Most”-hoz (mint a dashboard és a 3D-s nézet az alapnézetbe; 0 = soha). A visszaállított
  // helyzet (újrarajzolás) nem érintés: az órát nem tolja ki
  _armHourlyReset() {
    clearTimeout(this._hrT);
    const s = +this._c?.hourly_reset, hs = this.shadowRoot?.querySelector("ha-card .hc2 .hs");
    if (!(s > 0) || !hs || hs.scrollLeft < 2 || !this.isConnected) return;
    this._hrT = setTimeout(() => {
      if (this._hsBusy()) { this._armHourlyReset(); return; }
      this.shadowRoot?.querySelector("ha-card .hc2 .hs")?.scrollTo({ left: 0, behavior: calm() ? "auto" : "smooth" });
    }, Math.max(1000, (this._hsUserT || 0) + s * 1000 - performance.now()));
  }

  set hass(h) {
    this._hass = h;
    if (!this._subs && h.connection) this._subscribe();
    // újrarajzolás csak akkor, ha a kártyán látszó adat változhatott – az érintett entitások állapot-objektuma (a HA csak változáskor ad újat;
    // így a felhőzet, a harmatpont, a légnyomás, az UV és a Beaufort-fok is beleszámít), valamint a kinti hőfok és pára KIÍRT (egészre
    // kerekített) értéke és a napszak. A nyers kinti értékek tizedenkénti változása különben teljes újraépítést indítana (napi több százat)
    const s = h.states[this._c.entity], x = this._x;
    const objs = [s, ...[x.level, x.warn, x.storm, x.wdir, x.rprob, x.beaufort].map((e) => (e ? h.states[e] : undefined))];
    const t = s ? outdoorTemp(h, this._c, s) : null, hu = s ? outdoorHum(h, this._c, s) : null;
    const v = `${typeof t === "number" ? Math.round(t) : t}|${hu == null ? "" : Math.round(hu)}|${sunInfo(h).up}`;
    if (this._keyS && v === this._keyV && objs.every((o, i) => o === this._keyS[i])) return;
    this._keyS = objs; this._keyV = v;
    this._render();
  }

  // a riasztások egy helyről (a teljes kártya és a telefonos sáv is ezt használja).
  //   Az Időkép-integráció a riasztás szövegét nem menti (csak típus + szint), a felső sáv (figyelmeztetés) pedig külön szenzor, ezért a kártya a két natív szenzorból dolgozik:
  //   riasztás (3 órán belül, az óránkénti kártyák ikonjai): alert_level_entity „alerts” [{ label, type, level }] → „Sárga riasztás – szél · eső”
  //   figyelmeztetés (mára, az oldal tetején lévő sáv):     warning_entity „warnings”                         → „Sárga figyelmeztetés – zivatar”
  //   A szenzor állapota (none / yellow / orange / red) az irányadó: „none” vagy elérhetetlen → semmi; szint lista nélkül → csak a fej.
  //   Egy típus egyszer: ha a riasztásban azonos vagy magasabb szinten megvan, a figyelmeztetésből kimarad. Az „Egyéb” (other) típusnál csak a fej.
  //   Eredmény: { top: "r" | "o" | "y" | "", groups: [{ cls, head, rest: [] }] } – szint szerint (piros elöl), azonos szinten a riasztás előbb.
  _alerts(h) {
    const x = this._x, LV = { red: ["r", "Piros"], orange: ["o", "Narancs"], yellow: ["y", "Sárga"] }, ORD = ["red", "orange", "yellow"];
    this._autoEntity("level", /^sensor\..*_riasztasi_szint_24_oran_belul$/, h);
    this._autoEntity("warn", /^sensor\..*_figyelmeztetes_24_oran_belul$/, h);
    const read = (id, attr) => {
      const e = id ? h.states[id] : null;
      if (!e || !LV[e.state]) return [];
      const items = (Array.isArray(e.attributes?.[attr]) ? e.attributes[attr] : []).filter((q) => q && LV[q.level]);
      return items.length ? items : [{ level: e.state, type: "", label: "" }];
    };
    const rank = (l) => 3 - ORD.indexOf(l); // piros 3, narancs 2, sárga 1
    const al = read(x.level, "alerts"), seen = {};
    for (const q of al) if (q.type) seen[q.type] = Math.max(seen[q.type] || 0, rank(q.level));
    const wn = read(x.warn, "warnings").filter((q) => !q.type || !(seen[q.type] >= rank(q.level)));
    const groups = [];
    const add = (q, kind) => {
      const head = `${LV[q.level][1]} ${kind}`;
      let g = groups.find((y) => y.head === head);
      if (!g) groups.push((g = { cls: LV[q.level][0], head, rest: [], o: ORD.indexOf(q.level) }));
      const t = q.type === "other" ? "" : String(q.label || "").trim().toLocaleLowerCase("hu");
      if (t && !g.rest.includes(t)) g.rest.push(t);
    };
    al.forEach((q) => add(q, "riasztás"));
    wn.forEach((q) => add(q, "figyelmeztetés"));
    groups.sort((a, b) => a.o - b.o); // stabil: azonos szinten a riasztás marad elöl
    return { top: groups[0]?.cls || "", groups: groups.map(({ cls, head, rest }) => ({ cls, head, rest })) };
  }

  // a beállításban meg nem adott, automatikusan keresett entitás (riasztási szint, figyelmeztetés, Beaufort-fok); ha még nincs meg (pl. a HA
  // indulásakor), percenként újra keresi – különben az első sikertelen keresés után az oldal újratöltéséig nem jelenne meg
  _autoEntity(key, re, h) {
    const x = this._x;
    if (x[key] === undefined || (x[key] === null && Date.now() - (x[`${key}At`] || 0) > 60000)) {
      x[key] = Object.keys(h.states).find((e) => re.test(e)) || null;
      x[`${key}At`] = Date.now();
    }
    return x[key];
  }

  // az adatszalag folyamatos futása. Egy példány (.g) szélességéből a kör ideje
  // (TICK_PX_S px/mp, legalább TICK_MIN_S mp). A kártya minden újrarajzolásakor új elem jön létre, ezért a helyzetét a kártya saját kezdőidejéhez
  // mért negatív késleltetés adja (nem ugrik vissza az elejére). Ha minden elem kifér, vagy csökkentett mozgásnál: áll (.st, egy példány).
  // Szélességváltozáskor (forgatás, rejtett → látható, betűtípus betöltése) a ResizeObserver újraszámol – időzítős újrapróbálás nincs
  _tick(tk) {
    this._tkEl = tk || null;
    this._tkRo?.disconnect();
    const tr = tk?.firstElementChild, g = tr?.firstElementChild;
    if (!g) return;
    const key = (t) => `${t.clientWidth}|${t.querySelector(".g")?.offsetWidth}`;
    this._tkRo ||= new ResizeObserver(() => { const t = this._tkEl; if (t?.isConnected && key(t) !== this._tkKey) this._tick(t); });
    this._tkRo.observe(tk); this._tkRo.observe(g);
    tk.classList.remove("st");
    const w = g.offsetWidth, room = tk.clientWidth - 28; // egy példány (a záró 40 px-es közzel), ill. a hely a két 14 px-es margó nélkül
    const run = w > 0 && room > 0 && w - 40 > room && !calm(); // 0 szélesség: még nincs elrendezve (rejtett) – a ResizeObserver hívja újra
    tk.classList.toggle("st", !run);
    this._tkKey = key(tk); // a végleges állapot méretei (az álló szalag példánya 40 px-szel keskenyebb): a figyelő ettől nem számol újra
    if (!run) return;
    this._tkT0 ||= performance.now();
    const dur = Math.max(TICK_MIN_S, w / TICK_PX_S);
    tr.style.setProperty("--tkd", `${dur.toFixed(2)}s`);
    tr.style.setProperty("--tkdl", `${(-(((performance.now() - this._tkT0) / 1000) % dur)).toFixed(2)}s`);
  }

  // a napok listája csak egész sorokat mutat – a beállított max_days sort, de legfeljebb DAY_ROWS_MAX-ot; a többi görgethető
  _fitDays() {
    const dl = this.shadowRoot?.querySelector("ha-card .dl");
    if (!dl) return;
    dl.style.maxHeight = `${Math.min(this._c.max_days, DAY_ROWS_MAX) * DAY_ROW_PX}px`;
    dl.classList.toggle("fe", dl.scrollTop + dl.clientHeight < dl.scrollHeight - 4);
  }

  // a következő csapadék fajtája és ideje a megadott órákból; nincs: null. Most is csapadékos: „most”
  _nextRain(s, next, now) {
    const wetNow = WET_CONDITIONS.includes(s.state), nw = wetNow ? { condition: s.state, datetime: now.toISOString() } : next.find(isWetHour);
    if (!nw) return null;
    const cd = String(nw.condition || ""), [kind, icon, cls] = /lightning/.test(cd) ? ["Zivatar", "mdi:weather-lightning", "th"] : /snow/.test(cd) ? ["Havazás", "mdi:snowflake", "sn"]
      : ["Eső", "mdi:umbrella-outline", "rn"];
    const d = new Date(nw.datetime), days = Math.round((+new Date(d.toDateString()) - +new Date(now.toDateString())) / 864e5);
    return { kind, icon, cls, when: wetNow || d <= now ? "most" : `${days === 0 ? "ma" : days === 1 ? "holnap" : "holnapután"} ${d.getHours()} órától` };
  }

  // a telefonos kártya bővebb része: a következő csapadék egy sorban és a napok
  _stripDetails(nr, days) {
    return (nr ? `<div class="nx sx ${nr.cls}"><ha-icon icon="${nr.icon}"></ha-icon><b>${nr.kind}</b><i>${nr.when}</i></div>` : "") + (days ? `<div class="sd">${days}</div>` : "");
  }
  // csak egész sorok maradnak: ami a keret adta magasságba nem fér, alulról kikerül (kis telefonon az eddigi két soros kártya marad)
  _fitStrip(card) {
    const extra = [...card.querySelectorAll(".sx, .sd .d")];
    while (extra.length && this.offsetHeight > this._stripRoom) extra.pop().remove();
    const sd = card.querySelector(".sd");
    if (sd && !sd.firstElementChild) sd.remove();
  }

  // telefonos két sáv: a keret adja meg, milyen magas lehet a kártya (dashboard/layout.js _infoFit: az infó-sáv fele) – a napok sorai ezt töltik ki
  setStripRoom(px) {
    const v = px > 0 ? Math.floor(px) : 0;
    if (v === (this._stripRoom || 0)) { // rejtett állapotban rajzolt sáv: a sorok most mérhetők
      const card = v && this.hasAttribute("col") && this.shadowRoot?.querySelector("ha-card");
      if (card) this._fitStrip(card);
      return;
    }
    this._stripRoom = v;
    if (this.hasAttribute("col")) this._render();
  }

  getCardSize() { return 6; }
  connectedCallback() {
    super.connectedCallback();
    if (this._hass && !this._subs) this._subscribe();
    const tk = this.shadowRoot?.querySelector("ha-card .tk"); if (tk) this._tick(tk); // az adatszalag újramér (a leválasztás leállította a figyelőjét)
    if (this._dirty) this._render(); // az órás sáv miatt elhalasztott újrarajzolás (a leválasztás előtt nem futott le)
    else this._armHourlyReset();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this._unsub(); this._tkRo?.disconnect();
    // a félbemaradt érintés / húzás ne tartsa vissza a következő rajzolást; az órás sáv időzítői
    this._hsDragEnd?.(false); this._hsTouch = false;
    clearTimeout(this._hsT); clearTimeout(this._hrT); this._hsT = this._hrT = 0;
  }

  // a riasztás-ablak visszahúzódik a háromszögbe, utána a then (állapot + újrarajzolás); ismételt koppintás a mozgás alatt nem indít
  // újat, és a mozgás alatt a kártya sem rajzol újra (_render)
  _closeBubble(then) {
    const card = this.shadowRoot?.querySelector("ha-card"), alb = /** @type {any} */ (card?.querySelector(".alb"));
    if (!alb) { then(); return; }
    if (alb._busy) return;
    alb._busy = true; alb.classList.add("mv");
    growFrom(alb, card.querySelector(".alc"), false, () => { alb._busy = false; then(); });
  }

  // a feliratkozás újrapróbálással, a leiratkozás az újrapróbálás és a „ready”-figyelő törlésével (subscribeForecast, fent)
  _subscribe() { subscribeForecast(this, "house-weather-card"); }

  _unsub() { unsubscribeForecast(this, true); }

  _render() {
    const h = this._hass, card = this.shadowRoot?.querySelector("ha-card");
    if (!h || !card) return;
    // a riasztás-ablak mozgása (kinyílás / visszahúzódás) alatt nem rajzol újra – a mozgás végén pótolja (különben a mozgás közepén ugrana)
    if (/** @type {any} */ (card.querySelector(".alb"))?._busy) { this._dirty = true; return; }
    // az órás sáv húzása és lendülete alatt sem – az újraépítés kivenné az ujj alól a sávot; a végén pótolja (_hsLater)
    if (this._hsBusy()) { this._dirty = true; this._hsLater(); return; }
    this._dirty = false;
    const s = h.states[this._c.entity];
    if (!s) { card.innerHTML = `<div class="wait">Nincs ilyen időjárás-entitás: ${escapeHtml(this._c.entity)}</div>`; return; }
    const sun = sunInfo(h), night = sun.up === false;
    const mins = (d) => d.getHours() * 60 + d.getMinutes(), rise = sun.nextRising ? mins(new Date(sun.nextRising)) : 360, set = sun.nextSetting ? mins(new Date(sun.nextSetting)) : 1080;
    const nightAt = (d) => mins(d) < rise || mins(d) >= set;
    const name = (c, n) => (n && c === "sunny" ? CONDITION_LABELS["clear-night"] : CONDITION_LABELS[c] || c);
    const ic = (c, n, cls = "") => `<span class="wi ${cls}">${weatherIconSvg(c, n)}</span>`;
    const r0 = (v) => (v == null || isNaN(v) ? "–" : `${Math.round(v)}°`);
    const daily = this._forecast.daily || [], hourly = this._forecast.hourly || [];
    const now = new Date(), isToday = (d) => new Date(d.datetime).toDateString() === now.toDateString();
    const t = outdoorTemp(h, this._c, s); // outdoor_temp, ha meg van adva és elérhető (különben az időjárás-entitás temperature-e)
    // az Időkép este már holnaptól adja a napi sorokat – ilyenkor a mai ↑/↓ a hátralévő órákból (és a mostani hőfokból) jön, nem a holnapi napból
    let today = daily.find(isToday);
    if (!today) {
      const ts = [t, ...hourly.filter(isToday).map((x) => x.temperature)].filter((v) => typeof v === "number");
      if (ts.length > 1) today = { temperature: Math.max(...ts), templow: Math.min(...ts) };
    }
    // a következő órák (a görbe és a sarok „következő csapadéka”), step óránként. A „Most” (az első, a mostani óra) UTÁN hours óra – ha a „Most”
    // benne volna a hours-ban, a görbe 24 órás sávjából a holnapi azonos óra kimaradna
    const next = hourly.filter((x) => new Date(x.datetime) >= new Date(now.getTime() - 3600e3)).slice(0, (+this._c.hours || 24) + 1);
    const hrs = next.filter((_, i) => i % (+this._c.step || 1) === 0);
    // napok: soronként, a min–max sáv a megjelenített napok közös skáláján
    const days = daily.filter((d) => new Date(d.datetime) >= new Date(now.toDateString())).slice(0, this._c.days);
    const lo = Math.min(...days.map((d) => d.templow ?? d.temperature)), hi = Math.max(...days.map((d) => d.temperature)), span = Math.max(1, hi - lo);
    const pc = (v) => ((v - lo) / span) * 100;
    const dRows = days.map((d) => {
      const a = d.templow ?? d.temperature, b = d.temperature, dt = new Date(d.datetime), p = d.precipitation;
      const td = isToday(d), dot = td && t != null && t >= a - 3 && t <= b + 3 ? `<b style="left:${Math.max(0, Math.min(100, pc(t)))}%"></b>` : "";
      const dk = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`; // a koppintott nap (helyi ÉÉÉÉ-HH-NN) – a részletes ablak erre áll
      return `<div class="d" data-day="${dk}"><span class="n">${td ? "Ma" : WEEKDAY_ABBR[dt.getDay()]}</span>${ic(d.condition, false)}<span class="p">${p >= 0.5 ? `${Math.round(p)} mm` : ""}</span>` +
        `<span class="lo">${r0(a)}</span><div class="bar"><i style="left:${pc(a)}%;right:${100 - pc(b)}%;background:linear-gradient(90deg,${tempColor(a)},${tempColor(b)})"></i>${dot}</div><span class="hi">${r0(b)}</span></div>`;
    }), dHtml = dRows.join("");
    // telefonos sáv: ikon, hőfok, ma ↑/↓, riasztás-pötty, a következő órák (ahány kifér)
    if (this.hasAttribute("strip")) {
      const x = this._x, ab = this._alerts(h).top || (h.states[x.storm]?.state === "on" ? "s" : "");
      const col = this.hasAttribute("col"), w = this.clientWidth || (col ? 180 : 360);
      const n = col ? Math.max(3, Math.min(5, Math.floor((w - 20) / 38))) : Math.max(2, Math.min(6, Math.floor((w - 150) / 44)));
      const nx = hourly.filter((y) => new Date(y.datetime) > now).slice(0, n);
      const now1 = `${ic(s.state, night, "md")}<span class="ts">${r0(t)}</span>` +
        (today ? `<span class="hl">↑ ${r0(today.temperature)}<br>↓ ${r0(today.templow)}</span>` : "") + (ab ? `<span class="ab ${ab}" title="Riasztás"></span>` : "");
      card.innerHTML = `<div class="st${col ? " col" : ""}">${col ? `<div class="r1">${now1}</div>` : now1}` +
        `<div class="sh">${nx.map((y) => { const d = new Date(y.datetime), hh = d.getHours(), pp = y.precipitation_probability;
          return `<div>${hh === 0 ? WEEKDAY_ABBR[d.getDay()] : String(hh).padStart(2, "0")}${ic(y.condition, nightAt(d))}<b>${r0(y.temperature)}</b>${pp >= 40 ? `<i>${pp}%</i>` : ""}</div>`; }).join("")}</div>${col && this._stripRoom ? this._stripDetails(this._nextRain(s, next, now), dRows.slice(days.length && isToday(days[0]) ? 1 : 0).join("")) /* a mai nap ↑ / ↓ értéke fent van */ : ""}</div>`;
      if (col && this._stripRoom) this._fitStrip(card);
      this.dispatchEvent(new Event("house-strip", { bubbles: true, composed: true }));
      return;
    }
    // még nincs adat: „betöltése…”, sikertelen feliratkozásnál (amíg újrapróbál) „nem érhető el”; megjött, de üres: „Nincs előrejelzés” –
    // különben az üres és a sikertelen előrejelzés is örökre „Előrejelzés betöltése…” maradna
    const fd = this._forecast.daily, fh = this._forecast.hourly;
    const fcMsg = dHtml ? "" : fd == null || fh == null ? (this._fcErr ? "Az előrejelzés most nem érhető el" + offlineNote(this._hass) : "Előrejelzés betöltése…") : hrs.length ? "" : "Nincs előrejelzés";
    // görbe, adatszalag, sarok (riasztás / következő csapadék), riasztás-ablak
    let curveHtml = "", tickHtml = "", cornerHtml = "", bubbleHtml = "";
    // órák: ikonok, hőmérséklet-görbe (a pontok fölött a fok), alatta a csapadék esélye (kékkel, ha legalább 10%), legalul az óra. Mind (a
    // „Most” + hours óra) egy lapozható sávban (.hs, kezelése: _hsBind); egyszerre curve_hours oszlop látszik (a sáv belseje ennyiszer
    // szélesebb: --k, egy oszlop olyan széles, mint nyugalomban); a görbe skálája a teljes sávé, így lapozás közben nem ugrik
    const cols = hrs, V = Math.max(2, Math.round(+this._c.curve_hours) || 7);
    let hcKeys = null;
    if (cols.length > 1) {
      const N = cols.length, tv = cols.map((x, i) => (i === 0 && typeof t === "number" ? t : x.temperature)).map((v) => (typeof v === "number" ? Math.round(v) : null));
      const ok = tv.filter((v) => v != null), mx = ok.length ? Math.max(...ok) : 0, mn = ok.length ? Math.min(...ok) : 0, sp = Math.max(3, mx - mn), H = 58;
      const X = (i) => (((i + 0.5) / N) * 100).toFixed(3), Y = (v) => 22 + ((mx - v) / sp) * 20; // a görbe a 22–42 px között (fölötte a fokok, alatta a csapadék sora)
      const pts = tv.map((v, i) => (v == null ? null : [X(i), Y(v)])).filter(Boolean);
      const path = pts.map((q, i) => `${i ? "L" : "M"}${q[0]} ${q[1].toFixed(1)}`).join("");
      const lbl = cols.map((x, i) => { const d = new Date(x.datetime); return i === 0 ? "Most" : d.getHours() === 0 ? `<span class="dn">${WEEKDAY_ABBR[d.getDay()]}</span>` : String(d.getHours()).padStart(2, "0"); });
      hcKeys = cols.map((x, i) => (i ? String(x.datetime) : "")); // az oszlopok azonosítója a helyzet megtartásához (lent); a „Most”-é üres
      curveHtml = `<div class="hc2" style="--n:${N}"><div class="hs"><div class="hin" style="--k:${(Math.max(N, V) / V).toFixed(4)}">` +
        `<div class="ic">${cols.map((x, i) => (i === 0 ? ic(s.state, night) : ic(x.condition, nightAt(new Date(x.datetime))))).join("")}</div>` +
        `<div class="cv"><svg viewBox="0 0 100 ${H}" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="rgba(126,196,230,.85)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>` +
        tv.map((v, i) => (v == null ? "" : `<span class="dt${i ? "" : " nw"}" style="left:${X(i)}%;top:${Y(v)}px"></span><span class="tv" style="left:${X(i)}%;top:${Y(v)}px">${v}°</span>`)).join("") +
        cols.map((x, i) => { const pp = x.precipitation_probability; return pp >= 10 ? `<span class="pp" style="left:${X(i)}%">${pp}%</span>` : ""; }).join("") +
        `</div><div class="lb">${lbl.map((l) => `<span>${l}</span>`).join("")}</div></div></div></div>`;
    }
    // adatszalag: hőérzet, pára, szél, csapadék / esély és az Időkép további adatai
    const a = s.attributes, x = this._x, EG = { n: "É", nne: "ÉÉK", ne: "ÉK", ene: "KÉK", e: "K", ese: "KDK", se: "DK", sse: "DDK", s: "D", ssw: "DDNy", sw: "DNy", wsw: "NyDNy", w: "Ny", wnw: "NyÉNy", nw: "ÉNy", nnw: "ÉÉNy" };
    const it = (icon, v, l) => `<span class="it"><ha-icon icon="${icon}"></ha-icon><b>${escapeHtml(v)}</b><i>${escapeHtml(l)}</i></span>`, ti = [];
    if (typeof a.apparent_temperature === "number") ti.push(it("mdi:thermometer-lines", `${Math.round(a.apparent_temperature)}°`, "hőérzet"));
    const hu2 = outdoorHum(h, this._c, s); if (hu2 != null) ti.push(it("mdi:water-percent", `${Math.round(hu2)}%`, "páratartalom"));
    // szél: sebesség (lökés), a szélerősség magyarul (Időkép: sensor.*_szelerosseg, Beaufort-fokozat) és az égtáj
    if (typeof a.wind_speed === "number") { const ws2 = Math.round(a.wind_speed), wg2 = Math.round(a.wind_gust_speed), wd2 = EG[h.states[x.wdir]?.state];
      if (x.beaufort === undefined) x.beaufort = Object.keys(h.states).find((e) => /^sensor\..*_szelerosseg$/.test(e)) || null;
      const bf = BEAUFORT_HU[h.states[x.beaufort]?.state] || "szél";
      ti.push(it("mdi:weather-windy", `${ws2}${wg2 > ws2 ? `–${wg2}` : ""} km/h`, wd2 ? `${bf} · ${wd2}` : bf)); }
    const rp2 = h.states[x.rprob]?.state;
    if (typeof a.precipitation === "number" && a.precipitation >= 0.05) ti.push(it("mdi:water", `${huNum(a.precipitation)} mm`, "csapadék"));
    else if (rp2 != null && rp2 !== "" && isFinite(+rp2) && +rp2 >= 10) ti.push(it("mdi:umbrella-outline", `${Math.round(+rp2)}%`, "eső esélye most")); // 10% alatt nem (a „0%” ellentmondani látszana a sarok „Eső holnap” jelzésének)
    // az Időkép további adatai az időjárás-entitásból (ami épp nem elérhető, az kimarad): felhőzet, harmatpont, légnyomás, UV-index
    if (typeof a.cloud_coverage === "number") ti.push(it("mdi:weather-cloudy", `${Math.round(a.cloud_coverage)}%`, "felhőzet"));
    if (typeof a.dew_point === "number") ti.push(it("mdi:thermometer-water", `${Math.round(a.dew_point)}°`, "harmatpont"));
    if (typeof a.pressure === "number") ti.push(it("mdi:gauge", `${Math.round(a.pressure)} hPa`, "légnyomás"));
    if (typeof a.uv_index === "number" && a.uv_index > 0) ti.push(it("mdi:weather-sunny-alert", huNum(a.uv_index), "UV-index"));
    if (ti.length) { const one = ti.join(""); tickHtml = `<div class="tk"><span class="tr"><span class="g">${one}</span><span class="g" aria-hidden="true">${one}</span></span></div>`; } // kétszer egymás után (a futó szalag köre így észrevétlen)
    // sarok: riasztásnál nagy jelzés (szín a legsúlyosabb szint), különben az állapot szava; a riasztás szövege buborékban
    const AL = this._c.alerts ? this._alerts(h) : { groups: [], top: "" }, storm = this._c.alerts && h.states[this._x.storm]?.state === "on";
    const gs = AL.groups.map((g) => ({ cls: g.cls, head: g.head, rest: g.rest.join(" · ") }));
    if (storm) gs.push({ cls: "s", head: "Vihar", rest: "várható egy órán belül" });
    if (gs.length) {
      this._alKey = JSON.stringify(gs);
      let closed = ""; try { closed = localStorage.getItem("house-weather-alert-closed") || ""; } catch (er) { /* nem baj */ }
      if (this._alKey !== this._alKeyWas) { this._albOpen = closed !== this._alKey; this._alKeyWas = this._alKey; this._alNew = true; } // új riasztás: magától nyílik
      this._albVisible = !!this._albOpen;
      const top = gs[0].cls, icon = top === "s" ? "mdi:weather-lightning" : "mdi:alert";
      // sárga / narancs / piros: teli háromszög, kivágott felkiáltójellel; vihar: a villám ikon
      cornerHtml = `<button class="alc ${top}" title="Riasztás">${top === "s" ? `<ha-icon icon="${icon}"></ha-icon>` :
        `<svg viewBox="0 0 24 24" width="40" height="40"><path fill="currentColor" fill-rule="evenodd" d="M10.27 3.5a2 2 0 0 1 3.46 0l8.5 14.73A2 2 0 0 1 20.5 21.2h-17a2 2 0 0 1-1.73-2.97ZM12 8.2a1.1 1.1 0 0 0-1.1 1.1v5a1.1 1.1 0 0 0 2.2 0v-5A1.1 1.1 0 0 0 12 8.2Zm0 8.9a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"/></svg>`}</button>`;
      // soronként ikon-kör (vihar: villám) + a szint színes fejjel, alatta a típusok (lásd a .alb stílusát)
      if (this._albVisible) bubbleHtml = `<div class="alb ${top}">${gs.map((g) => `<div class="ar ${g.cls}"><span class="ai"><ha-icon icon="${g.cls === "s" ? "mdi:weather-lightning" : "mdi:alert"}"></ha-icon></span>` +
        `<span class="at"><b>${escapeHtml(g.head)}</b>${g.rest ? `<span>${escapeHtml(g.rest)}</span>` : ""}</span></div>`).join("")}` +
        `<button class="alx" title="Bezár"><ha-icon icon="mdi:close"></ha-icon></button></div>`;
    } else {
      this._alKey = this._alKeyWas = null; this._albVisible = false;
      // riasztás nélkül: a következő csapadék (eső / hó / zivatar) és mikor – ha a látható órákban nincs, üres (az állapot szava
      // az ikont ismételte). Most is csapadékos: „most”
      const nr = this._nextRain(s, next, now);
      if (nr) {
        // az ikon közvetlenül a fajtája előtt áll, alatta mikor
        cornerHtml = `<span class="nx ${nr.cls}"><b><ha-icon icon="${nr.icon}"></ha-icon>${nr.kind}</b><i>${nr.when}</i></span>`;
      }
    }
    // görgetési helyzet megtartása az újrarajzoláskor; az órás sávban a bal szélen álló óra (az időpontja szerint) marad a bal szélen – különben óraváltáskor
    // a sáv egy oszloppal arrébb csúszna; ha közben „Most” lett belőle, az elejére (az oszlopszélesség a régi sáv oszlopszámával: _hcN)
    const sy = card.querySelector(".dl")?.scrollTop || 0;
    const hs0 = card.querySelector(".hc2 .hs"), w0 = hs0 ? this._hsColW(hs0) : 0, at0 = w0 ? this._hcKeys?.[Math.round(hs0.scrollLeft / w0)] : "";
    const albWas = !!card.querySelector(".alb");
    // az állapot szövege nem kell; a ma ↑ / ↓ közvetlenül a hőfok jobb oldalán, egymás alatt (fent a magasabb)
    card.innerHTML = `<div class="now n26">${ic(s.state, night, "lg")}<span class="t" title="${escapeHtml(name(s.state, night))}">${r0(t)}</span>` +
      `${today ? `<span class="hl"><span>↑ ${r0(today.temperature)}</span><span>↓ ${r0(today.templow)}</span></span>` : ""}<span class="cr">${cornerHtml}</span></div>${bubbleHtml}${tickHtml}${curveHtml}` +
      (dHtml ? `<div class="dl sc">${dHtml}</div>` : fcMsg ? `<div class="wait">${fcMsg}</div>` : "");
    const dl = card.querySelector(".dl");
    if (dl) { dl.scrollTop = sy; bindScrollFade(dl, false); }
    this._hcKeys = hcKeys; this._hcN = hcKeys?.length || 0;
    const hs = at0 && card.querySelector(".hc2 .hs"), j = hs ? hcKeys.indexOf(at0) : -1;
    if (j > 0) hs.scrollLeft = j * this._hsColW(hs);
    this._tick(card.querySelector(".tk"));
    const alb = /** @type {any} */ (card.querySelector(".alb"));
    // a riasztás-ablak a háromszögből nő ki (a sorai nem úsznak be külön – az adat azonnal látszik)
    if (alb && !albWas) {
      alb.classList.add("mv"); alb._busy = true;
      const an = growFrom(alb, card.querySelector(".alc"), true), end = () => { alb.classList.remove("mv"); alb._busy = false; if (this._dirty) this._render(); };
      if (an) { an.addEventListener("finish", end); an.addEventListener("cancel", end); } else end();
    }
    if (this._alNew) { this._alNew = false; attention(card.querySelector(".alc"), 200); } // új riasztás: a jelzés egyszer megmozdul
    this._fitDays();
  }
}
defineElement("house-weather-card", HouseWeatherCard, { name: "Időjárás (Nappali)", description: "Most + Időkép-riasztások (sárga/narancs/piros, vihar) + szél/csapadék + órás sáv + napok soronként, min–max sávval" });
