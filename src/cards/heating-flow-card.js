import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { defineElement, moreInfo } from "../common/ha-compat.js";
import { attention, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles, iconOnCss } from "../common/design.js";
import { E as Ent } from "../common/model/entities.js";

// =====================================================================================================================
// house-heating-flow-card – a fűtés / hűtés folyamatábrája a Fűtés oldalra (a schematic-flow-card helyett). A logika ugyanaz, mint a fűtés
// sablonjaié és a „Fűtés – …” automatizmusoké. Kinézet: a Nappali főoldal dizájnrendszere (haz-nappali.js :host tokenek) – csempék (18 px, finom
// keret, felső fénycsík), chipek színes ikonkoronggal („tárgy · lényeg”), szegmens-választó pezsgő üveglencsével, vékony (300) nagy számok. A
// csempék HTML-ben vannak (a HA ikonjai így pontosan középen ülnek), fölöttük egy SVG-rétegben a csövek; az egész egy 960 px széles tervvászon, a
// kártya szélességéhez skálázva (720 px alatt vízszintesen görgethető).
//   felül a hős sáv: az Agy által hozott döntés, a kérő szobák, a mód és az engedélyek; balra a hőforrások (bennük a döntés: zóna szobái, kizárás,
//   30 perces várakozás, rásegítés oka), jobbra a szobák szintenként.
// Csövek: radiátorkör (fa vagy gáz → gerinc → szoba, a <szoba>_radiator_on szerint) és klímacsatornák (klíma → szoba, csak ha a klíma megy ÉS a
// szoba benne van a zóna „szobak” listájában). Csatlakozó-portok a csempék szélén, csomópont-pötty a T-elágazásokon (ott éles a csatlakozás),
// lekerekítés csak a valódi kanyarokban (az alapcső és a világító cső ugyanazon az íven), kereszteződésnél kis átugrás. Animáció csak működés
// közben: bekapcsoláskor a cső a forrástól a szobáig „megtelik”, utána fénypontok, lüktető impulzus, lélegző derengés; lobogó láng, forgó
// ventilátor, hullámzó Agy-korong; első rajzoláskor lépcsőzetes belépés; a fázis az óraidőből jön. Keskeny kártyán (600 px alatt, telefon) álló
// elrendezés: a hős sáv tördelve, alatta a hőforrások és a szobák egy oszlopban, bal oldalt „metróvonal” két sínnel (víz = radiátorkör, levegő =
// klíma) – a csomópontok és a sín szakaszai a valódi hőáram szerint világítanak. Beállítás: { type: custom:house-heating-flow-card, mode_select?:
// false }
//   mode_select: false – a hős sáv „Fűtés | Hűtés | Ki” sávja (input_select.house_mode) nem látszik (a választó a Beállítások oldalon van –
//   house-settings-card, type: segment); alapból látszik
// =====================================================================================================================

const W = 960, H = 792;
// A tervvászon legfeljebb 1,2-szeresére nagyítódik. A kártya legfeljebb a 1,2-es vászon szélességű, középre igazítva (:host), így 1080 px magas képernyőn is
// egyben látszik; ha a kártya teljes szélességére nőne, PC-n (1872 px-es kártya) ×1,92 lenne a nagyítás, a cím ~65 px, a kártya 1550 px magas, az alja csak
// görgetéssel látszana. A tableten (976 px-es kártya, ×0,99) és telefonon nincs hatása.
const MAX_SCALE = 1.2;
// a főoldal palettája (haz-nappali.js): fűtés, hűtés, figyelmeztetés, kritikus, rendben, gyöngyház; a fa a HA „orange” színe
const COL = { wood: "#e3b25b", /* aranyabb, hogy a jelmagyarázatban elváljon a gáztól (volt #e8a15a)*/ gas: "#f08a5d", dump: "#ef6b5e", heat: "#f08a5d", cool: "#6fa8dc", ok: "#8cc59a", warn: "#f2b84b", crit: "#ef6b5e", off: "#9aa3ad", cover: "#b8c4d0",
  night: "#96a8c6" /* éjszakai mód – kékes szürke, mint a main-dashboard jelölőgyűrűjén és chipjén (common/helpers.js NIGHT_RGB)*/ };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");

// tervvászon: hőforrások balra (x 0–300), szobák jobbra (x 600–960), köztük a radiátorkör gerince (x 350) és a klímacsatornák
const SW = 300, SH = 84, RX = 600, RW = 360, RH = 68, XT = 350;
// a hőforrások függőleges helye úgy, hogy a betáplálás a csatornájuk közepére érkezzen (nincs összenyomott kanyar, nincs párhuzamos közelség)
const SRC = { unit_4: 238, foldszint: 340, wood: 434, gas: 528, emelet: 622 };
const cyOf = (k) => SRC[k] + SH / 2;

const ROOMS = [
  { id: "gyerekszoba", n: "Gyerekszoba", y: 200, demand: "sensor.room_demand_gyerekszoba", t: Ent.thermostatChild },
  { id: "nappali", n: "Nappali", y: 276, demand: "sensor.room_demand_nappali", t: Ent.thermostatLiving, ac: { unit_4: 40, foldszint: 54 } },
  { id: "haloszoba", n: "Hálószoba", y: 352, demand: "sensor.room_demand_haloszoba", t: Ent.thermostatHall },
  // termosztát nélküli radiátorok: egy közös jelzés (a kazán fűt → melegek)
  { id: "etkezo", n: "Étkező, előszoba, fürdők", y: 428, note: "nincs termosztát" },
  { id: "dolgozoszoba", n: "Dolgozószoba", y: 524, demand: "sensor.room_demand_dolgozoszoba", t: Ent.thermostatStudy },
  { id: "vendegszoba_1", n: "Vendégszoba 1", y: 600, demand: "sensor.room_demand_vendegszoba_1", t: Ent.thermostatGuest1 },
  { id: "vendegszoba_2", n: "Vendégszoba 2", y: 676, demand: "sensor.room_demand_vendegszoba_2", t: Ent.thermostatGuest2 },
].map((r) => ({ ...r, rad: `binary_sensor.${r.id}_radiator_on`, radY: r.y + 18 }));
const ROOM = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
const ROOM_BY_T = Object.fromEntries(ROOMS.filter((r) => r.t).map((r) => [r.t, r]));
const airY = (r, a) => r.y + (r.ac?.[a] ?? 48);

// klímák: zóna-szenzor fűtésre / hűtésre, kiszolgált szobák, a függőleges csatorna x-e
const AC = [
  { id: "unit_4", n: "Gree klíma", e: Ent.acGree, zf: Ent.heatDemandGree, zh: Ent.coolDemandGree, rooms: ["gyerekszoba", "nappali"], x: 420, sub: "nappali · gyerekszoba" },
  { id: "foldszint", n: "Földszint klíma", e: Ent.acGround, zf: Ent.heatDemandGround, zh: Ent.coolDemandGround, rooms: ["nappali", "haloszoba"], x: 470, sub: "hálószoba · nappali" },
  { id: "emelet", n: "Emelet klíma", e: Ent.acUpstairs, zf: Ent.heatDemandUpstairs, zh: Ent.coolDemandUpstairs, rooms: ["dolgozoszoba", "vendegszoba_1", "vendegszoba_2"], x: 420, sub: "dolgozó · vendégszobák" },
].map((a) => { const ys = a.rooms.map((id) => airY(ROOM[id], a.id)); return { ...a, cy: cyOf(a.id), y0: Math.min(...ys), y1: Math.max(...ys) }; });
// a függőleges csövek (az átugrásokhoz): gerinc (első és utolsó szoba között) + klímacsatornák
const TRUNK = { x: XT, y0: ROOMS[0].radY, y1: ROOMS[ROOMS.length - 1].radY };
const VERT = [TRUNK, ...AC.map((a) => ({ x: a.x, y0: a.y0, y1: a.y1 }))];

const DEMAND_LABELS = { nincs_igeny: ["célban", "ok"], futes_igeny: ["fűtést kér", "heat"], rasegites_kell: ["rásegítés kell", "crit"], hutes_igeny: ["hűtést kér", "cool"],
  fa_futi: ["a fa fűti", "wood"], tiltva: ["kérne, de tiltva", "warn"], ablak_nyitva: ["ablak nyitva", "warn"], ki: ["kikapcsolva", "off"], nincs_adat: ["nincs adat", "crit"] };
