// =====================================================================================================================
// house-room-panel – a szobák fali paneljének (Sonoff NSPanel Pro, 480 × 480 px) dashboardja, a Nappali dashboard dizájnjával:
// napszak és időjárás szerinti őszi égbolt, üvegcsempék, vékony nagy számok, pezsgő márkaszín, a Nappali közös animációi
// (../dashboard/nu-anim.js: koppintás-hullám, belépés, lencse, be- / kikapcsolás, gördülő szám).
//
// ÖNÁLLÓ FÁJL: a build külön csomagot készít belőle (house-room-panel.js); a Nappali bundle-jéhez nem nyúl, abból csak a
// nu-anim.js-t veszi át (az nem regisztrál elemet). A névnapok és az időjárás-ikonok másolatok (nevnap.js, idojaras.js). A Nappali
// bundle-ben lévő régebbi nu-room-panel ettől független.
//
// Oldalak (alsó választó, vagy oldalra húzás): Szoba (hőmérséklet + cél, lámpák, esti fény, redőny) · Porszívó · Időjárás. Minden
// entitás a kártya beállításából jön (lásd DEF) – a szobák dashboardjai csak ebben térnek el. A PX30-as panel gyenge: nincs
// backdrop-filter (az üveg a háttér előre elmosott másolata), nyugalomban semmi nem mozog, a HA-frissítés kapuzva van (csak az
// olvasott entitások változására rajzol).
// =====================================================================================================================
import { vacuumFaultText } from "../common/vacuum-text.js"; // a porszívó hibakódja magyarul (kicsi, közös modul)
import * as fx from "../common/animations.js";
import { coverMotion } from "../common/cover-motion.js"; // a redőny folyamatos mozgása, párkányra érés
import { adoptSharedStyles, DESIGN_TOKENS_CSS, iconOnCss } from "../common/design.js";
// alvó kijelzőnél se bontson kapcsolatot, és rejtve is kapcsolódjon újra
import { keepConnectionWhenHidden, blockFreezeSuspend } from "../common/ha-compat.js";
import { trace, traceOn, deepTrace, traceFlush } from "./trace.js";
import { loadFonts } from "../common/fonts.js";
import { trackStates, hassChanged, isUnavailable as UN } from "../common/core/state.js";
import { escapeHtml as esc } from "../common/core/format.js"; // a közös példány
import { RoomPanelLayoutMixin } from "./parts/layout.js";
import { RoomPanelControlsMixin } from "./parts/controls.js";
import { RoomPanelVacuumMixin } from "./parts/vacuum.js";
import { RoomPanelClimateMixin } from "./parts/climate.js";
import { RoomPanelCoverMixin } from "./parts/cover.js";
import { RoomPanelWeatherMixin } from "./parts/weather.js";
import { RoomPanelConnectionMixin } from "./parts/connection.js";
import { applyMixins } from "../common/mixins.js";
import { num, setHtml } from "./shared.js";
import { E } from "../common/model/entities.js";
import { moodEffect, moodEffectLabel, moodHasEffects } from "../common/domain/mood.js";
import { reportError, setErrorReportHass, installGlobalErrorReport } from "../common/error-report.js";

// FONTOS – Strimmer: a panelek a Strimmer kiegészítőn át kapcsolódnak, az pedig csak azokat az entitásokat engedi át, amelyek
// azonosítója a dashboard BEÁLLÍTÁSÁBAN szerepel. Ezért a szobák dashboardjaiban minden használt entitás ki van írva (az itteni
// alapértékek is: weather, outdoor_temp, sun, central, hvac_mode, demand, cover_moving, a porszívó szenzorai) – különben a panelen
// hiányzik (üres Időjárás oldal, nincs fűtésállapot, nem mozog a redőny nyila), miközben PC-n minden megvan. A csomag verziója (a
// build írja be a --ver értékét; fejlesztői buildben "dev"), a nyomkövetés kiírja.
const VERSION = "__VER__";
// Az élő nézetek. A HA a kapcsolat helyreállásakor (és a beállítás újratöltésekor) a kártyát ÚJRAÉPÍTI (új példány): a kártya
// (house-room-panel) ezért csak vékony burok, a tényleges felület (house-room-panel-view) megmarad, és az új kártyapéldány átveszi. Az
// újraépítésből így semmi nem látszik (nincs újrarajzolás, belépő animáció, képbetöltés). Lásd a fájl végén: HouseRoomPanel
const VIEWS = [];
const DEF = {
  room: "", // a szoba azonosítója a fűtéslogikában
  demand: null, // a szoba fűtés- / hűtésigénye; null = sensor.szoba_igeny_<room>
  cover_moving: null, // a redőny mozgásiránya (forward / reverse); null = sensor.<redőny neve>_moving
  climate: null, temp: null, humidity: null, radiator: null, // termosztát, mért hőfok (nélküle a termosztáté), pára, „a radiátor fűt” jelző
  ac: null, // a szobát kiszolgáló klíma beltéri egysége (vagy egységei): „A klíma fűt / hűt” csak akkor jelenik meg, ha ténylegesen abban az üzemmódban megy
  // [{ entity, name, icon?, icon_on?, mood? }] – koppintásra kapcsol; mood: a kapcsoló esti fénye (light.*_esti_feny) – mint a Nappali
  // szobaablakában: hosszan nyomva kapcsol, az ikon körüli gyűrű jelzi (szürke = van, de nem ég; borostyán = ég)
  lights: [],
  cover: null,
  vacuum: { entity: E.vacuum, name: "Poros", battery: E.vacuumBattery,
    segment: null, segment_script: E.vacuumRoomScript, // segment: a szoba robot-azonosítója → „Szoba takarítása”; nélküle teljes takarítás
    speeds: [["Silent", "Csendes"], ["Basic", "Normál"], ["Strong", "Erős"], ["Full Speed", "Max"]],
    stats: [[E.vacuumCleanArea, "Terület", "m²", 0], [E.vacuumCleanTime, "Idő", "perc", 0], [E.vacuumFilterLife, "Szűrő", "%", 0]] },
  weather: null, outdoor_temp: E.outdoorTemp, // weather: a panel beállítása adja (a név a település miatt nem lehet a kódban); null: nincs Időjárás lap
  sun: E.sun, central: E.hvacCentral, hvac_mode: E.houseMode,
  sky: "/local/render/room_bg_autumn/", // a háttérképek mappája (manifest.json); null = sötét színátmenet
  // Animációk: "always" = akkor is mozog, ha az eszköz csökkentett mozgást kér (a panelen az Android „animációk eltávolítása”
  // beállítása miatt különben semmi nem animálna); "auto" = a rendszerbeállítás szerint
  motion: "always",
  debug: false, // egy nyomgyűjtő címe (egy HTTP-cím, a /t végponttal): a panel böngészőjének adatai és az életciklus nyomai oda mennek (lásd trace.js)
  idle_back: 60, // ennyi mp érintés nélkül vissza a Szoba oldalra (0 = soha)
  fit_height: true, // a nézet a böngészőablak aljáig ér; false = a szülő elem magassága
  sky_local: false, // a nap magassága a panel saját órájából számolódik, nem a sun.sun-ból – így az ég ébredéskor azonnal jó
  audio_keepalive: false, // nem hallható jel, hogy a WebView a rejtett lapot ne fagyassza be (kísérleti, lásd _audioKeepAlive)
};

const ic = (i) => `<ha-icon icon="${i}"></ha-icon>`;
// az állapot-osztályok v- előtaggal: a sima „dock” az alsó választó .dock stílusát kapná
const VAC = { cleaning: ["Takarít", "v-run"], returning: ["Hazatér", "v-ret"], paused: ["Szünetel", "v-pause"], idle: ["Áll", "v-pause"], error: ["Hiba", "v-err"], docked: ["Töltőn", "v-dock"] };