const HVAC_STATE_ICONS = { SAFETY_DUMP: "mdi:alert-decagram", HEAT_WOOD: "mdi:fire", HEAT_HYBRID: "mdi:fire", HEAT_GAS: "mdi:fire", HEAT_AIR: "mdi:fan",
  COOLING: "mdi:fan", IDLE_HEAT: "mdi:power-sleep", IDLE_COOL: "mdi:power-sleep", OFF: "mdi:power" };
const HVAC_STATE_COLORS = { SAFETY_DUMP: "dump", HEAT_WOOD: "wood", HEAT_HYBRID: "gas", HEAT_GAS: "gas", HEAT_AIR: "heat", COOLING: "cool" };

const ENT = [Ent.houseMode, Ent.hvacCentral, "sensor.house_enum", "binary_sensor.house_state", "binary_sensor.house_state_10",
  Ent.outdoorTemp, "binary_sensor.house_state_7", "binary_sensor.house_state_11", "binary_sensor.house_state_9",
  "binary_sensor.house_state_3", Ent.mixedStoveTemp, Ent.heatingBoilerProbeValid, Ent.heatingMixedActive,
  Ent.heatingWoodBurnout, "binary_sensor.house_state_2", Ent.gasBoiler, "timer.kazan_timer_2", "timer.kazan_timer", "binary_sensor.house_state_4",
  "binary_sensor.house_state_5", "binary_sensor.house_state_6", "binary_sensor.house_state_8", "binary_sensor.house_state_12",
  "sensor.house_sensor_10", Ent.heatingFault, "sensor.house_sensor_21", Ent.heatingNightLimit, Ent.heatingWoodRaise,
  ...AC.flatMap((a) => [a.e, a.zf, a.zh]), ...ROOMS.flatMap((r) => [r.demand, r.rad].filter(Boolean))];

const NA = (s) => s == null || s === "" || s === "unavailable" || s === "unknown"; // nincs / elérhetetlen / ismeretlen állapot
const num = (v, d = 1) => (v == null || v === "" || isNaN(+v) ? "–" : (+v).toLocaleString("hu-HU", { minimumFractionDigits: d, maximumFractionDigits: d }));
// A fa-üzem célemelése úgy, ahogy a HA számolja (futes.jinja fa_emeles): hiányzó / hibás segédnél 1,5, a 0,5–3 fokos sávba húzva – a felirat azt mutassa, ami a fejekre megy
const woodRaise = (v) => { const x = parseFloat(v); return isFinite(x) ? Math.min(3, Math.max(0.5, x)) : 1.5; };
const minsLeft = (iso) => { const t = Date.parse(iso); return isFinite(t) ? Math.max(0, Math.ceil((t - Date.now()) / 60000)) : null; };
const icon = (i) => `<ha-icon icon="${i}"></ha-icon>`;
const E = escapeHtml;
// ikonkorong gyűrűvel (p: 0..1 kitöltés, ticks: jelek 0..1, spin: forgó szaggatott gyűrű)
const disk = (inner, o = {}) => {
  const ring = o.p > 0 ? `<circle class="ga" cx="34" cy="34" r="31" pathLength="100" stroke-dasharray="${(Math.min(1, o.p) * 100).toFixed(1)} 100" transform="rotate(-90 34 34)"/>` : "";
  const ticks = (o.ticks || []).map((t) => { const a = (t * 360 - 90) * Math.PI / 180; return `<line class="gk" x1="${(34 + 28 * Math.cos(a)).toFixed(1)}" y1="${(34 + 28 * Math.sin(a)).toFixed(1)}" x2="${(34 + 35 * Math.cos(a)).toFixed(1)}" y2="${(34 + 35 * Math.sin(a)).toFixed(1)}"/>`; }).join("");
  const svg = o.p != null || o.spin ? `<svg viewBox="0 0 68 68">${o.p != null ? `<circle class="gt" cx="34" cy="34" r="31"/>` : ""}${ring}${ticks}${o.spin ? `<circle class="sp" cx="34" cy="34" r="31"/>` : ""}</svg>` : "";
  return `<div class="dk ${o.cls || ""}">${svg}${inner}</div>`;
};
const txt = (b, s, d) => `<div class="tx"><b>${E(b)}</b><span class="s">${E(s)}</span>${d ? `<span class="d ${d[1] || ""}">${E(d[0])}</span>` : ""}</div>`;

// cső: derékszögű töréspontok ([x, y] vagy [x, y, r] – r = 0: éles T-csatlakozás); a vízszintes szakasz kis ívvel átugorja a keresztező
// függőleges csöveket (a sajátját nem)
function pipe(pts) {
  const len = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const rr = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? 0 : Math.min(p[2] ?? 14, len(pts[i - 1], p) / 2, len(p, pts[i + 1]) / 2)));
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], r = rr[i], nx = pts[i + 1];
    if (y0 === y1) {
      const dir = Math.sign(x1 - x0) || 1, sx = x0 + dir * rr[i - 1], ex = x1 - dir * r;
      const hops = VERT.filter((v) => y0 > v.y0 + 2 && y0 < v.y1 - 2 && (v.x - sx) * dir > 7 && (ex - v.x) * dir > 7).map((v) => v.x).sort((a, b) => (a - b) * dir);
      for (const hx of hops) d += `H${hx - dir * 5}a5 5 0 0 ${dir > 0 ? 1 : 0} ${dir * 10} 0`;
      d += `H${ex}`;
    } else d += `V${y1 - Math.sign(y1 - y0) * r}`;
    if (nx && r) d += `Q${x1} ${y1} ${y0 === y1 ? x1 : x1 + Math.sign(nx[0] - x1) * r} ${y0 === y1 ? y1 + Math.sign(nx[1] - y1) * r : y1}`;
  }
  return d;
}