// "heat" | "cool" | null – a szoba most ténylegesen fűt / hűt-e, a központi fűtéslogika szerint (roomHvac)
const CLIMATE_HEATING_STATES = ["HEAT_AIR", "HEAT_HYBRID"];
// a klíma csak akkor számít, ha a szobát kiszolgáló beltéri egység (ac: egy vagy több entitás a konfigban) ténylegesen abban az üzemmódban megy
// (fűtés: heat, hűtés: cool / dry) – mint a main dashboard roomHvac-jában (acRuns). Kézzel kikapcsolt klímánál az igény megmarad, de a panel nem
// írja, hogy „A klíma fűt”. ac nélkül csak az igény számít.
const roomHvac = (c, h) => {
  const s = h.states[c.central]?.state || "", demandAttrs = h.states[c.demand]?.attributes, rad = !!c.radiator && h.states[c.radiator]?.state === "on";
  const acRuns = (k) => !c.ac || [].concat(c.ac).some((e) => { const st = h.states[e]?.state; return k === "heat" ? st === "heat" : st === "cool" || st === "dry"; });
  if (demandAttrs && s === "COOLING" && demandAttrs.hutes === true && acRuns("cool")) return "cool";
  if (rad || (demandAttrs && CLIMATE_HEATING_STATES.includes(s) && demandAttrs.klima_futes === true && acRuns("heat"))) return "heat";
  return null;
};

const CSS = `
  :host { display: block; position: relative; width: 100%; height: 100vh; overflow: hidden; background: #06090d; color: #f2f4f7;
    --house-font: "Inter", Roboto, system-ui, sans-serif; font-family: var(--house-font);
    --c-accent: #e6c27a; --rgb-accent: 230,194,122; --c-light: #f0c674; --rgb-light: 240,198,116; --c-mood: #e8a15a; --rgb-mood: 232,161,90;
    --c-heat: #f08a5d; --rgb-heat: 240,138,93; --c-cool: #6fa8dc; --rgb-cool: 111,168,220; --c-cover: #b8c4d0; --rgb-cover: 184,196,208;
    --c-warn: #f2b84b; --rgb-warn: 242,184,75; --c-crit: #ef6b5e; --rgb-crit: 239,107,94; --c-ok: #8cc59a; --rgb-ok: 140,197,154; --c-hum: #7ec4e6; --rgb-hum: 126,196,230;
    --txt-2: rgba(255,255,255,.76); --txt-3: rgba(255,255,255,.58); --line: rgba(255,255,255,.11); --line-2: rgba(255,255,255,.18);
    --glass: rgba(13,17,25,.60);
    font-variant-numeric: tabular-nums; font-feature-settings: "tnum", "cv11"; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none;
    -webkit-text-size-adjust: none; text-size-adjust: none; }
  /* a 480 × 480-as tervezőrács; a _fit() skálázza a tényleges nézethez és teszi középre */
  .root { position: absolute; left: 0; top: 0; width: 480px; height: 480px; transform-origin: 0 0; overflow: hidden; box-sizing: border-box;
    display: flex; flex-direction: column; gap: 10px; padding: 8px; background: radial-gradient(120% 80% at 50% 30%, #172231 0%, #0b1018 60%, #06090d 100%); }
  /* égbolt: az éles kép, rajta felül és alul sötétítés (az óra és a választó olvashatóságáért) */
  .sky { position: absolute; left: 0; top: 0; width: 480px; height: 480px; background-image: var(--bg, none); background-size: 480px 480px; pointer-events: none; }
  .sky::after { content: ""; position: absolute; left: 0; top: 0; right: 0; bottom: 0;
    background: linear-gradient(180deg, rgba(6,9,14,.50) 0, rgba(6,9,14,.22) 96px, rgba(6,9,14,.10) 150px, rgba(6,9,14,.16) 400px, rgba(6,9,14,.42) 480px); }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; text-align: inherit; }
  button:disabled { cursor: default; }
  ha-icon { display: inline-grid; place-items: center; line-height: 0; }
  /* ---- üveg: a háttér előre elmosott másolata a csempe saját helyén (--gx / --gy: a _glass() számolja), rajta sötét fátyol ---- */
  .g { position: relative; box-sizing: border-box; border: 1px solid var(--line); background-color: #10151d;
    background-image: linear-gradient(var(--hl, transparent), var(--hl, transparent)), linear-gradient(var(--glass), var(--glass)), var(--bgb, none);
    background-size: auto, auto, 480px 480px; background-position: 0 0, 0 0, var(--gx, 0px) var(--gy, 0px); background-origin: border-box; background-repeat: no-repeat;
     border-color: transparent; border-radius: 20px; box-shadow: var(--d-hl), 0 6px 18px rgba(0,0,0,.22); }
  .un { opacity: .5; }
  /* a közös animációk rétegei (hullám, szikra, gyűrű) – a nu-anim.js NU_FX_CSS-e; a hullám a gomb alakjára vágva */
  ${fx.FX_CSS}
  .rpl, .burst { left: 0; top: 0; right: 0; bottom: 0; }
  /* ---- fejléc: óra + dátum + névnap, jobbra a kinti időjárás ---- */
  .top { position: relative; flex: none; height: 84px; display: flex; align-items: flex-start; justify-content: space-between; padding: 0 2px 0 4px; text-shadow: 0 1px 10px rgba(0,0,0,.55); }
  .tm { display: flex; align-items: baseline; font-size: 66px; font-weight: 200; letter-spacing: -2.5px; line-height: 58px; height: 58px; }
  .tm i { font-style: normal; color: var(--c-accent); margin: 0 1px; position: relative; top: -5px; }
  .tm span { display: inline-block; }
  .dt { margin-top: 9px; font-size: 12px; font-weight: 600; letter-spacing: .13em; text-transform: uppercase; color: rgba(255,255,255,.9); white-space: nowrap; }
  .dt b { font-weight: 600; color: var(--c-accent); }
  .wx { position: relative; display: flex; flex-direction: column; align-items: flex-end; margin: -4px -6px 0 0; padding: 4px 10px 0; border-radius: 20px; overflow: hidden; text-shadow: inherit; }
  .wx .r { display: flex; align-items: center; gap: 6px;  height: 50px; }
  .wx .wi { flex: none; filter: drop-shadow(0 2px 6px rgba(0,0,0,.35)); } .wi svg { width: 100%; height: 100%; display: block; }
  .wx b { font-weight: 200; letter-spacing: -1px; line-height: 1; }
  .wx small { font-weight: 600; letter-spacing: .04em; color: rgba(255,255,255,.9); white-space: nowrap; }
  .wx small i { font-style: normal; font-weight: 500; color: var(--txt-2); margin-left: 6px; }
  /* hosszú dátum- / névnapsornál a dátumsor enged, nem az időjárás (a.dt nem zsugorodik, különben a jobbra igazított felirat balról levágódna: „észben felhős”). A _fitDate() előbb csak az első névnapot hagyja; ha az sem fér el, „…” (.cut csak akkor, mert az overflow a sor lágy szövegárnyékát is levágná) */
  .clk { min-width: 0; }
  .dt.cut { overflow: hidden; text-overflow: ellipsis; }
  .wx { flex: none;  height: 80px; }
  /* ---- oldalak ---- */
  .pages { position: relative; flex: 1; min-height: 0; touch-action: pan-y; }
  .pg { position: absolute; left: 0; top: 0; right: 0; bottom: 0; display: flex; flex-direction: column; gap: 8px; }
  .pg[hidden] { display: none; }
  .ico { position: relative; flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 24px;  background: var(--d-raised); color: rgba(255,255,255,.86); }
  .cap { text-transform: uppercase; white-space: nowrap;  font-size: 11px; font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
  /* kerek gomb (− / +, redőny) és kapszula gomb (porszívó) – a Nappali vékony keretes gombjai */
  .rb { position: relative; flex: none; width: 50px; height: 50px; border-radius: 50%; display: grid; place-items: center; overflow: hidden; --mdc-icon-size: 24px;
    border: 1px solid var(--line-2); transition: transform .12s ease-out, background .2s, opacity .2s; }
  .rb:active:not(:disabled), .btn:active:not(:disabled) { transform: scale(.94);  background: var(--d-pressed); }
  .rb:disabled, .btn:disabled { opacity: .3; }
  .btn { position: relative; height: 48px; min-width: 0; padding: 0 10px; border-radius: 999px; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 6px;
    border: 1px solid var(--line-2); font-size: 14px; font-weight: 500; white-space: nowrap; --mdc-icon-size: 22px; transition: transform .12s ease-out, background .2s, opacity .2s; }
  .btn.pri { font-weight: 600; }
  /* ---- Szoba: balra a redőny (a legtöbbet használt: a legnagyobb felület, három nagy gomb), jobbra a hőmérséklet és a lámpák ---- */
  .pg.szoba { flex-direction: row; }
  .col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  /* redőny: három nagy gomb (Fel / Állj / Le); mellettük a keskeny „ablak” mutatja az állást, és húzással be is állítható */
  .cv2 { flex: none; width: 204px; display: flex; flex-direction: column; gap: 9px; padding: 11px 12px 12px; --fx: var(--c-cover); }
  .cv2 .ln { flex: none; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; height: 20px; padding: 0 3px; }
  .cv2 .ln span { font-size: 13px; white-space: nowrap;  color: #fff; font-weight: 600; }
  .cv2 .bd { flex: 1; min-height: 0; display: flex; gap: 10px; }
  .cv2 .bts { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .cv2 .rb { flex: 1; width: auto; height: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; --mdc-icon-size: 30px;
    font-size: 13px; font-weight: 600; letter-spacing: .02em; }
  /* mozgó redőny – a Nappali szobaablakának jelzése (haz-render-card:.rp-btn.mvu /.mvd /.mv, azonos ütemmel): a menetirány gombja kiemelt és a nyila az irányába úszik, az Állj gomb nem változik */

  .cv2 .rb.mvu ha-icon { animation: arrowNudgeUp 1.1s ease-in-out infinite; }
  .cv2 .rb.mvd ha-icon { animation: arrowNudgeDown 1.1s ease-in-out infinite; }
  @keyframes arrowNudgeUp { 0%, 100% { transform: translateY(4px); opacity: .45; } 50% { transform: translateY(-4px); opacity: 1; } }
  @keyframes arrowNudgeDown { 0%, 100% { transform: translateY(-4px); opacity: .45; } 50% { transform: translateY(4px); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { :host(:not([motion])) .cv2 .rb.mvu ha-icon, :host(:not([motion])) .cv2 .rb.mvd ha-icon { animation: none; } }
  .win { position: relative; flex: none; width: 58px; overflow: hidden; touch-action: none; cursor: ns-resize; background: #0d1219;
     border-radius: 12px; box-shadow: inset 0 0 0 2px rgba(255,255,255,.22), 0 4px 12px rgba(0,0,0,.3); }
  .win .out { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background-image: var(--bg, none); background-size: auto 100%; background-position: 50% 0; }
  .win .out::after { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: rgba(255,255,255,.34); }
  .win .shd { position: absolute; left: 2px; right: 2px; top: 2px; bottom: 2px; transform: translateY(-100%); transition: transform .6s cubic-bezier(.2,.8,.3,1);
    background: repeating-linear-gradient(180deg, #c3c9d1 0, #d3d8de 2px, #c0c6ce 10px, #8d96a2 11px, #8d96a2 12px); box-shadow: 0 6px 12px rgba(0,0,0,.4); }
  .win .shd::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: #7f8894; border-top: 1px solid rgba(255,255,255,.35); }
  .win .shd::before { content: ""; position: absolute; z-index: 1; left: 50%; bottom: 4px; width: 22px; height: 4px; margin-left: -11px; border-radius: 2px; background: rgba(255,255,255,.8); }
  .win.drag .shd { transition: none; }
  /* a kért cél szaggatott vonala – húzáskor az ujjal megy, a redőny-rajz (.shd) a valódi helyén marad és onnan indul felé; amíg a redőny tart valahová, a vonal ott áll */
  .win .tgl { position: absolute; z-index: 2; left: 3px; right: 3px; top: calc((100 - var(--tg, 0) * .94) * 1%); height: 0; border-top: 2px dashed rgba(255,255,255,.9);
    opacity: 0; transition: opacity .25s, top .25s; pointer-events: none; }
  .win.goal .tgl { opacity: 1; }
  .win.drag .tgl { transition: opacity .25s; }
  .cv2.mov .win .shd { transition: none; } /* menet közben a mozgásmodell lépteti képkockánként */
  .win .box { position: absolute; left: 0; right: 0; top: 0; height: 12px; background: #9aa3ae; box-shadow: inset 0 -1px 0 rgba(0,0,0,.25), inset 0 0 0 2px rgba(255,255,255,.34); border-radius: 14px 14px 0 0; }
  /* hőmérséklet */
  .cl { flex: none; padding: 10px 12px 12px 14px; display: flex; flex-direction: column; gap: 8px; }
  .cl .r1 { display: flex; align-items: flex-start; gap: 8px; }
  .cl .cv { flex: 1; min-width: 0; }
  .cl .big { font-size: 42px; font-weight: 200; letter-spacing: -1.5px; line-height: 42px; white-space: nowrap; }
  .cl .big small { font-size: 24px; font-weight: 300; letter-spacing: -.5px; } .cl .big sup { font-size: 20px; font-weight: 300; vertical-align: top; position: relative; top: -7px; margin-left: 1px; }
  .cl .big span { display: inline-block; }
  .cl .st { margin-top: 1px; font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  color: var(--d-t2); }
  .cl .sd { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
  .cl .ico { width: 36px; height: 36px; --mdc-icon-size: 20px; }
  .cl .hum { display: flex; align-items: center; gap: 1px; font-size: 12.5px; font-weight: 500; color: var(--c-hum); --mdc-icon-size: 13px; white-space: nowrap; }
  .cl .hum[hidden] { display: none; }
  .cl .stp { display: flex; align-items: center;  height: 48px; gap: 0; padding: 4px; box-sizing: border-box; border-radius: 26px; background: rgba(255,255,255,.07); }
  .cl .stp .rb {  width: 62px; height: 100%; border-radius: 22px; }
  .cl .tg { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; }
  .cl .tg b { line-height: 1; display: inline-block; }
  .cl .tg.pend b {  color: #fff; }
  .cl.heat { --fx: var(--c-heat);  --hl: rgba(var(--d-heat), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-heat), .45), 0 6px 18px rgba(0,0,0,.22); }
  .cl.cool { --fx: var(--c-cool); }

  /* éjszakai mód – kékes szürke, mint a main-dashboardon */
  /* lámpák: EGY csempe, benne soronként egy kapcsoló (teljes szélességben koppintható), a sorok között vékony elválasztó több lámpa ne külön csempe legyen); minden sorban ugyanott az ikon és a felirat */
  .lts { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  .lt { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; gap: 12px; padding: 0 14px; overflow: hidden; --fx: var(--c-light); transition: background .25s; }
  .lt + .lt { border-top: 1px solid var(--line-2);  border-top-color: var(--d-line); }
  .lt .ico { width: 34px; height: 34px; --mdc-icon-size: 20px; transition: background .25s, color .25s, box-shadow .25s; }
  .lts.n3 .lt .ico { width: 28px; height: 28px; --mdc-icon-size: 18px; } .lts.n3 .lt b { font-size: 14px; line-height: 16px; } .lts.n3 .lt small { line-height: 14px; } /* 3+ lámpa: alacsonyabb sorok */
  /* név, alatta az állapot: a hosszabb „Be · Esti fény” sem szorítja ki a nevet */
  .lt .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .lt b { font-size: 15px; line-height: 18px; font-weight: 600; letter-spacing: .1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lt small { font-size: 12.5px; line-height: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lt.on {  background: rgba(var(--d-light), .13); }
  .lt.on .ico {  background: rgba(var(--d-light), .24); color: rgb(var(--d-light)); box-shadow: inset 0 0 0 1px rgba(var(--d-light), .55); }
  .lt.on small { font-weight: 600; }
  .lt small i { font-style: normal; color: var(--c-mood); font-weight: 600; }
  /* esti fény: vékony gyűrű az ikon köre körül, kis hézaggal (a Nappali szobaablakának jelölése) */
  .lt .ico::after { content: ""; position: absolute; left: -5px; top: -5px; right: -5px; bottom: -5px; border-radius: 50%; border: 2px solid transparent; pointer-events: none; transition: border-color .25s; }
  .lt .ico.amb-off::after { border-color: rgba(154,163,173,.45); }
  .lt .ico.amb::after { border-color: var(--c-mood); box-shadow: 0 0 8px rgba(var(--rgb-mood), .55); }
  .lt.md { -webkit-touch-callout: none; }
  /* az esti fény módjának gombja a sor végén – halvány kitöltés, égő esti fénynél borostyán ikon */
  .lt .mdb { position: relative; flex: none; display: grid; place-items: center; width: 38px; height: 38px; margin-right: -6px; border-radius: 50%; overflow: hidden;
    background: rgba(255,255,255,.08); color: var(--d-t2); --mdc-icon-size: 19px; transition: background .25s, color .25s, transform .12s; }
  .lt .mdb[hidden] { display: none; }
  .lt .mdb:active, .lt .mdb.open { transform: scale(.92); }
  .lt .mdb.on { color: var(--c-mood); background: rgba(var(--rgb-mood), .16); }
  .lts.n3 .lt .mdb { width: 30px; height: 30px; --mdc-icon-size: 16px; }
  /* ---- alsó választó: a Nappali csúszó üveglencséje (nu-anim lens) ---- */
  .seg { position: relative; flex: none; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; padding: 4px; border-radius: 999px; }
  .seg button { position: relative; z-index: 1; height: 40px; min-width: 0; border-radius: 999px; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 6px;
    font-size: 13.5px; font-weight: 600; white-space: nowrap; --mdc-icon-size: 20px; transition: color .25s, transform .12s;  color: var(--d-t2); }
  .seg button:active { transform: scale(.95); }
  .seg button.on {  color: #fff; }
  .seg .ind { position: absolute; z-index: 0; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px - (var(--n) - 1) * 4px) / var(--n)); transform: translateX(calc(var(--i) * (100% + 4px)));
    border-radius: 999px; overflow: hidden; pointer-events: none;
     background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
  .seg .ind.off { opacity: 0; }
  .seg .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
     background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
  /* lejjebb és nagyobb – az alsó margó 16 → 8 px, a sáv 50 → 58 px (a gombok 40 → 50 px); az oldalak helye nem változott */
  .dock { height: 58px; }
  .dock button { height: 50px; font-size: 15.5px; gap: 7px; --mdc-icon-size: 23px; }
  /* ---- Porszívó ---- */
  .vc { flex: none; padding: 11px 14px 12px 16px; display: flex; flex-direction: column; gap: 11px; --fx: var(--c-ok); }
  .hd { display: flex; align-items: center; gap: 12px; }
  .hd .nm { flex: 1; min-width: 0; } .hd .nm b { display: block; font-size: 17px; font-weight: 600; line-height: 1.2; } .hd .nm small { display: block; margin-top: 2px; font-size: 13px; }
  .hd .hero { font-size: 36px; font-weight: 200; letter-spacing: -.5px; line-height: 1; white-space: nowrap; } .hd .hero u { text-decoration: none; margin-left: 3px; font-size: 14px; font-weight: 400; }
  .vc .ico { width: 48px; height: 48px; --mdc-icon-size: 26px; }
  .vc.v-run .nm small, .vc.v-ret .nm small { color: var(--c-ok); }
  .vc.v-pause .nm small { color: var(--c-warn); }
  .vc.v-err { --hl: rgba(var(--rgb-crit), .14); --fx: var(--c-crit); }
  .vc.v-err .nm small { color: #f59a8f; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* hibasor – a Nappali Eszközök oldalának szövegével és jelölésével (house-device-card .al); hiba alatt az adatsor helyén áll */
  .al { flex: 1; min-height: 0; display: flex; align-items: center; gap: 10px; padding: 0 14px; font-size: 14px; line-height: 1.3; color: var(--txt-2); --hl: rgba(var(--rgb-crit), .12); --mdc-icon-size: 24px; }
  .al[hidden], .sts[hidden] { display: none; }
  .al ha-icon { flex: none; color: var(--c-crit); } .al b { color: #fff; font-weight: 500; }
  /* hibajelzés az alsó választón: a Porszívó gombja piros, pöttyel – a Szoba oldalról is látszik, hogy a robot segítséget kér */
  .dock button.al::after { content: ""; position: absolute; top: 7px; right: 14px; width: 9px; height: 9px; border-radius: 50%; background: var(--c-crit); box-shadow: 0 0 8px rgba(var(--rgb-crit), .8); }
  .ctl { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
  .fan { flex: none; padding: 8px 12px 10px; }
  .fan .cap { display: block; margin: 0 0 6px 6px; line-height: 13px; }
  .fan .seg {  background: rgba(255,255,255,.07); box-shadow: none; }
  .fan .seg button { font-weight: 500; font-size: 14px; }
  .sts { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); align-items: center; padding: 0 6px; }
  /* a cellák tartalma soha nem érhet rá az elválasztóra vagy a csempe szélére: a felirat levágódik (…), a sorok fix magasságúak */
  .sts > div { min-width: 0; padding: 0 4px 0 12px; overflow: hidden; } .sts > div + div { border-left: 1px solid var(--line);  border-left-color: var(--d-line); }
  .sts .cap { display: block; line-height: 13px; overflow: hidden; text-overflow: ellipsis; }
  .sts b { display: block; margin-top: 3px; line-height: 23px; font-size: 19px; font-weight: 300; white-space: nowrap; } .sts b u { text-decoration: none; margin-left: 3px; font-size: 12px; font-weight: 400; }
  /* ---- Időjárás ---- */
  .wst { flex: none; height: 58px; }
  /* órás sáv: minden sor fix magasságú (13 + 26 + 17 + 13 px), így a csempén belül marad – a csapadék-% sem lóghat ki */
  .wh { flex: none; height: 90px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); align-items: center; padding: 0 6px; overflow: hidden; }
  .wh div { display: flex; flex-direction: column; align-items: center; font-size: 11.5px; line-height: 13px; color: var(--txt-2); }
  .wh .wi { width: 26px; height: 26px; margin: 1px 0; } .wh b { font-size: 14px; line-height: 17px; font-weight: 600; color: #f2f4f7; }
  .wh small { font-size: 10.5px; font-weight: 600; color: var(--c-hum); height: 13px; line-height: 13px; }
  /* a napok sorai egyenlően osztoznak a maradék helyen (rács) – a csempe aljából semmi nem lóghat ki */
  .wd { flex: 1; min-height: 0; display: grid; grid-auto-rows: minmax(0, 1fr); padding: 3px 16px; overflow: hidden; }
  .wd .d { display: flex; align-items: center; gap: 10px; min-height: 0; font-size: 14px; line-height: 1; }
  .wd .d + .d { border-top: 1px solid rgba(255,255,255,.06);  border-top-color: rgba(255,255,255,.05); }
  .wd .dn { width: 74px; font-weight: 600; white-space: nowrap; } .wd .wi { width: 24px; height: 24px; flex: none; } .wd .pr { width: 50px; font-size: 11.5px; font-weight: 600; color: var(--c-hum); white-space: nowrap; }
  .wd .lo, .wd .hi { width: 32px; text-align: right; font-weight: 600; } .wd .lo { color: var(--txt-2); font-weight: 500; }
  .wd .tb { position: relative; flex: 1; height: 6px; border-radius: 3px;  background: var(--d-track); }
  .wd .tb i { position: absolute; top: 0; bottom: 0; left: var(--a); right: var(--b); border-radius: 3px; background: linear-gradient(90deg, var(--ca), var(--cb)); }
  .none { margin: auto; font-size: 13px; color: var(--txt-3); }
  /* ---- felugró üzenet ---- */
  .toast { position: absolute; z-index: 5; left: 50%; bottom: 78px; transform: translate(-50%, 8px); padding: 10px 18px; border-radius: 999px;
    font-size: 14px; font-weight: 500; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity .2s, transform .2s;  border: 0; background: var(--d-pop-bg); box-shadow: 0 8px 24px rgba(0,0,0,.35); }
  .toast.on { opacity: 1; transform: translate(-50%, 0); }
  /* kinézet keret nélküli, halványan kitöltött blokkok; Solar ikonok (ikonbőr); vonal / gyűrű csak annak, ami megy; semleges fehér lencse a választókon; a −/+ egy kapszulában „cél” felirattal; a fejléc időjárása állapotszöveg nélkül, a hőfok mellett a ↑ / ↓ egymás alatt */
  :host { ${DESIGN_TOKENS_CSS} --fx: rgba(255,255,255,.9); }
  ${iconOnCss(`:is(.lt.on .ico, .cl.heat .ico, .cl.cool .ico, .vc.v-run .ico, .vc.v-ret .ico, .seg button.on, .cv2 .rb.mvu, .cv2 .rb.mvd)`)}
  .rb, .btn { border-color: transparent; background: var(--d-raised); }
  /* redőny: nagy kitöltött gombok; végálláson csak a nyíl és a felirat halvány (a gomb nem); mozgás közben a menetirány gombja gyűrűt kap */
  .cv2 .ln b { font-size: 11px; font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); }
  .cv2 .rb { border-color: transparent; background: var(--d-raised); border-radius: 18px; }
  .cv2 .rb span { color: rgba(255,255,255,.86); }
  .cv2 .rb:disabled { opacity: 1; } .cv2 .rb:disabled ha-icon, .cv2 .rb:disabled span { opacity: .3; }
  .cv2 .rb.mvu, .cv2 .rb.mvd { background: rgba(var(--d-cover), .16); box-shadow: inset 0 0 0 1px rgba(var(--d-cover), .55); }
  /* hőmérséklet: fűtésnél / hűtésnél halvány színes kitöltés és belső gyűrű (nem keret); a cél −/+ egy kapszulában, alatta „CÉL” */
  .cl.cool { --hl: rgba(var(--d-cool), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-cool), .45), 0 6px 18px rgba(0,0,0,.22); }
  .cl .tg b { font-size: 24px; font-weight: 400; letter-spacing: 0; } /* a „Cél” felirat lekerült, a szám nagyobb (19 → 24 px) és vékonyabb */
  /* a függő célérték nem arany (a main-en sincs ilyen jelzés); a változás irányát a gördülés + a rövid meleg / hideg szín mutatja */
  /* lámpák: égőnél halvány borostyán kitöltés, az ikonkör belső gyűrűvel és telt ikonnal (a ragyogás helyett) */
  .lt small { color: var(--d-t2); }
  .lt.on small { color: rgb(var(--d-light)); }
  /* alsó választó és szívóerő: semleges fehér lencse (a kiválasztott szöveg fehér, nem arany) */

  /* porszívó: az elsődleges gomb a robot (pára) színével, gyűrűvel; állapotok kitöltéssel, hiba belső gyűrűvel */
  .btn.pri { background: rgba(var(--d-hum), .18); box-shadow: inset 0 0 0 1px rgba(var(--d-hum), .5); color: #fff; }
  .btn:disabled { opacity: 1; } .btn:disabled > * { opacity: .32; }
  .vc.v-err, .al { box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .5), 0 6px 18px rgba(0,0,0,.22); }
  .sts b u, .hd .hero u, .hd .nm small { color: var(--d-t2); }

  /* fejléc időjárása: a régi elrendezés marad, pár pixellel nagyobban */
  .wx .wi { width: 50px; height: 50px; }
  .wx b { font-size: 42px; }
  .wx small { margin-top: 4px; font-size: 13px; }
  /* (v6): ébredéskor a friss állapot animáció nélkül áll be (lásd _wake) */
  .root.snap *, .root.snap *::before, .root.snap *::after { transition: none !important; animation: none !important; }
`;