const CSS = `
  :host { display: block; width: 100%; max-width: calc(${W}px * ${MAX_SCALE} + 30px); margin-inline: auto; /* 30 = a ha-card párnázása és kerete */
    --c-accent: #e6c27a; --rgb-accent: 230,194,122; --line: rgba(255,255,255,.09); --line-2: rgba(255,255,255,.16);
    --txt-2: rgba(255,255,255,.72); --txt-3: rgba(255,255,255,.56); --glass-hl: inset 0 1px 0 rgba(255,255,255,.10); --r-tile: 18px; --r-pill: 999px;
    --ease-out: cubic-bezier(.2,.8,.2,1); }
  ha-card { padding: 14px; box-sizing: border-box; color: #eef1f5; background: var(--house-card-bg, rgba(16,20,28,.55));
    border: 1px solid var(--house-line, var(--line)); border-radius: var(--house-radius, 28px); box-shadow: var(--house-shadow, var(--glass-hl));
    -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%));
    font-variant-numeric: tabular-nums; font-feature-settings: "tnum", "cv11"; -webkit-tap-highlight-color: transparent;  border-color: var(--d-line); }
  .sc { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; } .sc::-webkit-scrollbar { display: none; }
  .cv { position: relative; width: ${W}px; height: ${H}px; transform-origin: 0 0; }
  .cv > * { position: absolute; box-sizing: border-box; }
  ha-icon { display: flex; line-height: 0; transform-origin: 50% 50%; } /* sormagasság nélkül: pontosan a korong közepén */
  .lbl { text-transform: uppercase; white-space: nowrap;  font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
  /* csempe: mint a főoldal kártyáin belüli csempék (finom keret, 18 px, felső fénycsík); működés közben a színe a keretben és egy halvány derengésben */
  .t { border: 1px solid var(--line);
    display: flex; align-items: center; gap: 14px; cursor: pointer; transition: border-color .4s, background .4s;  border-color: transparent; background: var(--d-surface); box-shadow: none; border-radius: var(--d-r-block); }
  .t:active { transform: scale(.985); }
  /* ikonkorong: mint a főoldal chipjeinek korongja (rgba(szín, .22) + a szín) */
  .dk { position: relative; flex: none; width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 26px;
    color: var(--txt-3); transition: background .4s, color .4s;  background: rgba(var(--d-off), .16); }
  .t.on .dk { color: rgb(var(--cc));  background: rgba(var(--cc), .22); }
  .dk svg { position: absolute; left: -8px; top: -8px; width: 68px; height: 68px; overflow: visible; }
  .dk .gt { fill: none; stroke-width: 2.5;  stroke: var(--d-track); }
  .dk .ga { fill: none; stroke: rgb(var(--cc)); stroke-width: 2.5; stroke-linecap: round; }
  .dk .gk { stroke: rgba(255,255,255,.4); stroke-width: 1.5; }
  .dk .sp { fill: none; stroke: rgb(var(--cc)); stroke-width: 2; stroke-dasharray: 2 6; stroke-linecap: round; transform-origin: 34px 34px; animation: spn 7s linear infinite var(--phs, 0s); }
  .dk .nm { font-size: 17px; font-weight: 500; letter-spacing: -.3px; color: #eef1f5; }
  .tx { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .tx b { white-space: nowrap; }
  .tx .s { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 13px; color: var(--d-t2); }
  .tx .d { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .src { padding: 0 14px; }
  /* szoba: vékony nagy szám (mint az óra és az oldalcím), mellette név + állapot-kapszula, jobbra radiátor / klíma korong */
  .room { padding: 0 14px 0 18px; gap: 16px; }
  .tv { flex: none; width: 76px; display: flex; flex-direction: column; }
  .tv .bg { font-size: 30px; font-weight: 300; letter-spacing: -.8px; line-height: 1.05; }
  .tv .cl { font-size: 12px; }
  .pl { align-self: flex-start; display: inline-flex; align-items: center; height: 22px; padding: 0 10px; border-radius: var(--r-pill); font-size: 12px; font-weight: 600;
    background: rgba(var(--kc), .2); color: rgb(var(--kc)); white-space: nowrap; }
  .ics { margin-left: auto; display: flex; gap: 6px; }
  .ic { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 18px; transition: background .4s, color .4s;  background: rgba(var(--d-off), .16); color: rgba(255,255,255,.4); }
  .ic.lit {  background: rgba(var(--ic), .22); }
  .room .big-ic { width: 52px; height: 52px; --mdc-icon-size: 24px; }
  /* hős sáv */
  .hero { left: 0; top: 0; width: ${W}px; height: 152px; padding: 16px 16px 16px 20px; display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; grid-template-rows: 1fr auto;
    column-gap: 18px; row-gap: 12px; align-items: center; cursor: default; }
  .orb { grid-row: 1 / 3; width: 72px; height: 72px; border-radius: 50%; display: grid; place-items: center; position: relative; --mdc-icon-size: 34px; cursor: pointer;
    background: rgba(var(--cc), .22); color: rgb(var(--cc));  box-shadow: none; }
  .hero:not(.on) .orb { color: var(--txt-2);  background: rgba(var(--d-off), .16); box-shadow: none; }
  .hero.on .orb::after, .hero.on .orb::before { content: ""; position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgb(var(--cc)); opacity: 0; animation: chrp 3s ease-out infinite var(--phr, 0s); }
  @keyframes chrp { 0% { opacity: .55; transform: scale(1); } 100% { opacity: 0; transform: scale(1.55); } }
  .ht { min-width: 0; } .ht h2 { margin: 0; font-size: 34px; font-weight: 300; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  letter-spacing: -.02em; }
  .ht .hs { margin-top: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 13px; color: var(--d-t2); }
  /* fűtéshibánál az alcím legfeljebb két sorban, és koppintásra a binary_sensor.unit_5 ablaka nyílik (benne a teljes hibalista); a két sor a cím alatt a hős sáv 152 px-ében elfér */
  .ht .hs.crit { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 18px; cursor: pointer;  color: rgb(var(--d-crit)); }
  .hero:has(.hs.crit) .ht h2 { line-height: 1; } .ht h2 + .hs.crit { margin-top: 4px; }
  /* szegmens-választó: mint a főoldal dokkjának választója – a kijelölt elem üveglencse pezsgő belső kerettel */
  .seg { align-self: start; display: flex; gap: 2px; padding: 4px; border-radius: var(--r-pill); cursor: pointer;  background: var(--d-surface); }
  .seg span { display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 15px; border-radius: var(--r-pill); font-weight: 500; --mdc-icon-size: 18px;  font-size: 15px; color: var(--d-t2); }
  .seg span.on ha-icon {  color: #fff; }
  /* chipek: mint a főoldal chipjei – kapszula, színes ikonkorong, „tárgy · lényeg” */
  .chips { grid-column: 2 / 4; display: flex; gap: 8px; min-width: 0; }
  .chip { display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 14px 0 4px; border-radius: var(--r-pill);
    font-size: 14px; font-weight: 500; white-space: nowrap; cursor: pointer;  border: 0; background: var(--d-raised); box-shadow: none; }
  .chip .ci { flex: none; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 17px; background: rgba(var(--cc), .22); color: rgb(var(--cc)); }
  .chip.off .ci { color: var(--txt-3);  background: rgba(var(--d-off), .16); }
  .chip .sub { font-weight: 400;  color: var(--d-t2); } .chip b { font-weight: 600; color: #fff; }
  .chip.off b { color: var(--txt-2); font-weight: 500; }
  .chip.warn {  box-shadow: inset 0 0 0 1px rgba(var(--cc), .5); }
  /* csövek (SVG réteg a csempék fölött; nem fogja meg a koppintást) */
  .pp { left: 0; top: 0; width: ${W}px; height: ${H}px; pointer-events: none; overflow: visible; }
  .p { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .il { stroke: rgba(255,255,255,.12); stroke-width: 2; }
  .il.air { stroke: rgba(255,255,255,.22); stroke-width: 2.4; stroke-dasharray: .1 7; }
  /* a derengés és az impulzus csoportban kap átlátszóságot: az egymáson futó útvonalak (gerinc) fénye nem adódik össze, egy egyenletes fény marad */
  .gl { opacity: .16; animation: brg 3.2s ease-in-out infinite var(--phg, 0s); } .gcg { opacity: .35; } .gcm { opacity: .9; }
  .gcg.nwc, .gcm.nwc { animation: fin .6s ease-out 1.05s backwards; }
  .lg { stroke: var(--c); stroke-width: 10; }
  .lf { stroke: var(--c); stroke-width: 2.6; }
  .lf.air { stroke-width: 3.2; stroke-dasharray: .1 7; }
  .lg.air { stroke-width: 8; }
  @keyframes brg { 50% { opacity: .32; } }
  /* a fázisok (--ph*) az óraidőből jönnek, így újrarajzoláskor sem ugrik vissza az animáció */
  .pt { stroke: color-mix(in srgb, var(--c) 25%, #fff); stroke-width: 3.2; stroke-dasharray: .1 18; animation: flw 1.1s linear infinite var(--ph1, 0s); }
  .pt.air { stroke: #fff; stroke-width: 2; stroke-dasharray: 9 23; opacity: .65; animation: fla 1.4s linear infinite var(--ph2, 0s); }
  @keyframes flw { to { stroke-dashoffset: -18.1; } }
  @keyframes fla { to { stroke-dashoffset: -32; } }
  /* lüktető impulzus (szivattyú-ütem) csóvával */
  .cm, .cmg { stroke-dasharray: 30 300; animation: cmt 2.6s cubic-bezier(.45,.05,.55,.95) infinite var(--phc, 0s); }
  .cm { stroke: #fff; stroke-width: 2.6; } .cmg { stroke: var(--c); stroke-width: 12; }
  @keyframes cmt { to { stroke-dashoffset: -330; } }
  /* portok a csempék szélén, csomópontok a T-elágazásokon */
  .po { fill: rgba(18,22,30,.96); stroke-width: 1.5;  stroke: rgba(255,255,255,.22); }
  .po.on { fill: var(--c); filter: drop-shadow(0 0 4px var(--c)); }
  .jn { fill: rgba(255,255,255,.28); } .jn.on { fill: var(--c); }
  .arr { fill: none; stroke: var(--c); stroke-width: 1.6; opacity: 0; transform-box: fill-box; transform-origin: center; animation: arv 2.6s ease-out infinite var(--phc, 0s); }
  @keyframes arv { 0%, 45% { opacity: 0; transform: scale(.6); } 55% { opacity: .8; transform: scale(.8); } 100% { opacity: 0; transform: scale(2.6); } }
  /* bekapcsoláskor (és megnyitáskor) a cső a forrástól a szobáig „megtelik”, utána jönnek a fények */
  .lf.nw, .lg.nw { stroke-dasharray: 1 1; stroke-dashoffset: 1; animation: drw 1.2s cubic-bezier(.65,0,.35,1) forwards; }
  .nw > .fx { animation: fin .6s ease-out 1.05s backwards; }
  @keyframes drw { to { stroke-dashoffset: 0; } }
  /* élő ikonok */
  .t.on .flame ha-icon, .hero.on .orb.flame ha-icon { animation: flm 1.7s ease-in-out infinite; }
  @keyframes flm { 0%, 100% { transform: scale(1) rotate(0); } 30% { transform: scale(1.1, .94) rotate(-4deg); } 60% { transform: scale(.95, 1.07) rotate(3deg); } }
  .t.on .fan ha-icon, .ic.lit.fan ha-icon, .hero.on .orb.fan ha-icon { animation: spn 1.6s linear infinite var(--phf, 0s); }
  @keyframes spn { to { transform: rotate(360deg); } }
  /* az első rajzoláskor nincs belépés (.cv.in kivéve – az adat azonnal látszik); az újonnan felgyúló cső kirajzolódik (.nw) */
  @keyframes fin { from { opacity: 0; } }
  @keyframes chg { 0% { box-shadow: var(--glass-hl), 0 0 0 2px rgba(var(--cc), .9), 0 0 24px rgba(var(--cc), .5); } }
  /* jelmagyarázat */
  .lgd { left: 0; top: 742px; width: 560px; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12px; }
  .lgd span { display: inline-flex; align-items: center; gap: 7px; } .lgd svg { width: 28px; height: 10px; overflow: visible; }
  /* ===== keskeny (telefon) elrendezés ===== */
  .cv.m { width: auto; height: auto; transform: none !important; display: flex; flex-direction: column; }
  .cv.m > * { position: relative; }
  .cv.m .hero { width: auto; height: auto; grid-template-columns: 56px minmax(0, 1fr); grid-template-rows: auto; padding: 14px; column-gap: 14px; row-gap: 12px; margin-bottom: 6px; }
  .cv.m .orb { grid-row: 1; width: 56px; height: 56px; --mdc-icon-size: 28px; }
  .cv.m .ht h2 { font-size: 24px; white-space: normal; }
  .cv.m .ht .hs { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .cv.m .seg { grid-column: 1 / 3; align-self: stretch; } .cv.m .seg span { flex: 1; justify-content: center; height: 38px; padding: 0 8px; }
  .cv.m .chips { grid-column: 1 / 3; flex-wrap: wrap; gap: 6px; }
  .cv.m .chip { height: 34px; font-size: 13px; padding-right: 12px; } .cv.m .chip .ci { width: 26px; height: 26px; --mdc-icon-size: 15px; }
  /* sor: bal oldalt a két sín (víz, levegő) a csomópontokkal, jobbra a csempe; a térköz a csempe margója, így a sín sorról sorra folytonos */
  .mr { display: flex; align-items: stretch; } .cv.m .mr > .t { margin: 4px 0; }
  .gu { position: relative; flex: none; width: 40px; }
  .rl { position: absolute; width: 2px; } .rl.w { left: 11px; } .rl.a { left: 27px; } .rl.t { top: 0; height: 50%; } .rl.b { top: 50%; bottom: 0; }
  .rl.w { background: rgba(255,255,255,.12); }
  .rl.a { width: 2.4px; background: repeating-linear-gradient(to bottom, rgba(255,255,255,.26) 0 2.4px, transparent 2.4px 7px); }
  .rl.w.on { left: 10.5px; width: 3px; background: var(--wc); box-shadow: 0 0 9px var(--wc); }
  .rl.a.on { width: 3px; left: 26.5px; background: repeating-linear-gradient(to bottom, var(--ac) 0 3px, transparent 3px 7px); filter: drop-shadow(0 0 3px var(--ac)); }
  .rl.on::after { content: ""; position: absolute; inset: 0 -1px; background: radial-gradient(circle, rgba(255,255,255,.95) 0 1.5px, transparent 2px) 0 0 / 100% 18px repeat-y;
    animation: rdn 1.1s linear infinite var(--ph1, 0s); }
  .rl.a.on::after { background-size: 100% 26px; animation: rda 1.5s linear infinite var(--ph2, 0s); }
  @keyframes rdn { to { background-position: 0 18px; } } @keyframes rda { to { background-position: 0 26px; } }
  .nd { position: absolute; top: 50%; width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; border-radius: 50%; box-sizing: border-box;
    background: rgba(18,22,30,.96); border: 1.5px solid rgba(255,255,255,.3); } .nd.w { left: 12px; } .nd.a { left: 28.2px; }
  .nd.s { width: 13px; height: 13px; margin: -6.5px 0 0 -6.5px; }
  .nd.on { background: var(--c); border-color: color-mix(in srgb, var(--c) 45%, #fff); box-shadow: 0 0 8px var(--c); }
  .cv.m .t:not(.hero) { flex: 1; min-width: 0; }
  .cv.m .src { min-height: 74px; padding: 10px 12px; gap: 12px; } .cv.m .dk { width: 46px; height: 46px; --mdc-icon-size: 23px; }
  .cv.m .dk svg { left: -7px; top: -7px; width: 60px; height: 60px; }

  .cv.m .room { min-height: 64px; padding: 8px 10px 8px 14px; gap: 12px; } .cv.m .tv { width: 62px; } .cv.m .tv .bg { font-size: 26px; }
  .cv.m .ic { width: 30px; height: 30px; --mdc-icon-size: 16px; } .cv.m .room .big-ic { width: 46px; height: 46px; --mdc-icon-size: 22px; }
  .cv.m .lbl { padding: 12px 0 6px; }
  .cv.m .lgd { top: auto; width: auto; margin: 10px 0 2px 40px; }
  .lgd i { display: inline-block; width: 3px; height: 16px; border-radius: 2px; }
  @media (prefers-reduced-motion: reduce) { .rl.on::after { animation: none; } }
  /* koppintás-hullám (common/animations.js bindTapFx) a csempéken, chipeken, a korongon és a választón – a hullám rétegének pozicionált szülő kell (a széles vásznon a csempék abszolútak, keskenyen a sorban lévők nem) */
  ${FX_CSS}
  .mr > .t, .chip, .seg { position: relative; }
  @media (prefers-reduced-motion: reduce) { .gl, .gcg, .gcm, .lg, .lf, .pt, .cm, .cmg, .arr, .dk .sp, .nw > *, .t.on .flame ha-icon, .t.on .fan ha-icon, .ic.lit.fan ha-icon, .hero .orb ha-icon,
    .hero.on .orb::after, .hero.on .orb::before, .t.chg { animation: none; } .pt, .cm, .cmg, .arr { display: none; }
    .lf.nw, .lg.nw { stroke-dasharray: none; } }
  /* kinézet A csempék keret és fénycsík nélküli halvány mezők; működés közben a saját színükkel árnyaltak, belső gyűrűvel. A hős sáv korongja körül álló gyűrű (mint a szobaablak fűtés-blokkjában) a végtelen hullám helyett; a választó lencséje árnyalt + gyűrű, külső fény nélkül; chipek keret nélkül. A csövek, a fénypontok, a láng és a ventilátor mozgása marad: az a működés kijelzése (csak működés közben fut). Az állapotváltás villanása (árnyék-animáció) helyett a közös attention() mozdulat (JS, _render). */
  ${HOST_TOKENS_CSS}
  .t.on { border-color: transparent; background: rgba(var(--cc), .12); box-shadow: inset 0 0 0 1px rgba(var(--cc), .38); }
  .t.chg { animation: none; }
  .tx b { font-size: 16px; font-weight: 600; }
  .tx .d, .tv .cl, .lgd { color: var(--d-t3); }
  ${iconOnCss(':is(.t.on .dk, .ic.lit, .hero.on .orb, .chip:not(.off) .ci)', ["fire", "gas-burner", "pine-tree-fire", "radiator", "air-conditioner", "snowflake", "fan", "water-boiler", "thermometer", "alert-decagram", "power-sleep", "weather-night", "window-open-variant"])}
  /* hős sáv */
  .hero.on { background: rgba(var(--cc), .12); }
  .hero.on .orb::before { animation: none; opacity: 1; transform: none; inset: -6px; border-color: rgba(var(--cc), .45); }
  .hero.on .orb::after { display: none; }
  /* a kijelölt elem semleges fehér lencse (mint minden 2026-os választón), nem arany */
  .seg span.on { color: #fff; background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
  .chip.off { background: var(--d-surface); }
`;