export class HouseRoomPanelView extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("house-room-panel: nincs beállítás");
    const c = { ...DEF, ...config };
    c.vacuum = config.vacuum === null || config.vacuum === false ? null : { ...DEF.vacuum, ...(config.vacuum || {}) };
    c.lights = (c.lights || []).map((l) => (typeof l === "string" ? { entity: l, name: l } : l));
    c.demand ||= `sensor.room_demand_${c.room}`;
    if (c.cover) c.cover_moving ||= c.cover.replace(/^cover\./, "sensor.") + "_moving";
    this._c = c;
    // a konfig minden entitása eleve függőség (_render) – ha a rajzolás egy része hibára fut, a többi entitás változása is újrarajzol
    this._ids = [c.weather, c.outdoor_temp, c.sun, c.central, c.hvac_mode, c.demand, c.climate, c.temp, c.humidity, c.radiator, c.cover, c.cover_moving, ...[].concat(c.ac || []),
      ...c.lights.flatMap((l) => [l.entity, l.mood]), ...(c.vacuum ? [c.vacuum.entity, c.vacuum.battery, ...(c.vacuum.stats || []).map((x) => x[0])] : [])].filter(Boolean);
    this._pages = ["szoba", c.weather && "idojaras", c.vacuum && "porszivo"].filter(Boolean); // az Időjárás a Porszívó előtt van
    this._page = this._pages[0];
    this._was = {}; this._optimistic = {}; this._at = 0; this._targetValue = null; this._weatherIconKey = this._forecastSig = this._skyName = null; this._coverPos = null;
    this._wxText = null; // az új felépítés után a dátumsor az első időjárás-felirathoz is igazodjon
    traceOn(c.room, c.debug);
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this._build();
  }

  set hass(h) {
    const old = this._hass;
    setErrorReportHass(h); // hibajelzés a HA-ba
    this._raw = h; // a HA eredeti hass-a (hívásokhoz); a this._hass-ban az ébredéskor REST-en lekért frissebb állapotok felülírják a régieket
    this._hass = this._merge(h);
    keepConnectionWhenHidden(this, h); // csak ha még nincs kikapcsolva (utána a hass.suspendWhenHidden false, nem fut újra)
    this._watchConnection(h);
    if (deepTrace()) this._sockWatch(h); // nyomkövetés: csak gyűjtővel vagy ?trace-szel (minden ws-üzenetre futna)
    if (document.hidden) this._hiddenHass = (this._hiddenHass || 0) + 1;
    else if (this._tickAt && Date.now() - this._tickAt > 2500) this._wake("hass"); // a lap állt (befagyott), és ez az első jel róla
    if (!this.shadowRoot || !this._c) return;
    if (!this._weatherSubs && this.isConnected) this._subscribeWeather();
    if (this._c.debug && !this._dbg && this.isConnected) { // egyszer: a panel böngészőjének adatai a HA naplójába
      this._dbg = true;
      const m = (q) => { try { return matchMedia(q).matches; } catch (e) { return "?"; } };
      trace("betöltés", `v${VERSION} | ${navigator.userAgent} | nézet ${innerWidth}×${innerHeight} dpr ${devicePixelRatio} | rejtve: ${document.hidden} | csökkentett mozgás: ${m("(prefers-reduced-motion: reduce)")} | motion: ${this._c.motion} | entitások: ${Object.keys(h.states).length} | suspendWhenHidden: ${h.suspendWhenHidden} | lap kora: ${Math.round(performance.now())} ms`);
      traceFlush(5000);
    }
    if (old && this._deps && this._watchUntil && deepTrace() && !document.hidden && Date.now() < this._watchUntil) this._traceHass(old, this._hass);
    if (old && this._deps && !hassChanged(this._deps, old, this._hass) && Date.now() - (this._at || 0) < 20000) return;
    this._render();
  }

  connectedCallback() {
    installGlobalErrorReport(); // a csomag el nem kapott hibái a HA-ba mennek (common/error-report.js)
    if (!VIEWS.includes(this)) VIEWS.push(this);
    // a nézetet az új kártyapéldány vette át (a HA újraépítette a kártyát) – minden fut tovább, csak a méret igazodik
    if (this._live) { clearTimeout(this._downTimer); this._downTimer = 0; this._fitHeight(); this._fit(); return; }
    this._live = true;
    loadFonts();
    document.fonts?.load?.('600 12px "Inter"').then(() => this._fitDate(), () => {}); // az Inter betöltése után a dátumsor újra igazodik
    const force = this._c?.motion === "always";
    fx.ANIMATION_SETTINGS.force = force; this.toggleAttribute("motion", force);
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
    this._onResize = () => this._fitHeight();
    addEventListener("resize", this._onResize);
    this._fitHeight();
    this._tick = setInterval(() => this._onTick(), 1000);
    this._tickAt = Date.now();
    this._onVis = (ev) => (document.hidden ? this._onHidden() : this._wake("látható", ev));
    document.addEventListener("visibilitychange", this._onVis);
    this._onResume = (ev) => { trace("resume"); this._wake("resume", ev); };
    document.addEventListener("resume", this._onResume);
    this._onPageShow = (ev) => { if (ev.persisted) { trace("pageshow", "tárolt lap"); this._wake("pageshow", ev); } };
    addEventListener("pageshow", this._onPageShow);
    blockFreezeSuspend(() => VIEWS.find((v) => v._live)?._raw, (blocked) => trace("freeze", blocked ? "megállítva" : "átengedve"));
    if (this._c?.audio_keepalive) this._audioKeepAlive();
    if (this._hass && !this._weatherSubs) this._subscribeWeather();
    this._watchConnection(this._raw);
    if (this._c?.sky && !this._mf) this._loadSky();
    keepConnectionWhenHidden(this, this._raw);
  }
  // a nézet kikerült a lapról: ha 8 mp-en belül egy új kártyapéldány átveszi (a HA újraépítette a kártyát), semmi nem áll le
  disconnectedCallback() {
    this._dragEnd?.();
    clearTimeout(this._downTimer);
    this._downTimer = setTimeout(() => this._teardown(), 8000);
  }
  _teardown() {
    if (this.isConnected) return;
    this._live = false; this._downTimer = 0;
    this._cmOff?.(); this._cmOff = null; // redőny-mozgás feliratkozás
    const i = VIEWS.indexOf(this); if (i >= 0) VIEWS.splice(i, 1);
    this._ro?.disconnect();
    removeEventListener("resize", this._onResize);
    removeEventListener("pageshow", this._onPageShow);
    clearInterval(this._tick);
    document.removeEventListener("visibilitychange", this._onVis);
    document.removeEventListener("resume", this._onResume);
    clearTimeout(this._idleTimer); clearTimeout(this._snapTimer); clearTimeout(this._winTimer); clearTimeout(this._pingTimer); clearTimeout(this._restTimer);
    if (this._snapping) { this._snapping = false; fx.ANIMATION_SETTINGS.off = this._animOff; }
    clearTimeout(this._weatherFetchTimer); clearTimeout(this._coverTimer); clearTimeout(this._skyRetry);
    if (!this._mf?.files) this._mf = null; // visszacsatoláskor újra próbálja (a {} igaznak számított, ezért sosem töltötte újra)
    for (const p of this._weatherSubs || []) p.then((u) => u?.()).catch(() => {});
    this._weatherSubs = null;
    this._unwatchConnection();
  }

  // ---- felépítés (egyszer); az állapotot a _render() írja bele ----
  _build() {
    const c = this._c, sr = this.shadowRoot;
    // az esti fény módjának gombja a sor végén (a lista a controls.js _pickMood-ja); rejtve, amíg a fénynek nincs módlistája
    const lights = c.lights.map((l, i) => `<button class="lt${l.mood ? " md" : ""}" data-lt="${i}"><span class="ico">${ic(l.icon || "mdi:lightbulb-outline")}</span><span class="tx"><b>${esc(l.name)}</b><small>–</small></span>` +
      `${l.mood ? `<span class="mdb" data-mdsel="${i}" role="button" aria-label="Esti fény módja" hidden>${ic("mdi:creation-outline")}</span>` : ""}</button>`).join("");
    const roomPage = `<section class="pg szoba" data-pg="szoba">
      ${c.cover ? `<div class="g cv2"><div class="ln"><b>Redőny</b><span>–</span></div>
        <div class="bd"><div class="bts"><button class="rb" data-cv="open_cover">${ic("mdi:arrow-up")}<span>Fel</span></button><button class="rb" data-cv="stop_cover">${ic("mdi:stop")}<span>Állj</span></button><button class="rb" data-cv="close_cover">${ic("mdi:arrow-down")}<span>Le</span></button></div>
        <div class="win" role="slider" aria-label="Redőny állása"><div class="out"></div><div class="shd"></div><div class="tgl"></div><div class="box"></div></div></div></div>` : ""}
      <div class="col">
      ${c.climate ? `<div class="g cl"><div class="r1"><div class="cv"><div class="big"><span class="n">–</span></div><div class="st">–</div></div>
          <div class="sd"><span class="ico">${ic("mdi:radiator")}</span><div class="hum" hidden>${ic("mdi:water")}<span></span></div></div></div>
        <div class="stp"><button class="rb" data-td="-1" aria-label="Hidegebb">${ic("mdi:minus")}</button><div class="tg" aria-label="Célhőfok"><b>–</b></div><button class="rb" data-td="1" aria-label="Melegebb">${ic("mdi:plus")}</button></div></div>` : ""}
      ${lights ? `<div class="g lts${c.lights.length > 2 ? " n3" : ""}">${lights}</div>` : ""}
      </div>
    </section>`;
    const v = c.vacuum;
    const vacuumPage = v ? `<section class="pg" data-pg="porszivo" hidden>
      <div class="g vc"><div class="hd"><span class="ico">${ic("mdi:robot-vacuum")}</span><div class="nm"><b>${esc(v.name)}</b><small>–</small></div><div class="hero"><span>–</span><u>%</u></div></div>
        <div class="ctl"><button class="btn pri" data-va="go">${ic("mdi:play")}<span>Takarítás</span></button><button class="btn" data-va="pause">${ic("mdi:pause")}<span>Szünet</span></button><button class="btn" data-va="home">${ic("mdi:home-import-outline")}<span>Haza</span></button></div></div>
      ${v.speeds?.length ? `<div class="g fan"><div class="cap">Szívóerő</div><div class="seg" style="--n:${v.speeds.length};--i:0" data-i="-1"><span class="ind off"><span class="sh"></span></span>${v.speeds.map(([k, t]) => `<button data-fan="${esc(k)}"><span>${esc(t)}</span></button>`).join("")}</div></div>` : ""}
      <div class="g al" hidden>${ic("mdi:alert-circle-outline")}<span></span></div>
      ${v.stats?.length ? `<div class="g sts">${v.stats.map(([e, t, u]) => `<div data-stat="${esc(e)}"><span class="cap">${esc(t)}</span><b><span>–</span><u>${esc(u || "")}</u></b></div>`).join("")}</div>` : ""}
    </section>` : "";
    const weatherPage = c.weather ? `<section class="pg" data-pg="idojaras" hidden>
      <div class="g sts wst"><div><span class="cap">Csapadék</span><b class="pr">–</b></div><div><span class="cap">Szél</span><b class="wd2">–</b></div><div><span class="cap">Pára</span><b class="hu">–</b></div><div><span class="cap sl">Napnyugta</span><b class="sn">–</b></div></div>
      <div class="g wh"></div><div class="g wd"></div>
    </section>` : "";
    const DOCK = { szoba: ["mdi:sofa-single-outline", "Szoba"], porszivo: ["mdi:robot-vacuum", "Porszívó"], idojaras: ["mdi:weather-partly-cloudy", "Időjárás"] };
    sr.innerHTML = `<style>${CSS}</style>
      <div class="root"><div class="sky"></div>
        <header class="top"><div class="clk"><div class="tm"><span class="hh"></span><i>:</i><span class="mi"></span></div><div class="dt"></div></div>
          ${c.weather ? `<button class="wx" aria-label="Időjárás"><span class="r"><span class="wi"></span><b>–</b></span><small></small></button>` : ""}</header>
        <main class="pages">${roomPage}${vacuumPage}${weatherPage}</main>
        ${this._pages.length > 1 ? `<nav class="g seg dock" style="--n:${this._pages.length};--i:0"><span class="ind"><span class="sh"></span></span>${this._pages.map((p) => `<button data-pg="${p}">${ic(DOCK[p][0])}<span>${DOCK[p][1]}</span></button>`).join("")}</nav>` : ""}
        <div class="toast"></div></div>`;
    this._clockKey = null;
    this._bind();
    this._clock();
    this._show(this._page, true);
    if (this._hass) this._render();
    if (c.sky && this.isConnected && !this._mf) this._loadSky();
    requestAnimationFrame(() => { this._fit(); this._glass(); }); // induláskor nincs beúszás (az adat azonnal látszik); lapváltáskor van (_enter)
  }

  // ---- állapot → felület; az előző állapothoz mért változás indítja az animációkat ----
  // A rajzolás részei egymástól függetlenek – egy rész hibája nem állítja meg a többit (különben pl. a klíma-rész hibája után a redőny, a
  // porszívó és a további függőségek kimaradnának); hibánként egyszer kerül a konzolra és a nyomkövetésbe
  _safe(name, fn) {
    try { fn(); } catch (e) {
      const k = `${name}: ${e?.message || e}`;
      if ((this._errSeen ||= new Set()).has(k)) return;
      this._errSeen.add(k); console.error("house-room-panel", k, e); trace("hiba", k);
      setErrorReportHass(this._raw || this._hass); reportError("room-panel", name, e); // a hibák a HA-ba is eljutnak (common/error-report.js)
    }
  }

  _render() {
    const sr = this.shadowRoot, c = this._c;
    if (!sr || !this._hass) return;
    this._deps = new Set(this._ids);
    // first: az előző állapothoz mért animációk nélkül – az első rajz, a rejtett lap (alvó kijelzőn a változás ébredéskor ne animáljon) és az ébredés utáni beállás
    const h = trackStates(this._hass, this._deps), st = (e) => (e ? h.states[e] : undefined), was = this._was, first = !this._at || document.hidden || !!this._snapping;
    this._at = Date.now();
    st(c.weather); st(c.sun); st(c.outdoor_temp);

    // lámpák; az esti fény a lámpa ikonja körüli gyűrű (hosszú nyomásra kapcsol)
    this._safe("lámpák", () => sr.querySelectorAll("[data-lt]").forEach((el) => {
      const i = el.dataset.lt, l = c.lights[+i], s = st(l.entity), un = UN(s), on = !un && this._getOptimistic(`l${i}`, s.state === "on");
      const m = l.mood ? st(l.mood) : null, hasM = !!m && m.state !== "unavailable", mon = hasM && this._getOptimistic(`m${i}`, m.state === "on");
      const ico = el.querySelector(".ico"), icon = ico.querySelector("ha-icon");
      el.classList.toggle("on", on); el.classList.toggle("un", un); el.disabled = un;
      icon.setAttribute("icon", on ? l.icon_on || l.icon || "mdi:lightbulb-on" : l.icon || "mdi:lightbulb-outline");
      ico.classList.toggle("amb", mon); ico.classList.toggle("amb-off", hasM && !mon);
      // ha a mód ismert, az „Esti fény” helyén a mód neve (lámpa ki → „Buli”, lámpa be → „Be · Buli”; a borostyán szín jelzi, hogy az esti fényé –
      // mint a ház szobaablakában); a módgomb égő esti fénynél borostyán
      const fxn = mon && moodEffect(m), fxt = fxn ? esc(moodEffectLabel(fxn)) : "", mb = el.querySelector(".mdb");
      if (mb) { mb.hidden = !moodHasEffects(m); mb.classList.toggle("on", mon); }
      setHtml(el.querySelector("small"), un ? "Nem elérhető" : mon ? (on ? `Be · <i>${fxt || "Esti fény"}</i>` : `<i>${fxt || "Esti fény"}</i>`) : on ? "Be" : "Ki");
      if (!first && !un) {
        if (was[`l${i}`] != null && was[`l${i}`] !== on) { if (on) fx.tileOn(el, ico, icon, false); else fx.tileOff(icon, false); }
        if (was[`m${i}`] != null && was[`m${i}`] !== mon) { // az esti fény gyűrűje: bekapcsoláskor borostyán gyűrű fut ki, az ikon megrezzen
          if (mon) { fx.burst(ico, 1.9); const r = ico.lastElementChild; if (r?.classList.contains("burst")) r.style.borderColor = "var(--c-mood)"; }
          fx.pop(ico);
        }
      }
      was[`l${i}`] = on; was[`m${i}`] = mon;
    }));

    // hőmérséklet: mért érték, pára, cél, és hogy most mi fűt / hűt (a központi fűtéslogika szerint)
    const cl = sr.querySelector(".cl");
    if (cl) this._safe("klíma", () => {
      const s = st(c.climate), a = s?.attributes || {}, un = UN(s), ts = st(c.temp);
      const cur = !UN(ts) && isFinite(+ts.state) ? +ts.state : a.current_temperature, big = cl.querySelector(".big");
      if (cur !== was.cur) {
        const [ci, cf] = num(cur, 1).split(",");
        big.innerHTML = cur == null ? `<span class="n">–</span>` : `<span class="n">${ci}</span><small>,${cf ?? "0"}</small><sup>°</sup>`;
        if (!first && was.cur != null && cur != null) fx.roll(big.querySelector(".n"), cur - was.cur);
        was.cur = cur;
      }
      const hs = st(c.humidity), hum = cl.querySelector(".hum");
      hum.hidden = UN(hs); if (!UN(hs)) hum.querySelector("span").textContent = `${Math.round(+hs.state)} %`;
      if (this._pend != null && (a.temperature === this._pend || Date.now() - this._pendAt > 8000)) this._pend = null;
      this._target(un ? null : this._pend ?? a.temperature, this._pend != null);
      const r = this._thermostatRange(), tv = this._pend ?? a.temperature;
      cl.querySelector('[data-td="-1"]').disabled = un || (r && tv <= r.min); cl.querySelector('[data-td="1"]').disabled = un || (r && tv >= r.max);
      const hv = roomHvac(c, h), demand = st(c.demand), demandState = demand?.state, demandAttrs = demand?.attributes || {}, rad = st(c.radiator)?.state === "on";
      let cls = "", icon = "mdi:radiator", txt = "Fűtés · most nem megy";
      if (un) { cls = "un"; txt = "A termosztát nem elérhető"; icon = "mdi:thermostat"; }
      else if (hv === "heat") { cls = "heat"; txt = rad ? "A radiátor fűt" : "A klíma fűt"; icon = rad ? "mdi:radiator" : "mdi:heat-pump"; }
      else if (hv === "cool") { cls = "cool"; txt = "A klíma hűt"; icon = "mdi:snowflake"; }
      else if (demandState === "ablak_nyitva" || demandAttrs.ablak_nyitva === true) { cls = "warn"; txt = "Ablak nyitva · a fűtés áll"; icon = "mdi:window-open-variant"; }
      else if (s.state === "off" || demandState === "ki") { txt = "Fűtés kikapcsolva"; icon = "mdi:radiator-off"; }
      else if (demandState === "hutes_igeny") { cls = "askc"; txt = "Hűtést kér"; icon = "mdi:snowflake"; }
      else if (demandState === "futes_igeny" || demandState === "rasegites_kell") { cls = "ask"; txt = demandState === "rasegites_kell" ? "Rásegítést kér" : "Fűtést kér"; }
      else if (demandState === "fa_futi") { cls = "heat"; txt = "A vegyes kazán fűt"; icon = "mdi:fire"; }
      // éjszakai mód: a szoba célját az éjszakai határ fogja vissza (az igény-szenzor „ejszakai” / „cel” attribútuma)
      else if (demandAttrs.ejszakai === true) { cls = "night"; txt = `Éjszakai mód · ${num(demandAttrs.cel, 1)}° alatt fűt`; icon = "mdi:weather-night"; }
      else if (st(c.hvac_mode)?.state === "Hűtés") { txt = "Hűtés · most nem megy"; icon = "mdi:snowflake"; }
      else if (st(c.hvac_mode)?.state === "Kikapcsolva") { txt = "A ház fűtése kikapcsolva"; icon = "mdi:radiator-off"; }
      else if (a.temperature != null && cur != null && cur >= a.temperature) txt = "Meleg van · a fűtés pihen";
      cl.className = `g cl ${cls}`;
      const sico = cl.querySelector(".ico"), si = sico.querySelector("ha-icon");
      si.setAttribute("icon", icon); cl.querySelector(".st").textContent = txt;
      if (!first && was.hv !== undefined && was.hv !== hv) { if (hv) fx.tileOn(cl, sico, si, false); else fx.tileOff(si, false); }
      was.hv = hv;
    });

    // redőny
    const cv = sr.querySelector(".cv2");
    if (cv) this._safe("redőny", () => {
      const s = st(c.cover), un = UN(s), p0 = s?.attributes.current_position;
      // Az állás a közös mozgásmodellből (common/cover-motion.js) jön – a parancskor nem ugrik a célra, menet közben a _coverFrame lépteti
      const cm = coverMotion(); cm.ingest(this._hass, [c.cover]);
      const mp = cm.pos(c.cover), pos = typeof p0 === "number" ? Math.round(typeof mp === "number" ? mp : p0) : s?.state === "closed" ? 0 : s?.state === "open" ? 100 : null;
      this._cmMoving = !un && cm.moving(c.cover); // a képkocka-figyelő a megálláskor újrarajzol (_coverLive)
      if (this._cmMoving) this._coverLive();
      const dir = un ? "" : this._coverDirection(s, pos, st), mov = !!dir;
      if (this._coverPending != null && (pos === this._coverPending || Date.now() - this._coverSentAt > (mov ? 60000 : 4000))) this._coverPending = null;
      cv.classList.toggle("un", un); cv.classList.toggle("mov", mov);
      if (!this._dragging?.()) {
        // a rajz mindig a valódi hely; a kért cél szaggatott vonallal látszik (_showCoverGoal). Elérhetetlen redőnynél az utolsó rajz marad
        // (halványan), nem ugrik zártra
        if (!un) this._drawCover(pos ?? 0);
        this._showCoverGoal(un ? null : this._coverGoal(pos));
        const gl = this._coverGoal(pos), gt = gl != null ? ` → ${gl} %` : ""; // menet közben a cél is
        const lnEl = cv.querySelector(".ln span"), lnTxt = un ? "Nem elérhető" : dir === "up" ? `Megy fel…${pos != null ? ` ${pos} %` : ""}${gt}` : dir === "dn" ? `Megy le…${pos != null ? ` ${pos} %` : ""}${gt}`
          : pos == null ? (s.state === "closed" ? "Lent" : "Fent") : pos === 0 ? "Lent" : pos === 100 ? "Fent" : `${pos} % nyitva`;
        // ha az állapot SZAVA változik (Lent → Megy fel… → Fent; a százalék nem), a felirat begördül – mint a main szobaablakában (room-popup.js roll)
        const lnWord = lnTxt.replace(/[\d\s%]+/g, "");
        if (lnEl.textContent !== lnTxt) { lnEl.textContent = lnTxt; if (!first && was.lnWord != null && was.lnWord !== lnWord) fx.roll(lnEl, 1); }
        was.lnWord = lnWord;
      }
      const up = cv.querySelector("[data-cv=open_cover]"), dn = cv.querySelector("[data-cv=close_cover]"), stop = cv.querySelector("[data-cv=stop_cover]");
      up.disabled = un || (pos === 100 && !mov); dn.disabled = un || (pos === 0 && !mov); stop.disabled = un;
      up.classList.toggle("mvu", dir === "up"); dn.classList.toggle("mvd", dir === "dn");
      if (!first && was.dir !== undefined && was.dir !== dir && dir) fx.pop(dir === "up" ? up : dn);
      was.dir = dir;
    });

    // porszívó
    const vc = sr.querySelector(".vc"), v = c.vacuum;
    if (vc) this._safe("porszívó", () => {
      const s = st(v.entity), un = UN(s), fault = +s?.attributes?.["vacuum.fault"] || 0, err = !un && (s.state === "error" || fault > 0);
      let [t, cls] = VAC[s?.state] || ["Nem elérhető", "un"];
      // hiba – úgy, mint a Nappali dashboardon (house-device-card).: az ok a hibakód (vacuum.fault) magyarul, a közös táblából
      // (common/vacuum-text.js); a robot saját angol leírása (vacuum.status_desc) csak tartalék
      const why = err ? vacuumFaultText(s.attributes, true) : "";
      if (err) { cls = "v-err"; t = `Hiba${why ? ` · ${why}` : ""}`; }
      vc.querySelector(".ico ha-icon").setAttribute("icon", err ? "mdi:robot-vacuum-alert" : "mdi:robot-vacuum");
      const al = sr.querySelector(".pg .al"), sts = sr.querySelector(".sts");
      al.hidden = !err; if (sts) sts.hidden = err;
      if (err) setHtml(al.querySelector("span"), `<b>${esc(v.name)} elakadt vagy hibát jelez.</b> ${esc(why || (fault ? `Hibakód: ${fault}` : "Nézd meg a porszívót."))}`);
      const db = sr.querySelector('.dock [data-pg="porszivo"]');
      if (db) db.classList.toggle("al", err);
      if (!first && was.verr === false && err) { fx.attention(db); fx.attention(al, 300); this._glass(); }
      // a hiba megszűnésekor a statisztika-csempe újra látszik – az üvegét is számolni kell (a _glass() a rejtett elemet kihagyja; ha a
      // hiba már a Porszívó oldal megnyitásakor fennállt, a csempe eltolása sosem készült el, és az ég teteje látszott benne)
      if (!first && was.verr === true && !err) this._glass();
      was.verr = err;
      const bs = st(v.battery), bat = !UN(bs) && isFinite(+bs.state) ? +bs.state : s?.attributes?.battery_level;
      vc.className = `g vc ${un ? "un" : cls}`;
      vc.querySelector(".nm small").textContent = t;
      vc.querySelector(".hero span").textContent = /** @type {any} */ (isFinite(bat) ? Math.round(bat) : "–");
      const run = s?.state === "cleaning" || s?.state === "returning", go = vc.querySelector("[data-va=go]");
      go.querySelector("span").textContent = s?.state === "paused" ? "Folytatás" : v.segment != null ? "Szoba takarítása" : "Teljes takarítás";
      go.disabled = un || run; vc.querySelector("[data-va=pause]").disabled = un || s?.state !== "cleaning"; vc.querySelector("[data-va=home]").disabled = un || s?.state === "docked" || s?.state === "returning";
      if (!first && was.vac !== undefined && was.vac !== s?.state) { const ico = vc.querySelector(".ico"); if (run) fx.tileOn(vc, ico, ico.firstElementChild); else if (s?.state === "docked") fx.tileOff(ico.firstElementChild); }
      was.vac = s?.state;
      const seg = sr.querySelector(".fan .seg");
      if (seg) {
        const fan = this._getOptimistic("fan", s?.attributes?.fan_speed), i = v.speeds.findIndex(([k]) => k === fan), from = +seg.dataset.i;
        seg.dataset.i = i; if (i >= 0) seg.style.setProperty("--i", i);
        seg.querySelector(".ind").classList.toggle("off", i < 0);
        seg.querySelectorAll("button").forEach((b, k) => { b.classList.toggle("on", k === i); b.disabled = un; });
        if (!first && i >= 0 && from !== i && vc.offsetParent) fx.lens(seg, from, i); // csak látható oldalon
      }
      sr.querySelectorAll("[data-stat]").forEach((el) => { const x = st(el.dataset.stat), d = v.stats.find(([e]) => e === el.dataset.stat)?.[3] ?? 0; el.querySelector("b span").textContent = UN(x) ? "–" : num(x.state, d); });
    });
    this._safe("időjárás", () => this._weather());
    this._safe("ég", () => this._sky());
    if (this._watchUntil && deepTrace() && !document.hidden && Date.now() < this._watchUntil) this._traceFp("rajz");
  }
}