export class HouseHeatingFlowCard extends HouseCard {
  setConfig(c) {
    this._c = { ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="sc"><div class="cv"></div></div></ha-card>`;
    // koppintás-hullám (a gyökéren egyszer kötődik; az elemek koppintásra a részleteket nyitják)
    bindTapFx(this.shadowRoot, ".t:not(.hero), .chip, .orb, .seg");
    this._scroller = this.shadowRoot.querySelector(".sc");
    this._planEl = this.shadowRoot.querySelector(".cv");
    this._planEl.addEventListener("click", (e) => {
      const n = e.target.closest("[data-e]");
      if (n) moreInfo(this, n.dataset.e);
    });
    this._key = null; this._html = null;
    this._s = 1;
    if (this._ro) { this._ro.disconnect(); this._ro.observe(this._scroller); } // új váz után az új görgetőt figyeli
  }

  connectedCallback() {
    super.connectedCallback();
    // a 960 px-es tervvászon a kártya szélességéhez skálázva (720 px alatt nem kisebbedik tovább, vízszintesen görgethető)
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this._scroller);
  }

  disconnectedCallback() { super.disconnectedCallback(); this._ro?.disconnect(); }

  _fit() {
    const w = this._scroller.clientWidth;
    if (!w) return;
    // 600 px alatt (telefon) álló elrendezés, fölötte a skálázott tervvászon; váltáskor újrarajzol
    const narrow = w < 600;
    if (narrow !== this._narrow) { this._narrow = narrow; this._key = null; if (this._hass) this._render(); }
    if (narrow) { this._scroller.style.height = ""; return; }
    this._s = Math.min(Math.max(720, w), W * MAX_SCALE) / W; // felső korlát (a :host max-width-je mellett tartalék)
    this._planEl.style.transform = `scale(${this._s})`;
    this._scroller.style.height = `${Math.ceil(H * this._s)}px`;
  }

  set hass(h) {
    this._hass = h;
    // újrarajzolás csak a felhasznált entitások változásakor (last_updated: az attribútum-változást is jelzi) + percenként a visszaszámlálók miatt
    const key = ENT.map((e) => h.states[e]?.last_updated).join("|") + "|" + Math.floor(Date.now() / 60000);
    if (key === this._key) return;
    this._key = key;
    this._render();
  }

  getCardSize() { return 13; }

  // a rajz: az állapot (_flowState), a csövek (_pipesSvg), a csempék (hős sáv, címkék, hőforrások, szobák), keskenyen a metróvonal és a
  // jelmagyarázat; a DOM csak akkor íródik újra, ha a terv változott
  _render() {
    const c = this._flowState();
    // a csövek keskenyen is kiszámolódnak (nem látszanak): a „most kigyulladt cső” emléke (_prevLit) így szélesre váltáskor is pontos
    const { svg: pipes, lit: nowLit } = this._pipesSvg(c);
    const g = this._tileKit(), { narrow, out, nowOn } = g;
    this._renderHero(c, g);
    this._renderLabels(g);
    this._renderSources(c, g);
    this._renderRooms(c, g);
    this._renderLegend(c, g);

    // Csak akkor íródik újra, ha a terv változott (különben bármely entitás frissülésekor és percenként is – az animációk újraindulnának)
    const html = out.join("") + (narrow ? "" : pipes);
    if (html !== this._html) {
      this._html = html;
      // fázisok az óraidőből (újrarajzoláskor sem ugrik vissza az animáció); a skálázás (transform) marad
      const t = Date.now(), ph = (k, ms) => `--${k}:-${t % ms}ms`;
      this._planEl.setAttribute("style", [ph("ph1", 1100), ph("ph2", 1400), ph("phc", 2600), ph("phg", 3200), ph("phs", 7000), ph("phf", 1600), ph("phr", 3000)].join(";") + (narrow ? "" : `;transform:scale(${this._s})`));
      this._planEl.classList.toggle("m", narrow);
      this._planEl.innerHTML = html;
      // Az állapotváltás jelzése a közös hangsúly-mozdulat (első rajzolásnál nincs chg)
      this._planEl.querySelectorAll(".t.chg").forEach((t) => attention(t));
    }
    this._prevOn = nowOn;
    this._prevLit = nowLit;
  }

  // az állapot egy helyen: a mód, az Agy által hozott döntés, az engedélyek, a hőforrások és a klímák (melyik szobát
  // szolgálja ki)
  _flowState() {
    const h = this._hass, S = (e) => h.states[e], st = (e) => S(e)?.state, on = (e) => st(e) === "on", at = (e, a) => S(e)?.attributes?.[a];
    const mode = st(Ent.houseMode) || "–", brain = st(Ent.hvacCentral) || "unknown";
    const heatMode = on("binary_sensor.house_state"), coolMode = on("binary_sensor.house_state_10");
    const outTemp = st(Ent.outdoorTemp), stoveTemp = st(Ent.mixedStoveTemp);
    const dump = brain === "SAFETY_DUMP", wood = dump || brain === "HEAT_WOOD", afterRun = on("binary_sensor.house_state_2");
    const mixedActive = on(Ent.heatingMixedActive) || afterRun;
    // engedélyek – ugyanaz, mint a fűtés Jinja-sablonjának „szoba” makrójában
    const tariff = on("binary_sensor.house_state_9"), frost = on("binary_sensor.house_state_3"), outdoorOk = on("binary_sensor.house_state_7");
    const gasOk = heatMode && !mixedActive && outdoorOk, acHeatOk = heatMode && !mixedActive && tariff && !frost, acCoolOk = coolMode && on("binary_sensor.house_state_11");
    const gasOn = on(Ent.gasBoiler), woodCol = dump ? COL.dump : COL.wood, radOn = wood || gasOn, radCol = wood ? woodCol : COL.gas;

    // klímák: megy-e, melyik szobát szolgálja ki (a zóna „szobak” listája), kizárt szobák
    const acs = AC.map((a) => {
      const s = st(a.e), run = s === "heat" || s === "cool", zone = s === "cool" || (!run && coolMode) ? a.zh : a.zf;
      const list = (at(zone, "szobak") || []).map((t) => ROOM_BY_T[t]?.id).filter(Boolean);
      const excluded = (at(zone, "kizart") || []).map((t) => ROOM_BY_T[t]?.id).filter(Boolean);
      return { ...a, s, run, col: s === "cool" ? COL.cool : COL.heat, zone, zoneOn: on(zone), list, excluded };
    });
    const acOf = (rid) => acs.filter((a) => a.run && a.list.includes(rid));
    return { h, S, st, on, at, mode, brain, heatMode, coolMode, outTemp, stoveTemp, dump, wood, afterRun, mixedActive, tariff, frost, gasOk, acHeatOk, acCoolOk,
      gasOn, woodCol, radOn, radCol, acs, acOf };
  }

  // ================= CSÖVEK =================
  // az SVG-réteg (alapcsövek, működő csövek fényei, portok, csomópontok) és a most működő csövek halmaza (a következő rajz „új cső” jelzéséhez)
  _pipesSvg(c) {
    const { on, wood, radOn, radCol, acs } = c;
    const idle = [], lit = [], glows = [], cmgs = [], cms = [], litSeg = [], ports = [], juncs = [];
    const IP = (pts, air) => idle.push(`<path class="p il${air ? " air" : ""}" d="${pipe(pts)}"/>`);
    const prevLit = this._prevLit, nowLit = new Set();
    this._hasNewLitPipes = false;
    // működő cső: derengés + folyadék (pathLength=1: a „megtelés” rajzolásához) | fények (impulzus, fénypontok, érkezési hullám)
    const LP = (pts, col, air) => {
      const d = pipe(pts), a = air ? " air" : "", end = pts[pts.length - 1], nw = !!prevLit && !prevLit.has(d); // az első rajzoláskor nem rajzolódik ki (az adat azonnal látszik)
      nowLit.add(d);
      for (let i = 1; i < pts.length; i++) litSeg.push([pts[i - 1], pts[i], col]);
      const n = nw ? " nw" : "", sc = `style="--c:${col}"`;
      if (nw) this._hasNewLitPipes = true;
      glows.push(`<path class="p lg${a}${n}" d="${d}" pathLength="1" ${sc}/>`);
      if (!air) { cmgs.push(`<path class="p cmg" d="${d}" ${sc}/>`); cms.push(`<path class="p cm" d="${d}"/>`); }
      lit.push(`<g class="lp${n}" ${sc}>${air ? "" : `<path class="p lf${n}" d="${d}" pathLength="1"/>`}` +
        `<g class="fx">${air ? `<path class="p lf air" d="${d}"/>` : ""}<path class="p pt${a}" d="${d}"/>` +
        `${end[0] === RX ? `<circle class="arr" cx="${RX}" cy="${end[1]}" r="6"/>` : ""}</g></g>`);
    };
    // egy pont rajta van-e egy működő szakaszon (a portok és a csomópontok színéhez)
    const litAt = (x, y) => litSeg.find(([p, q]) => (p[0] === q[0] && p[0] === x && y >= Math.min(p[1], q[1]) && y <= Math.max(p[1], q[1]))
      || (p[1] === q[1] && p[1] === y && x >= Math.min(p[0], q[0]) && x <= Math.max(p[0], q[0])))?.[2];

    // alap csőhálózat: gerinc (az első és az utolsó szobához kanyarral), betáplálások, a középső szobák T-ágai
    const first = ROOMS[0], last = ROOMS[ROOMS.length - 1];
    IP([[RX, first.radY], [XT, first.radY], [XT, last.radY], [RX, last.radY]]);
    for (const k of ["wood", "gas"]) { IP([[SW, cyOf(k)], [XT, cyOf(k)]]); juncs.push([XT, cyOf(k)]); }
    for (const r of ROOMS.slice(1, -1)) { IP([[XT, r.radY], [RX, r.radY]]); juncs.push([XT, r.radY]); }
    // klímacsatornák: betáplálás a csatorna közepére (T), a csatorna két vége kanyarral a szélső szobákhoz, a középsőkhöz T-ág
    for (const a of acs) {
      const ys = a.rooms.map((id) => airY(ROOM[id], a.id)).sort((p, q) => p - q);
      IP([[SW, a.cy], [a.x, a.cy]], true); juncs.push([a.x, a.cy]);
      IP([[RX, ys[0]], [a.x, ys[0]], [a.x, ys[ys.length - 1]], [RX, ys[ys.length - 1]]], true);
      for (const y of ys.slice(1, -1)) { IP([[a.x, y], [RX, y]], true); juncs.push([a.x, y]); }
    }
    // működő radiátorkör: a forrástól a gerincen át minden olyan szobáig, amelynek a radiátora kap hőt (közös kezdet → a fények fedik egymást)
    if (radOn) {
      const fy = cyOf(wood ? "wood" : "gas"), rs = ROOMS.filter((r) => on(r.rad));
      if (!rs.length) LP([[SW, fy], [XT, fy]], radCol);
      for (const r of rs) LP([[SW, fy], [XT, fy, 0], [XT, r.radY, r === first || r === last ? 14 : 0], [RX, r.radY]], radCol);
    }
    // működő klímák: klíma → csatorna → a zóna szobái
    for (const a of acs.filter((x) => x.run)) {
      const rs = a.rooms.filter((id) => a.list.includes(id)), ys = a.rooms.map((id) => airY(ROOM[id], a.id));
      if (!rs.length) LP([[SW, a.cy], [a.x, a.cy]], a.col, true);
      for (const id of rs) { const y = airY(ROOM[id], a.id), end = y === Math.min(...ys) || y === Math.max(...ys); LP([[SW, a.cy], [a.x, a.cy, 0], [a.x, y, end ? 14 : 0], [RX, y]], a.col, true); }
    }
    // portok: a hőforrások jobb szélén és a szobák bal szélén (minden csatlakozásnál)
    for (const k of ["unit_4", "foldszint", "wood", "gas", "emelet"]) ports.push([SW, cyOf(k)]);
    for (const r of ROOMS) ports.push([RX, r.radY]);
    for (const a of acs) for (const id of a.rooms) ports.push([RX, airY(ROOM[id], a.id)]);
    const dot = (cls, r) => ([x, y]) => { const c = litAt(x, y); return `<circle class="${cls}${c ? " on" : ""}" cx="${x}" cy="${y}" r="${r}"${c ? ` style="--c:${c}"` : ""}/>`; };
    const nwc = this._hasNewLitPipes ? " nwc" : "";
    const pipes = `<svg class="pp" viewBox="0 0 ${W} ${H}"><g class="idle">${idle.join("")}</g><g class="gl">${glows.join("")}</g>${lit.join("")}` +
      `<g class="gcg${nwc}">${cmgs.join("")}</g><g class="gcm${nwc}">${cms.join("")}</g>${juncs.map(dot("jn", 3.2)).join("")}${ports.map(dot("po", 4.5)).join("")}</svg>`;
    return { svg: pipes, lit: nowLit };
  }

  // ================= CSEMPÉK =================
  // a csempe-író: szélesen a vászonra (abszolút hely), keskenyen sorokba a metróvonal csomópontjaival; az állapotváltást (chg) az előző rajzhoz méri
  _tileKit() {
    const narrow = !!this._narrow, prev = this._prevOn, nowOn = {}, out = [], rows = [];
    const tile = (k, cls, on_, col, e, x, y, w, hh, d, body) => {
      const chg = prev && k in prev && prev[k] !== !!on_;
      nowOn[k] = !!on_;
      const pos = narrow ? "" : `left:${x}px;top:${y}px;width:${w}px;height:${hh}px;`;
      return `<div class="t ${cls}${on_ ? " on" : ""}${chg ? " chg" : ""}"${e ? ` data-e="${e}"` : ""} style="${pos}--cc:${rgb(col)};--d:${d}ms">${body}</div>`;
    };
    // keskenyen: sor a metróvonal-csomópontokkal (w / a: víz / levegő csomópont – null: nincs, false: áll, szín: működik); szélesen: a vászonra
    const put = (html, w = null, a = null, src = false) => (narrow ? rows.push({ html, w, a, src }) : out.push(html));
    return { narrow, prev, nowOn, out, rows, tile, put };
  }

  // ---- hős sáv: az Agy által hozott döntés, a kérő szobák, a mód és az engedélyek (chipek) ----
  _renderHero(c, g) {
    const { S, st, on, at, mode, brain, heatMode, coolMode, outTemp, stoveTemp, dump, wood, afterRun, mixedActive, tariff, frost, gasOk, acHeatOk, acCoolOk, woodCol } = c;
    const { prev, nowOn, out } = g;
    // éjszakai mód – sensor.heating_night_limit: a most érvényes határ (°C) vagy „ki”; a szobáé: <igény>.ejszakai
    const nightLim = parseFloat(st(Ent.heatingNightLimit)), nightAct = isFinite(nightLim), nightAttr = S(Ent.heatingNightLimit)?.attributes || {};
    const nightPaused = nightAct && (nightAttr.kivetelek || []).includes("mind"), nightOn = nightAct && ROOMS.some((r) => r.demand && at(r.demand, "ejszakai") === true);

    // ---- hős sáv ----
    const fault = on(Ent.heatingFault), brainColor = HVAC_STATE_COLORS[brain], hc = fault ? COL.crit : COL[brainColor] || COL.off;
    const askers = ROOMS.filter((r) => r.demand && ["futes_igeny", "rasegites_kell", "hutes_igeny"].includes(st(r.demand)))
      .map((r) => { const v = -(at(r.demand, "hiany") ?? 0); return `${r.n} ${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v))}°`; });
    // A „Minden szoba a célhőfokán” csak elérhető igény-szenzoroknál igaz (HA-indulás / sablon-újratöltés alatt mind unavailable)
    const demandRooms = ROOMS.filter((r) => r.demand), naR = demandRooms.filter((r) => NA(st(r.demand)));
    const sub = fault ? `Hiba: ${at(Ent.heatingFault, "hibak") || ""}` : askers.length ? `${askers.length} szoba kér · ${askers.join(" · ")}`
      : mode === "Kikapcsolva" ? "A fűtés és a hűtés ki van kapcsolva" : naR.length === demandRooms.length ? "A szobák adatai most nem érhetők el"
        : naR.length ? `${naR.length} szoba adata nem érhető el · a többi a célhőfokán`
          // éjszakai módban a szobák nem a saját céljukon, hanem az éjszakai határ fölött vannak
          : nightOn ? `Éjszakai mód · minden szoba ${num(nightLim)}° fölött (vagy a saját célján)` : "Minden szoba a célhőfokán";
    const iconHero = HVAC_STATE_ICONS[brain] || "mdi:help-circle-outline", heroAnim = /fan/.test(iconHero) ? "fan" : /fire/.test(iconHero) ? "flame" : "";
    const segs = [["Fűtés", "Fűtés", "mdi:fire"], ["Hűtés", "Hűtés", "mdi:snowflake"], ["Kikapcsolva", "Ki", "mdi:power"]];
    const acChip = heatMode ? (acHeatOk ? ["fűthet", 1] : [`tiltva · ${mixedActive ? "fa ég" : frost ? "fagy" : !tariff ? "nincs szezon" : "?"}`, 0])
      : coolMode ? (acCoolOk ? ["hűthet", 1] : ["tiltva · kint 24° alatt", 0]) : ["ki", 0];
    const gasChip = heatMode ? (gasOk ? ["fűthet", 1] : [`tiltva · ${mixedActive ? "fa ég" : "kint meleg"}`, 0]) : ["nem kell", 0];
    const woodChip = dump ? [`VÉSZ ${num(stoveTemp, 0)}°`, 1] : wood ? [`ég · ${num(stoveTemp, 0)}°`, 1] : afterRun ? ["utóidő", 1] : [`${num(stoveTemp, 0)}°`, 0];
    const chips = [["Klíma", acChip, coolMode ? COL.cool : COL.heat, coolMode ? "mdi:snowflake" : "mdi:air-conditioner", "binary_sensor.house_state_9"],
      ["Gáz", gasChip, COL.gas, "mdi:gas-burner", "binary_sensor.house_state_7"],
      ["Fa", woodChip, woodCol, "mdi:pine-tree-fire", Ent.mixedStoveTemp],
      ["Kint", [`${num(outTemp, 1)} °C`, 1], COL.cover, "mdi:thermometer", Ent.outdoorTemp]];
    // éjszakai mód – amíg él a határ: „Éjjel · 21,0 °C” (a reggeli felfutás alatt „Reggel · 21,5 °C”); fa-üzemben és ha ma szünetel: halvány
    if (nightAct) chips.push([nightAttr.fazis === "felfutas" ? "Reggel" : "Éjjel", [nightPaused ? "ma szünetel" : mixedActive ? `${num(nightLim)} °C · fa ég` : `${num(nightLim)} °C`, nightOn ? 1 : 0],
      COL.night, "mdi:weather-night", Ent.heatingNightLimit]);
    // figyelmeztetés: „Ablak · Dolgozószoba” (több szobánál a darabszám), hogy a chipsor kiférjen
    const PRB = { ablak_nyitva: ["Ablak", "mdi:window-open-variant"], nincs_adat: ["Nincs adat", "mdi:thermometer-off"], tiltva: ["Tiltva", "mdi:cancel"] };
    const problems = ROOMS.filter((r) => r.demand && PRB[st(r.demand)]);
    if (problems.length) { const [l, i] = PRB[st(problems[0].demand)];
      chips.push([problems.length > 1 ? "Figyelem" : l, [problems.length > 1 ? `${problems.length} szoba` : problems[0].n, 1], COL.warn, i, "sensor.house_sensor_21", "warn"]); }
    const heroOn = !!brainColor || fault, heroChg = prev && "hero" in prev && prev.hero !== heroOn;
    nowOn.hero = heroOn;
    out.push(`<div class="t hero${heroOn ? " on" : ""}${heroChg ? " chg" : ""}" style="--cc:${rgb(hc)};--d:0ms">` +
      `<div class="orb ${heroAnim}" data-e="sensor.hvac_central">${icon(iconHero)}</div>` +
      // elérhetetlen döntésnél „Nem elérhető” a nyers „unavailable” / „unknown” helyett; a hiba alcíme koppintható (teljes lista)
      `<div class="ht"><h2>${E(NA(st("sensor.house_enum")) ? "Nem elérhető" : st("sensor.house_enum"))}</h2>` +
      `<div class="hs${fault ? " crit" : ""}"${fault ? ` data-e="binary_sensor.unit_5" title="${E(sub)}"` : ""}>${E(sub)}</div></div>` +
      // mode_select: false → a sáv elmarad (a választó a Beállítások oldalon van)
      (this._c.mode_select === false ? "" : `<div class="seg" data-e="input_select.house_mode">${segs.map(([v, l, i]) => `<span class="${mode === v ? "on" : ""}">${icon(i)}${l}</span>`).join("")}</div>`) +
      `<div class="chips">${chips.map(([l, [v, a], c, i, e, x]) => `<div class="chip${a ? "" : " off"}${x ? " " + x : ""}" data-e="${e}" style="--cc:${rgb(c)}"><span class="ci">${icon(i)}</span>` +
        `<span><span class="sub">${l} · </span><b>${E(v)}</b></span></div>`).join("")}</div></div>`);
  }

  // a szakaszcímkék
  _renderLabels(g) {
    const { narrow, out, put } = g;
    // címkék
    if (narrow) put(`<div class="lbl">Hőforrások</div>`);
    else out.push(`<div class="lbl" style="left:4px;top:212px;--d:60ms">Hőforrások</div><div class="lbl" style="left:${RX + 4}px;top:176px;--d:60ms">Szobák · földszint</div>` +
      `<div class="lbl" style="left:${RX + 4}px;top:502px;--d:60ms">Emelet</div><div class="lbl" style="left:${XT - 40}px;top:176px;font-size:10.5px;letter-spacing:1px;--d:60ms">Radiátorkör</div>`);
  }

  // ---- hőforrások: vegyes kazán, gázkazán, a klímák (bennük a döntés: zóna szobái, kizárás, 30 perces várakozás, rásegítés oka) ----
  _renderSources(c, g) {
    const { st, on, at, brain, heatMode, coolMode, stoveTemp, dump, wood, afterRun, gasOn, woodCol, acs } = c;
    const { narrow, tile, put } = g;
    // ---- hőforrások ----
    const assist = on("binary_sensor.house_state_5"), gasDemand = on("binary_sensor.house_state_4");
    const assistWhy = ROOMS.some((r) => r.demand && at(r.demand, "rasegites") === true) ? "nagy hiány" : (at("binary_sensor.house_state_5", "lassu_szobak") || []).length
      ? "60 perc alatt sem ért célba" : on("binary_sensor.house_state_6") ? "a klíma nem éri el" : "";
    const tMin = minsLeft(at("timer.kazan_timer_2", "finishes_at")), tBl = minsLeft(at("timer.kazan_timer", "finishes_at"));
    const gasAskers = ROOMS.filter((r) => r.demand && at(r.demand, "gaz_futes") === true).map((r) => r.n);
    (narrow ? ["wood", "gas", "unit_4", "foldszint", "emelet"] : ["unit_4", "foldszint", "wood", "gas", "emelet"]).forEach((k, i) => {
      const y = SRC[k], d = 120 + i * 70;
      if (k === "wood") {
        const t = parseFloat(stoveTemp);
        put(tile(k, "src", wood || afterRun, woodCol, Ent.mixedStoveTemp, 0, y, SW, SH, d,
          disk(`<span class="nm">${num(stoveTemp, 0)}°</span>`, { p: isFinite(t) ? t / 90 : 0, ticks: [45 / 90, 85 / 90] }) +
          txt("Vegyes kazán", dump ? "vészhőelvezetés" : wood ? "ég · hőelvezetés" : afterRun ? "utóidő · célhők vissza" : "nem ég",
            dump ? ["minden radiátor max. célhőn", "crit"] : wood ? [heatMode ? `célhőfokok +${num(woodRaise(st(Ent.heatingWoodRaise)))} °C · radiátorkör` : "célok változatlanok · radiátorkör", "c"] : on(Ent.heatingWoodBurnout) ? ["elhaló tűz – a fa-üzem véget ért"]
              : !on(Ent.heatingBoilerProbeValid) ? ["szonda: nincs érvényes adat", "warn"] : ["fa-üzem 45 °C-tól · vész 85-től"])), wood && woodCol, null, true);
      } else if (k === "gas") {
        const gs = st(Ent.gasBoiler), blk = st("timer.kazan_timer") === "active", minF = st("timer.kazan_timer_2") === "active";
        const l3 = brain === "HEAT_GAS" ? ["egyedül fűt (nincs klímaigény)", "c"] : brain === "HEAT_HYBRID" ? [`rásegít: ${assistWhy || "a klíma mellé"}`, "c"]
          : gasDemand && brain === "HEAT_AIR" ? ["igény van – előbb a klíma próbál", "warn"] : gs === "unavailable" ? ["a relé nem elérhető", "crit"]
          : blk ? [`pihenő még ${tBl ?? "?"} perc`] : gasAskers.length ? [`kéri: ${gasAskers.join(", ")}`] : ["nincs gázigény"];
        put(tile(k, "src", gasOn, gs === "unavailable" ? COL.crit : COL.gas, Ent.gasBoiler, 0, y, SW, SH, d,
          disk(icon(gasOn ? "mdi:fire" : "mdi:water-boiler"), { cls: "flame", p: gasOn ? (minF && tMin != null ? 1 - tMin / 5 : 1) : blk && tBl != null ? 1 - tBl / 10 : null }) +
          txt("Gázkazán", gasOn ? (minF ? `fűt · min. futás még ${tMin ?? "?"} p` : "fűt · radiátorkör") : gs === "unavailable" ? "nem elérhető" : assist ? "indul…" : "áll", l3)), gasOn && COL.gas, null, true);
      } else {
        const a = acs.find((x) => x.id === k), tt = at(a.e, "temperature");
        const names = a.list.map((id) => ROOM[id].n), excludedNames = a.excluded.map((id) => ROOM[id].n);
        let l3 = excludedNames.length ? [`${excludedNames.join(", ")}: nem éri el → gáz`, "warn"] : a.zoneOn && !a.run ? ["igény van – az Agy most nem indítja", "warn"]
          : names.length ? [`→ ${names.join(", ")}`, "c"] : [a.sub];
        if (k === "foldszint") {
          const boostOn = on(coolMode ? "binary_sensor.house_state_12" : "binary_sensor.house_state_8");
          const ota = Date.parse(at("sensor.house_sensor_10", coolMode ? "nappali_hutes_ota" : "nappali_futes_ota"));
          // Csak akkor ígér indulást, ha a hiány el is indítaná, és a 30 perc még nem telt le
          const minutesLeft = 30 - Math.floor((Date.now() - ota) / 60000);
          const wouldStart = coolMode || +at("sensor.room_demand_nappali", "hiany") >= 0.3;
          if (!boostOn && minutesLeft > 0 && wouldStart && !excludedNames.length) l3 = [`nappali: ${minutesLeft} perc múlva besegít`, "warn"];
        }
        put(tile(k, "src", a.run, a.s === "unavailable" ? COL.crit : a.col, a.e, 0, y, SW, SH, d,
          disk(icon(a.run ? "mdi:fan" : "mdi:air-conditioner"), { cls: "fan", spin: a.run }) +
          txt(a.n, a.run ? `${a.s === "cool" ? "hűt" : "fűt"} · ${num(tt, tt % 1 ? 1 : 0)} °C` : a.s === "unavailable" || a.s === "unknown" ? "nem elérhető" : a.s && a.s !== "off" ? a.s : "ki", l3)), null, a.run && a.col, true); // unknown is
      }
    });
  }

  // ---- szobák: hőfok, cél, igény; termosztát nélküli szobánál csak a radiátor ----
  _renderRooms(c, g) {
    const { st, on, at, radCol, acs, acOf } = c;
    const { narrow, tile, put } = g;
    // ---- szobák ----
    ROOMS.forEach((r, j) => {
      if (narrow && j === 0) put(`<div class="lbl">Szobák · földszint</div>`);
      if (narrow && r.id === "dolgozoszoba") put(`<div class="lbl">Emelet</div>`);
      const radOnR = on(r.rad), ra = acOf(r.id), d = 260 + j * 55;
      const ic = (i, l, c, cls = "") => `<span class="ic${l ? ` lit ${cls}` : ""}" style="--ic:${rgb(c)}">${icon(i)}</span>`;
      const ics = `<div class="ics">${ic("mdi:radiator", radOnR, radCol)}${r.demand ? ic("mdi:fan", ra.length > 0, ra[0]?.col || COL.heat, "fan") : ""}</div>`;
      if (!r.demand) {
        put(tile(r.id, "room", radOnR, radCol, r.rad, RX, r.y, RW, RH, d,
          `<span class="ic big-ic${radOnR ? " lit" : ""}" style="--ic:${rgb(radCol)}">${icon("mdi:radiator")}</span>` +
          // Szélesen a megjegyzés a második sorba kerül – a 68 px-es csempébe nem fér ki három sor (a „nincs termosztát” kilógna)
          (narrow ? txt(r.n, radOnR ? "a radiátorok melegek" : "radiátor hideg", [r.note])
            : txt(r.n, `${radOnR ? "radiátorok melegek" : "radiátor hideg"}${r.note ? ` · ${r.note}` : ""}`))), radOnR && radCol, null);
        return;
      }
      // elérhetetlen igény-szenzornál „nem elérhető”
      const s = st(r.demand), [lab, k] = DEMAND_LABELS[s] || (NA(s) ? ["nem elérhető", "off"] : [s, "off"]), hi = at(r.demand, "hiany"), ak = at(r.demand, "aktualis"), ce = at(r.demand, "cel");
      // éjszakai mód – a „cel” a hatásos cél (éjjel az éjszakai határ): „éjjel 21,0°”; a határ fölött lévő, nem kérő szoba címkéje „éjszakai mód”
      const night = at(r.demand, "ejszakai") === true, nightIdle = night && s === "nincs_igeny";
      const excludedNow = acs.some((a) => a.excluded.includes(r.id)), kc = excludedNow ? COL.warn : nightIdle ? COL.night : COL[k] || COL.off;
      const pillT = excludedNow ? "klíma nem éri el → gáz" : (k === "heat" || k === "crit") && typeof hi === "number" ? `${lab} · ${num(hi)}°`
        : k === "cool" && typeof hi === "number" ? `${lab} · ${num(-hi)}°` : nightIdle ? "éjszakai mód" : lab;
      // A hőfok színe az Agy döntését követi – „célban” mellett nem narancs (az Agy tűrése nagyobb a 0,2°-nál)
      const tc = k === "heat" || k === "crit" ? COL.heat : k === "cool" ? COL.cool : "";
      put(tile(r.id, "room", k !== "ok" && k !== "off", kc, r.demand, RX, r.y, RW, RH, d,
        `<div class="tv"><span class="bg"${tc ? ` style="color:${tc}"` : ""}>${num(ak)}°</span><span class="cl">${night ? "éjjel" : "cél"} ${num(ce)}°</span></div>` +
        `<div class="tx"><b>${E(r.n)}</b><span class="pl" style="--kc:${rgb(kc)}">${E(pillT)}</span></div>` + ics), radOnR && radCol, ra.length ? ra[0].col : false);
    });
  }

  // keskenyen a metróvonal, mindkét elrendezésben a jelmagyarázat
  _renderLegend(c, g) {
    const { radCol, acs } = c;
    const { narrow, out, rows } = g;
    // keskenyen: a metróvonal – sínenként az első működő forrástól az utolsó kiszolgált szobáig világít (a sor felső / alsó fele külön)
    const railHtml = () => {
      const wc = radCol, ac = acs.find((x) => x.run)?.col || COL.heat;
      const span = (key) => { const ss = rows.map((r, i) => (r.src && r[key] ? i : -1)).filter((i) => i >= 0), es = rows.map((r, i) => (!r.src && r[key] ? i : -1)).filter((i) => i >= 0);
        return ss.length && es.length ? [Math.min(...ss), Math.max(...es)] : null; };
      const sw = span("w"), sa = span("a");
      const half = (sp, i, top) => sp && (top ? sp[0] < i && i <= sp[1] : sp[0] <= i && i < sp[1]);
      return rows.map((r, i) => `<div class="mr"><div class="gu" style="--wc:${wc};--ac:${ac}">` +
        `<i class="rl w t${half(sw, i, 1) ? " on" : ""}"></i><i class="rl w b${half(sw, i, 0) ? " on" : ""}"></i>` +
        `<i class="rl a t${half(sa, i, 1) ? " on" : ""}"></i><i class="rl a b${half(sa, i, 0) ? " on" : ""}"></i>` +
        (r.w !== null ? `<b class="nd w${r.src ? " s" : ""}${r.w ? " on" : ""}"${r.w ? ` style="--c:${r.w}"` : ""}></b>` : "") +
        (r.a !== null ? `<b class="nd a${r.src ? " s" : ""}${r.a ? " on" : ""}"${r.a ? ` style="--c:${r.a}"` : ""}></b>` : "") + `</div>${r.html}</div>`).join("");
    };
    // jelmagyarázat
    const sm = (col, air, t) => `<span><svg viewBox="0 0 28 10"><path class="p ${air ? "lf air" : "lf"}" d="M2 5h24" style="--c:${col}"/></svg>${t}</span>`;
    if (narrow) out.push(railHtml() + `<div class="lgd"><span><i style="background:${COL.gas}"></i>víz – radiátorkör (gáz vagy fa)</span>` +
      `<span><i style="background:repeating-linear-gradient(${COL.heat} 0 3px, transparent 3px 7px)"></i>levegő – klíma</span><span style="flex-basis:100%">Koppints bármelyik elemre a részletekért.</span></div>`);
    else out.push(`<div class="lgd" style="--d:600ms">${sm(COL.wood, 0, "fa")}${sm(COL.gas, 0, "gáz")}${sm(COL.dump, 0, "vész")}${sm(COL.heat, 1, "klíma fűt")}${sm(COL.cool, 1, "klíma hűt")}` +
      `<span><svg viewBox="0 0 28 10"><path class="p il" d="M2 5h24"/></svg>most nem megy</span><span style="flex-basis:100%">A cső akkor világít, ha a hő tényleg arra megy. Koppints bármelyik elemre a részletekért.</span></div>`);
  }
}
defineElement("house-heating-flow-card", HouseHeatingFlowCard, { name: "Fűtés folyamatábra (Nappali)", description: "A fűtés / hűtés döntése és hőárama: Agy, engedélyek, hőforrások, szobák" });