applyMixins(HouseRoomPanelView, RoomPanelLayoutMixin, RoomPanelControlsMixin, RoomPanelVacuumMixin, RoomPanelClimateMixin, RoomPanelCoverMixin, RoomPanelWeatherMixin, RoomPanelConnectionMixin);

if (!customElements.get("house-room-panel-view")) customElements.define("house-room-panel-view", HouseRoomPanelView);

// ---- a kártya: vékony burok a nézet körül ---------------------------------------------------------------
// A HA a kártyaelemet bármikor eldobhatja és újat építhet (a kapcsolat helyreállásakor mindig). A burok a beállításához tartozó, már élő nézetet
// veszi át (VIEWS), és csak akkor épít újat, ha nincs ilyen, vagy az egy másik, a lapon lévő kártyáé (pl. a szerkesztő előnézete).
export class HouseRoomPanel extends HTMLElement {
  static getStubConfig() { return { room: "dolgozoszoba", lights: [] }; }
  getCardSize() { return 12; }
  setConfig(config) {
    if (!config) throw new Error("house-room-panel: nincs beállítás");
    this._config = config; this._key = JSON.stringify(config);
    if (this._view && this._view._key !== this._key) { const v = this._view; this._view = null; if (v._owner === this) v._owner = null; if (v.parentNode === this) v.remove(); }
    this._adopt();
  }
  set hass(h) { this._hass = h; if (this._view?._owner === this) this._view.hass = h; }
  get hass() { return this._hass; }
  connectedCallback() { this.style.display = "block"; this.style.height = "100%"; this._adopt(); } // a magasság a fit_height: false esethez (a nézet a szülő magasságát veszi)
  disconnectedCallback() { if (this._view?._owner === this) this._view._owner = null; }
  _adopt() {
    if (!this._config || !this.isConnected) return;
    const free = (v) => v._key === this._key && (!v._owner || v._owner === this || !v._owner.isConnected);
    let v = this._view && free(this._view) ? this._view : VIEWS.find(free);
    if (!v && !this._waited && VIEWS.some((x) => x._key === this._key)) {
      // ilyen nézet van, de még egy másik, a lapon lévő kártyapéldányé (a HA előbb tette be az újat, mint ahogy a régit kivette): egy képkockát várunk
      this._waited = true;
      requestAnimationFrame(() => { if (!this._view) this._adopt(); });
      return;
    }
    if (!v) { v = document.createElement("house-room-panel-view"); v._key = this._key; v.setConfig(this._config); trace("nézet", "új"); }
    else if (v._owner !== this) trace("nézet", "átvéve (a HA újraépítette a kártyát)");
    this._view = v; v._owner = this;
    if (v.parentNode !== this) this.appendChild(v);
    if (this._hass) v.hass = this._hass;
  }
}
if (!customElements.get("house-room-panel")) customElements.define("house-room-panel", HouseRoomPanel);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "house-room-panel")) window.customCards.push({ type: "house-room-panel", name: "Szobapanel (NSPanel Pro, új)", description: "Egy szoba fali panelje 480 × 480-as kijelzőre a Nappali dizájnjával: hőmérséklet, lámpák, redőny, porszívó, időjárás" });
