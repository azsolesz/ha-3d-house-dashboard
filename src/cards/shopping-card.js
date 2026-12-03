import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { defineElement, navigate, callService, subscribeMessage, hasSubscribe } from "../common/ha-compat.js";
import { shake, bindTapFx, FX_CSS, play, pop, burst, sparks, attention, leave, roll, EASE, calm } from "../common/animations.js";
import { HOST_TOKENS_CSS, bindScrollFade } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { closeButtonCss } from "../common/popup-chrome.js";
import { iconSvg, ICON_CSS } from "../common/icons.js";

// =====================================================================================================================
// house-shopping-card – bevásárlási javaslatok a lista fölé: beviteli mező, gépelés közben a korábbi termékekből ajánl, alatta „Gyakran vesszük” gombok gyakoriság szerint; ami
// már a listán van, azt nem ajánlja. Koppintás / Enter: todo.add_item. Tanulás: a HA bevásárlólistája a megvett (kipipált) tételeket megtartja, újra felírva új tétel lesz – a
// kipipált előfordulások száma + a kiinduló gyakoriság (seed) adja a sorrendet. Beállítás: { type: custom:house-shopping-card, entity: todo.house_todo_2, seed_items?: [{ nev,
// db }], seed?: <url>, max_chips?: 14, close?,
//              list?: true, cart_hours?: 3, category_overrides?: { "Kuki": "nasi" }, store?: true, cart_entity?: sensor.house_sensor_2,
//              category_entity?: todo.house_todo }
// A kiinduló gyakoriság a beállításban van (seed_items) – a háztartás bevásárlási szokásai nem kerülhetnek a bejelentkezés nélkül olvasható /local alá; a seed URL a próbaoldal
// kitalált listájához való (www/house/test/test-gyakorisag.json). close – ✕ a kereső mellett, mint a house-doorbell-card close-a: útvonalnál („/dashboard-main/fooldal”) oda
// navigál (a Bevásárlás nézetből – a „Bevásárlólista” értesítés célja – a kioszk módban nincs fejléc és lapozás, így nem lenne visszaút), entitásnál (input_boolean) kikapcsolja
// (browser_mod ablak zárása automatizmussal). A főoldal Bevásárlás-ablakában nincs megadva (ott az ablak saját ✕-e zár). list: true – a kártya maga rajzolja a listát is (a HA
// gyári todo-list kártyájának „kipipáltak törlése” pontja a tanulás alapját, a kipipált tételeket is törölné, ezért nem azt használjuk). A lista:
//   - csoportok bolti sorrendben (zöldség → pékáru → hús → tejtermék → fagyasztott → kamra → nasi → ital → baba → háztartás → egyéb), a kategória a termék nevéből (KEYWORDS; a konfig category_overrides-a felülírja: termék → kategória-azonosító);
//   - sorra koppintva kipipál (a kör megtelik, a sor kiúszik, a többi a helyére csúszik), alul „Visszavonás” buborék; a most kipipáltak a „Kosárban” szakaszba kerülnek (cart_hours óráig, eszközönként – localStorage), onnan egy koppintással visszakerülnek a listára;
//   - mennyiség: a tétel nevének végén „×N” (a HA bevásárlólistájának nincs leírás-mezője: supported_features 15); felírásnál a „2 kenyér”, „2x kenyér”, „kenyér x2” alak is jó; a gyakoriság a mennyiség nélküli névre gyűlik;
//   - a sor ceruzája: átnevezés, −/+ mennyiség, törlés (visszavonható); a már listán lévő termék újra felírva nem duplázódik, a sora felvillan;
//   - a lista kiürülésekor „Minden megvan” szikrákkal. Adat azonnal látszik (nincs belépő mozgás), csak a változás animál.
//   A „Gyakran vesszük” sor list: true mellett egysoros, vízszintesen görgethető (a lista a fő tartalom); list nélkül tördelt rács.
//   - a kipipált sorok a helyükön maradnak áthúzva, és együtt úsznak ki, ha SETTLE_MS-ig nem nyúltak a listához (nem soronként: gyors pipálásnál a lista elugrana az ujj alól); a kipipált sorra koppintva visszavonható;
//   - széles kártyán (≥ 520 px, tablet ablak) a gyakori gombok két sorban tördelve, keskenyen (telefon) egy húzható sorban;
//   - store: true (a telefonos Bevásárlás nézet) – bolti mód: a kereső és a gyakoriak egy „Felírás” gomb mögött, a ceruzák rejtve;
//   - szerkesztés hosszú nyomással is (HOLD_MS); a szerkesztőben csoportválasztó (a javítás a category_entity todo-listába kerül „kulcs=azonosító” tételként – közös minden eszközön; entitás nélkül localStorage);
//   - cart_entity: a közös Kosár (sensor, attribútum cart: { uid: időbélyeg mp }) – a HA oldalán számolódik (templates/bevasarlas.yaml), így a telefonon kipipált tétel a tableten is a Kosárban látszik; a kártya a saját koppintását a válaszig helyben mutatja (_cl, 15 mp);
//   - fejléc: „Még 16 · 1 a kosárban”; üres lista: „Üres a lista”, „Minden megvan” csak ha van mi a kosárban; a sorok billentyűzettel is elérhetők (Tab, Enter / szóköz), látható fókusz; az üres pipakör világosabb (3:1 fölött).
// =====================================================================================================================
export const itemKey = (s) => String(s || "").trim().toLocaleLowerCase("hu").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
export const capitalizeItem = (s) => { const t = String(s || "").trim().replace(/\s+/g, " "); return t.charAt(0).toLocaleUpperCase("hu") + t.slice(1); };

// mennyiség a névben. „Kenyér ×2” / „Kenyér x 2” / „2× kenyér” / „2x kenyér” / „2 db kenyér” / „2 kenyér” → { name: "Kenyér", qty: 2 }. Mértékegység
// után nem mennyiség (a „100 g sajt” neve marad); a „Pelenka 4-es” sem az (kötőjel). qty: 1–99.
const UNIT = /^(g|dkg|dag|kg|l|dl|cl|ml|cm|m|csomag|doboz|üveg|zacskó)\b/i;
export function parseItem(s) {
  let t = String(s || "").trim().replace(/\s+/g, " "), q = 1, m;
  if ((m = t.match(/^(.*\S)(?:\s*×|\s+x)\s*(\d{1,2})$/i))) { t = m[1]; q = +m[2]; }
  else if ((m = t.match(/^(\d{1,2})\s*(?:×|x|db\.?)?\s+(\S.*)$/i)) && !UNIT.test(m[2])) { q = +m[1]; t = m[2]; }
  else if ((m = t.match(/^(.*\D)\s+(\d{1,2})\s*(?:×|x|db\.?)$/i))) { t = m[1]; q = +m[2]; }
  return { name: capitalizeItem(t), qty: Math.min(99, Math.max(1, q || 1)) };
}
export const formatItem = (name, qty) => (qty > 1 ? `${name} ×${qty}` : name);
const baseKey = (s) => itemKey(parseItem(s).name);

// ---- kategóriák ----
// CATEGORIES: a megjelenés sorrendje (a bolti útvonal). KEYWORDS: a felismerés sorrendje – az első találat dönt, ezért a konkrétabb előbb
// (fagyasztott borsó → fagyasztott, nem zöldség; Domestos törlőkendő → háztartás, nem baba; Lay's sajtos → nasi, nem tejtermék). Kulcsszó:
// ékezet nélkül, kisbetűvel; a név valamelyik szavának eleje (≥ 5 betűnél a név bármely része); „=szó”: csak a teljes szó.
const CATEGORIES = [
  { id: "zoldseg", n: "Zöldség, gyümölcs", i: "leaf" }, { id: "pek", n: "Pékáru", i: "chef-hat-minimalistic" },
  { id: "hus", n: "Hús, felvágott", i: "bone" }, { id: "tej", n: "Tejtermék, tojás", i: "fridge" },
  { id: "fagy", n: "Fagyasztott", i: "snowflake" }, { id: "kamra", n: "Kamra, konzerv", i: "box" },
  { id: "nasi", n: "Nasi, édesség", i: "cookie" }, { id: "ital", n: "Italok", i: "bottle" },
  { id: "baba", n: "Baba", i: "hand-heart" }, { id: "haztartas", n: "Háztartás, drogéria", i: "broom" },
  { id: "egyeb", n: "Egyéb", i: "bag" },
];
/** @type {[string, string[]][]} */
const KEYWORDS = [
  ["fagy", "fagyasztott fagyi jegkrem mirelit =jeg jegkocka"],
  ["tej", "joghurt oikos kefir tejberizs puding skyr"], // a tejtermék biztos jelei előre: „Oikos joghurt (kekszes)” ne a nasihoz kerüljön
  ["haztartas", "domestos kukas kukazsak szemetes szemeteszsak ruhaillat illatosito mosogat portalanito =elem elemek mosopor mososzer mosogel oblito =wc toalettpapir papirtorlo zsebkendo szalveta folia " +
    "sutopapir fogkrem fogkefe fogselyem sampon balzsam tusfurdo szappan dezodor spray tisztito szivacs ivopohar pohar izzo gyertya zacsko uzsonnas felmos " +
    "ablaktorlo hypo sidolux =cif =jar vanish ariel lenor persil calgon fertotlenito legfrissito borotva betet tampon"],
  ["baba", "pelenka cumi popsi torlokendo neogranormon tapszer tejital bebi hipp babapiskota babakeksz babaetel pampers huggies fultisztito vattakorong vattapalcika baba pelanka"],
  ["nasi", "chips =lay pringles nasi keksz csoki csokolade kinder dormi gumicukor cukorka nyaloka popcorn nachos perec ropi milka muzliszelet sutemeny torta bonbon haribo oreo 7days"],
  ["ital", "=viz asvanyviz szodaviz icetea jegestea =cola kola pepsi fanta sprite udito =sor =bor pezsgo juice dzsusz szorp =tea teafilter kave itoka innivalo =ital energiaital " +
    "narancsle almale gyumolcsle multivitamin limonade tonic"],
  ["kamra", "konzerv liszt cukor =so olaj ecet teszta spagetti makaroni penne tarhonya rizs majonez ketchup mustar szosz fuszer =bors fokhagymapor paprikapor orolt " +
    "baberlevel oregano bazsalikom kakukkfu fahej nutella lekvar =mez kakao muzli zabpehely pehely leveskocka alaple puree morzsa eleszto sutopor vanilia " +
    "olajbogyo csicseriborso lencse =bab tonhal szardinia pesto passata kuszkusz bulgur gries buzadara =dara mogyorovaj"],
  ["pek", "kenyer kifli zsemle bagett kalacs pogacsa kakaoscsiga croissant tortilla pita toast bukta brios"],
  ["tej", "=tej tejes tejfol tejszin joghurt oikos kefir sajt trapista mozzarella parmezan feta cheddar gouda turo =vaj vajkrem margarin =rama tojas mascarpone gorog"],
  ["hus", "=hus husos daralt csirke pulyka sertes diszno marha borju comb mell karaj tarja oldalas kolbasz virsli szalami sonka felvagott bacon szalonna majkrem pastetom " +
    "=hal halrud lazac cordon rantott fasirt debreceni parizsi hamburger gyros kebab csevap"],
  ["zoldseg", "zoldseg gyumolcs alma banan narancs mandarin citrom =lime szolo korte barack eper malna afonya kivi ananasz dinnye avokado mango grapefruit paprika " +
    "paradicsom uborka krumpli burgonya hagyma fokhagyma repa salata kaposzta brokkoli karfiol cukkini padlizsan gomba csiperke borso retek petrezselyem kapor " +
    "spenot =tok sutotok kukorica zeller gyomber"],
].map(([id, s]) => [id, s.split(/\s+/).filter(Boolean)]);
const CAT_BY_ID = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, { ...c, o: i }]));
export function categoryOf(name, overrides = {}) {
  const k = itemKey(name), ov = overrides[k];
  if (ov && CAT_BY_ID[ov]) return CAT_BY_ID[ov];
  const flat = k.replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(), words = flat.split(" ");
  for (const [id, kws] of KEYWORDS) {
    for (const kw of kws) {
      const hit = kw[0] === "=" ? words.includes(kw.slice(1)) : words.some((w) => w.startsWith(kw)) || (kw.length >= 5 && flat.includes(kw));
      if (hit) return CAT_BY_ID[id];
    }
  }
  return CAT_BY_ID.egyeb;
}

const ic = (n) => iconSvg(n);
const SETTLE_MS = 1500; // a kipipált sorok ennyi nyugalom után úsznak ki együtt (közben a lista nem mozdul az ujj alatt)
const HOLD_MS = 500;    // hosszú nyomás: szerkesztés
const WIDE_PX = 520;    // ettől a szélességtől a gyakori gombok két sorban tördelve
const TOAST_MS = 6000;

export class HouseShoppingCard extends HouseCard {
  setConfig(c) {
    if (!c.entity) throw new Error("entity kell (todo.*)");
    this._c = { seed: null, max_chips: c.list ? 24 : 14, max_match: 8, cart_hours: 3, ...c };
    this._items = null;
    this._seed = {};
    this._ov = new Map();      // uid → optimista állapot a válaszig: checking (a pipa animál) | done | open | gone (törölve)
    this._busy = new Map();    // uid → a futó hívás ígérete (a visszavonás ezt várja meg, hogy a sorrend biztos legyen)
    this._prev = null;         // az előző lista állapotai (uid → status): a máshol kipipált tételek is a Kosárba kerülnek
    this._edit = null;         // { uid, name, qty } – a szerkesztett sor
    this._toast = null;
    this._ovrCfg = Object.fromEntries(Object.entries(c.category_overrides || {}).map(([k, v]) => [itemKey(k), String(v)]));
    this._catItems = null;     // a category_entity tételei („kulcs=azonosító”)
    this._cl = new Map();      // közös kosárnál: a saját koppintás a szenzor válaszáig (uid → ±időbélyeg; negatív: kivéve)
    this._mergeOvr();
    // új konfignál új feliratkozás (különben a lista üres maradna a következő változásig, más entitásnál a régit követné)
    this._unsubscribe();
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    const L = !!this._c.list, S = L && !!this._c.store;
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      .in { display: flex; align-items: center; gap: 8px; height: 48px; padding: 0 6px 0 16px; box-sizing: border-box; border-radius: 999px;
        border: 1px solid var(--house-line, rgba(255,255,255,.09)); transition: border-color .2s, background .2s;  border-color: transparent; background: var(--d-raised); }
      .in:focus-within {  border-color: transparent; background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); }
      .in ha-icon { --mdc-icon-size: 20px; flex: none; }
      input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: #eef1f5; font: inherit; font-size: 16px; }
      .add { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; border: 0; cursor: pointer;
        --mdc-icon-size: 20px; transition: transform .12s, opacity .2s; }
      .add ha-icon { color: inherit; }
      /* a 36 px-es „+” 48 px-es érintési felületet kap (a kapszula magasságáig), a látvány nem változik */
      .add { position: relative;  background: rgba(var(--d-accent), .2); color: rgb(var(--d-accent)); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); } .add::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; } .add:disabled::after { display: none; }
      /* a kereső és a bezáró ✕ egy sorban (✕ nélkül a sor a régi kereső) */
      .top { display: flex; align-items: center; gap: 8px; } .top .in { flex: 1; min-width: 0; }
      ${closeButtonCss(".x")} /* a felugró ablakok közös bezárója (common/popup-chrome.js) */
      .x ha-icon { color: inherit; }
      .add:disabled { cursor: default;  opacity: .35; background: var(--d-raised); color: #fff; box-shadow: none; }
      .add:not(:disabled):active { transform: scale(.9); }
      .t { text-transform: uppercase;  margin: 18px 4px 10px; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .t:empty, .chips:empty { display: none; }
      .t:empty + .chips { margin-top: 12px; }
      .chips { display: flex; flex-wrap: wrap;  gap: 10px; }
      .chip { display: inline-flex; align-items: center; gap: 6px; box-sizing: border-box; border-radius: 999px; cursor: pointer;
        border: 1px solid var(--house-line, rgba(255,255,255,.09)); color: #eef1f5; font: inherit; font-weight: 500;
        --mdc-icon-size: 16px; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s, opacity .25s; white-space: nowrap; max-width: 100%; }
      .chip ha-icon { color: var(--c-accent, #e6c27a); flex: none; }
      .chip span { overflow: hidden; text-overflow: ellipsis; }
      .chip:active { transform: scale(.94);  background: var(--d-pressed); }
      .chip.new { border-style: dashed; }
      .chip.done { opacity: 0; transform: scale(.85); pointer-events: none; }
      /* a 38 px-es javaslat-chipek 46 px-es érintési felülete (a köztük lévő 8 px-es rés feléig), a látvány nem változik */
      .chip { position: relative;  height: 42px; padding: 0 16px 0 12px; border-color: transparent; background: var(--d-raised); font-size: 15px; } .chip::after { content: ""; position: absolute; inset: -4px; border-radius: inherit; }
      /* kinézet: a kereső emelt kapszula keret nélkül, gépelés közben árnyalt + gyűrű a „+” elsődleges gomb (árnyalt arany + gyűrű), a ✕ a felugró ablakok bezáró gombja; a javaslatok emelt kapszulák, a halk szakaszcímmel */
      ${HOST_TOKENS_CSS}
      .in ha-icon, input::placeholder { color: var(--d-t3); }
      .chip.new { border-color: transparent; background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .38); }
      /* a javaslat-chipeken koppintás-hullám (a közös bindTapFx; a chip pozicionált, a hullám rétege maga vág – a chip nem kap overflow: hidden-t, mert az a 46 px-es érintési felületét, a:after-t is levágná) */
      ${FX_CSS}
      ${ICON_CSS}
      /* a lista (list: true) */
      /* a „Gyakran vesszük” egy sorban, vízszintesen görgetve (a 4 px-es függőleges belső margó a chipek ::after érintési felületéé); gépelés
         közben (.wrap) a találatok tördelve. A széleken elhalványul, ha van még arra (bindScrollFade: fs / fe) */
      :host([list]:not([wide])) .chips:not(.wrap) { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 4px 4px; margin: -4px -4px; }
      :host([list]:not([wide])) .chips:not(.wrap)::-webkit-scrollbar { display: none; }
      :host([list]:not([wide])) .chips:not(.wrap) .chip { flex: none; }
      :host([list]:not([wide])) .chips.fs:not(.wrap) { -webkit-mask-image: linear-gradient(90deg, transparent, #000 28px); mask-image: linear-gradient(90deg, transparent, #000 28px); }
      :host([list]:not([wide])) .chips.fe:not(.wrap) { -webkit-mask-image: linear-gradient(270deg, transparent, #000 28px); mask-image: linear-gradient(270deg, transparent, #000 28px); }
      :host([list]:not([wide])) .chips.fs.fe:not(.wrap) { -webkit-mask-image: linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent);
        mask-image: linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent); }
      /* széles kártyán (tablet ablak) két sor tördelve; a 4 px a chipek érintési felületéé */
      :host([list][wide]) .chips:not(.wrap) { max-height: 94px; overflow: hidden; padding: 4px; margin: -4px; }
      /* bolti mód (store): a kereső és a gyakoriak a „Felírás” gomb mögött; a ceruzák rejtve (szerkesztés: hosszú nyomás) */
      .addb, .addk { display: none; align-items: center; gap: 8px; height: 48px; border: 0; border-radius: 999px; cursor: pointer; font: inherit; font-size: 16px;
        font-weight: 500; position: relative; -webkit-tap-highlight-color: transparent; transition: transform .12s; }
      .addb:active, .addk:active { transform: scale(.96); }
      .addb { flex: 1; min-width: 0; padding: 0 18px 0 14px; background: var(--d-raised); color: #eef1f5; }
      .addb .hi { font-size: 20px; color: rgb(var(--d-accent)); }
      .addk { flex: none; padding: 0 16px; background: rgba(var(--d-accent), .2); color: rgb(var(--d-accent)); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); font-weight: 600; }
      :host([store]:not([adding])) .addb { display: inline-flex; }
      :host([store][adding]) .addk { display: inline-flex; }
      :host([store]:not([adding])) .in, :host([store]:not([adding])) .t, :host([store]:not([adding])) .chips { display: none; }
      :host([store]) button.house_button_3 { display: none; }
      :host([store]) .row:not(.ed) { padding-right: 16px; }
      :host([store]:not([adding])) .lh { margin-top: 18px; }
      .row:focus-visible, .eb:focus-visible, .ctl button:focus-visible, .cats button:focus-visible, .addb:focus-visible, .addk:focus-visible, .toast button:focus-visible {
        outline: 2px solid rgb(var(--d-accent)); outline-offset: -2px; }
      /* csoportválasztó a szerkesztőben */
      .cats { display: flex; flex-wrap: wrap; gap: 6px; }
      .cats button { position: relative; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 50%; cursor: pointer; display: grid; place-items: center; font-size: 19px;
        background: var(--d-raised); color: var(--d-t2); -webkit-tap-highlight-color: transparent; transition: transform .12s; }
      .cats button::after { content: ""; position: absolute; inset: -3px; border-radius: 50%; }
      .cats button:active { transform: scale(.9); }
      .cats button.house_button_25 { background: rgba(var(--d-accent), .22); color: rgb(var(--d-accent)); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .55); }
      .cn { font-size: 13px; color: var(--d-t2); margin: -2px 2px 0; }
      .lh { display: flex; align-items: baseline; gap: 10px; margin: 24px 4px 0; }
      .lh .lt { text-transform: uppercase; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .lh .ln { margin-left: auto; font-size: 13px; color: var(--d-t2); font-variant-numeric: tabular-nums; display: inline-block; }
      .prog { height: 4px; margin: 10px 4px 0; border-radius: 2px; background: var(--d-track); overflow: hidden; }
      .prog i { display: block; height: 100%; border-radius: inherit; background: rgb(var(--d-accent)); transform-origin: left center; }
      .gh { display: flex; align-items: center; gap: 10px; margin: 20px 6px 8px; color: var(--d-t3); font-size: var(--d-label-size); font-weight: var(--d-label-weight);
        letter-spacing: var(--d-label-track); text-transform: uppercase; }
      .gh .gi { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 16px;
        background: rgba(var(--d-accent), .14); color: rgb(var(--d-accent)); }
      .gh .gc { margin-left: auto; letter-spacing: 0; font-variant-numeric: tabular-nums; }
      .row { position: relative; display: flex; align-items: center; gap: 14px; min-height: 54px; padding: 0 4px 0 16px; box-sizing: border-box; margin-top: 2px;
        background: var(--d-surface); cursor: pointer; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; transition: transform .12s; }
      .row.f { margin-top: 0; border-top-left-radius: var(--d-r-block); border-top-right-radius: var(--d-r-block); }
      .row.l { border-bottom-left-radius: var(--d-r-block); border-bottom-right-radius: var(--d-r-block); }
      .row:not(.ed):active { transform: scale(.985); background: var(--d-pressed); }
      .disc { flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font-size: 17px; color: transparent;
        box-shadow: inset 0 0 0 2px rgba(255,255,255,.5); }
      .row.chk .disc, .row.cart .disc { background: rgb(var(--d-accent)); box-shadow: none; color: #1b1608; }
      .nm { flex: 1; min-width: 0; padding: 15px 0; font-size: 16px; font-weight: 500; color: #eef1f5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .row.chk .nm, .row.cart .nm { color: var(--d-t3); text-decoration: line-through; text-decoration-color: rgba(255,255,255,.4); }
      .qty { flex: none; min-width: 36px; height: 26px; padding: 0 9px; box-sizing: border-box; border-radius: 999px; display: grid; place-items: center;
        background: rgba(var(--d-accent), .16); color: rgb(var(--d-accent)); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
      .row.chk .qty, .row.cart .qty { background: var(--d-raised); color: var(--d-t3); }
      .eb { flex: none; position: relative; width: 46px; height: 46px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--d-t3); font-size: 19px;
        display: grid; place-items: center; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .eb:active { background: var(--d-pressed); color: #eef1f5; }
      .row.cart { cursor: pointer; }
      .row.cart .eb { pointer-events: none; font-size: 18px; }
      /* szerkesztés: a sor helyén név + −/+ + Törlés + Kész */
      .row.ed { flex-direction: column; align-items: stretch; gap: 10px; padding: 12px; cursor: default; user-select: auto; -webkit-user-select: auto;
        background: rgba(var(--d-accent), .08); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .38); border-radius: var(--d-r-block); margin: 6px 0; }
      .row.ed.f { margin-top: 0; } .row.ed.l { margin-bottom: 0; }
      .en { flex: none; width: 100%; height: 46px; box-sizing: border-box; padding: 0 14px; border: 0; outline: 0; border-radius: var(--d-r-inner); background: var(--d-track);
        color: #eef1f5; font: inherit; font-size: 16px; }
      .ctl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ctl button { position: relative; height: 44px; border: 0; border-radius: 999px; cursor: pointer; font: inherit; font-size: 15px; font-weight: 500;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px; -webkit-tap-highlight-color: transparent; transition: transform .12s; }
      .ctl button:active { transform: scale(.94); }
      .ctl button .hi { font-size: 18px; }
      .step { display: inline-flex; align-items: center; border-radius: 999px; background: var(--d-raised); }
      .step button { width: 44px; padding: 0; background: none; color: #eef1f5; }
      .step button:disabled { opacity: .3; cursor: default; }
      .qv { min-width: 34px; text-align: center; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; display: inline-block; }
      .ctl .sp { flex: 1; }
      .del { width: 44px; padding: 0; background: rgba(var(--d-crit), .14); color: rgb(var(--d-crit)); }
      .ok { padding: 0 18px; background: rgba(var(--d-accent), .2); color: rgb(var(--d-accent)); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); font-weight: 600 !important; }
      .row.hit { box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .6); }
      /* üres lista */
      .empty { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-top: 18px; padding: 30px 20px 32px; border-radius: var(--d-r-block);
        background: var(--d-surface); text-align: center; }
      .empty .ei { position: relative; width: 56px; height: 56px; margin-bottom: 8px; border-radius: 50%; display: grid; place-items: center; font-size: 28px;
        background: rgba(var(--d-accent), .14); color: rgb(var(--d-accent)); }
      .empty b { font-size: 17px; font-weight: 600; color: #eef1f5; }
      .empty span:last-child { font-size: 14px; color: var(--d-t3); max-width: 300px; }
      /* visszavonás-buborék: a görgetett ablak / oldal aljához tapad */
      .toast { position: sticky; bottom: 14px; z-index: 3; display: flex; align-items: center; gap: 12px; width: max-content; max-width: 100%; box-sizing: border-box;
        margin: 18px auto 0; padding: 6px 6px 6px 18px; border-radius: 999px; background: rgba(28,32,40,.94); -webkit-backdrop-filter: var(--d-blur); backdrop-filter: var(--d-blur);
        box-shadow: 0 10px 30px rgba(0,0,0,.45), var(--d-hl); color: #eef1f5; font-size: 15px; }
      .toast[hidden] { display: none; }
      .toast .tt { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .toast button { flex: none; position: relative; height: 42px; padding: 0 16px 0 12px; border: 0; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 600;
        display: inline-flex; align-items: center; gap: 6px; background: rgba(var(--d-accent), .2); color: rgb(var(--d-accent)); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5);
        -webkit-tap-highlight-color: transparent; transition: transform .12s; }
      .toast button:active { transform: scale(.94); }
      .toast button .hi { font-size: 18px; }
    </style>
    <div class="top">${S ? `<button class="addb">${ic("add")}Felírás</button>` : ""}<div class="in"><ha-icon icon="mdi:magnify"></ha-icon><input type="text" placeholder="${L ? "Mit vegyünk? (pl. 2 kenyér)" : "Mit vegyünk?"}" autocomplete="off" enterkeyhint="done">
      <button class="add" title="Hozzáadás" disabled><ha-icon icon="mdi:plus"></ha-icon></button></div>${S ? `<button class="addk">Kész</button>` : ""}${this._c.close ? `<button class="x" title="Bezárás" aria-label="Bezárás"><ha-icon icon="mdi:close"></ha-icon></button>` : ""}</div>
    <div class="t"></div><div class="chips"></div>${L ? `<div class="lst"></div>
    <div class="toast" hidden role="status"><span class="tt"></span><button class="ub">${ic("undo-left")}Visszavonás</button></div>` : ""}`;
    this.toggleAttribute("list", L);
    this.toggleAttribute("store", S);
    this.removeAttribute("adding");
    const r = this.shadowRoot, inp = r.querySelector("input");
    inp.addEventListener("input", () => this._render());
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); this._add(inp.value); } });
    r.querySelector(".add").addEventListener("click", () => this._add(inp.value));
    r.querySelector(".x")?.addEventListener("click", () => {
      const to = String(this._c.close);
      // a közös hívón át (common/ha-compat: callService) – a HA hibájánál a ✕ megrázkódik
      if (to.startsWith("/")) navigate(to); else callService(this._hass, "input_boolean", "turn_off", { entity_id: to }, undefined, () => shake(r.querySelector(".x")));
    });
    bindTapFx(r, ".chip, .toast button, .ctl button, .addb, .addk"); // koppintás-hullám + az ikon (+) mozdulata
    r.querySelector(".chips").addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      b.classList.add("done");
      this._add(b.dataset.n, true)?.then?.((ok) => { if (!ok) b.classList.remove("done"); }); // a _add nem utasít el (true / false)
    });
    if (L) {
      const ch = r.querySelector(".chips");
      bindScrollFade(ch, true);
      // a browser_mod ablak rejtve épül: a széle-halványítás a valódi szélességnél (megnyitáskor) számolódik újra
      if (window.ResizeObserver) new ResizeObserver(() => ch.dispatchEvent(new Event("scroll"))).observe(ch);
      const lst = r.querySelector(".lst");
      lst.addEventListener("click", (e) => this._onListClick(e));
      lst.addEventListener("input", (e) => { if (e.target.matches(".en") && this._edit) this._edit.name = e.target.value; });
      lst.addEventListener("keydown", (e) => {
        if (!e.target.matches(".en")) return;
        if (e.key === "Enter") { e.preventDefault(); this._saveEdit(); } else if (e.key === "Escape") { e.preventDefault(); this._closeEdit(); }
      });
      r.querySelector(".ub").addEventListener("click", () => this._undo());
      // a sor billentyűzettel: Enter / szóköz = koppintás
      lst.addEventListener("keydown", (e) => { if (e.target.matches(".row") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.target.click(); } });
      // amíg az ujj a listán jár, a kipipált sorok nem úsznak ki; hosszú nyomás: szerkesztés
      let hold = null, at = null;
      const drop = () => { clearTimeout(hold); hold = null; };
      lst.addEventListener("pointerdown", (e) => {
        if (this._settleT) this._armSettle();
        drop();
        this._held = false;
        const row = e.target.closest(".row");
        if (!row || !e.isPrimary || e.button > 0 || row.matches(".ed, .cart, .chk") || e.target.closest(".eb")) return;
        at = [e.clientX, e.clientY];
        hold = setTimeout(() => { hold = null; this._held = true; this._openEdit(row.dataset.k); }, HOLD_MS);
      });
      lst.addEventListener("pointermove", (e) => { if (hold && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) drop(); });
      for (const t of ["pointerup", "pointercancel", "pointerleave"]) lst.addEventListener(t, drop);
      lst.addEventListener("contextmenu", (e) => { if (e.target.closest(".row:not(.ed)")) e.preventDefault(); });
      // széles / keskeny (a browser_mod ablak rejtve épül: a valódi szélesség megnyitáskor derül ki)
      if (window.ResizeObserver) new ResizeObserver(() => { const w = this.getBoundingClientRect().width; if (w) this.toggleAttribute("wide", w >= WIDE_PX); ch.dispatchEvent(new Event("scroll")); }).observe(this);
      if (S) {
        r.querySelector(".addb").addEventListener("click", () => { this.setAttribute("adding", ""); this._renderChips(); inp.focus(); });
        r.querySelector(".addk").addEventListener("click", () => { this.removeAttribute("adding"); this._clear(); });
      }
    }
    this._loadSeed();
  }

  set hass(h) {
    const first = !this._hass, ce = this._c.cart_entity, cs = ce && h?.states?.[ce];
    this._hass = h;
    if (first || !this._unsub) this._subscribe();
    if (ce && cs !== this._cartState) { this._cartState = cs; if (!first) this._renderList(); }
  }

  getCardSize() { return this._c?.list ? 8 : 3; }

  connectedCallback() {
    super.connectedCallback();
    if (this._hass && !this._unsub) this._subscribe();
    // nincs belépő mozgás (a kereső és a javaslatok azonnal látszanak)
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
    clearTimeout(this._toastT);
    clearTimeout(this._settleT);
  }

  async _loadSeed() {
    const add = (list) => { for (const x of Array.isArray(list) ? list : []) if (x?.nev) this._seed[itemKey(x.nev)] = { n: x.nev, db: +x.db || 1 }; };
    if (Array.isArray(this._c.seed_items)) add(this._c.seed_items);
    else if (this._c.seed) {
      try { const r = await fetch(this._c.seed, { cache: "no-cache" }); add(await r.json()); } catch (e) { console.warn("house-shopping-card: seed", e); }
    } else return;
    this._render();
  }

  // a lista élő követése (todo/item/subscribe): felírás, kipipálás azonnal átrendezi a javaslatokat
  _subscribe() {
    const h = this._hass;
    if (!hasSubscribe(h) || !this.isConnected) return;
    if (this._subErrAt && Date.now() - this._subErrAt < 15000) return; // sikertelen feliratkozás után 15 mp visszatartás (ne próbálja minden hass-frissítésre)
    const sub = subscribeMessage(h, (m) => { if (this._unsub === sub) { this._items = m.items || []; this._track(); this._render(); } },
      { type: "todo/item/subscribe", entity_id: this._c.entity });
    this._unsub = sub;
    // csak a saját feliratkozását törli (egy elkésett hiba ne dobja el a közben indult újat – az sosem iratkozna le)
    sub.catch((e) => { console.warn("house-shopping-card", e); if (this._unsub === sub) { this._subErrAt = Date.now(); this._unsub = null; } });
    // a csoport-javítások közös listája (ha nincs ilyen entitás, a hiba csendben marad: a beépített felismerés dolgozik)
    if (this._c.category_entity && this._c.list) {
      const sub2 = subscribeMessage(h, (m) => { if (this._unsub2 === sub2) { this._catItems = m.items || []; this._mergeOvr(); this._renderList(); } },
        { type: "todo/item/subscribe", entity_id: this._c.category_entity });
      this._unsub2 = sub2;
      sub2.catch((e) => { console.warn("house-shopping-card: kategóriák", e); if (this._unsub2 === sub2) this._unsub2 = null; });
    }
  }

  _unsubscribe() {
    this._unsub?.then((u) => u?.()).catch(() => {});
    this._unsub = null;
    this._unsub2?.then((u) => u?.()).catch(() => {});
    this._unsub2 = null;
  }

  // ---- csoport-javítások: konfig < tárolt (category_entity tételei „kulcs=azonosító”, vagy entitás nélkül localStorage) ----
  _catLocal() { try { return JSON.parse(localStorage.getItem("house-shopping-cats") || "{}") || {}; } catch (e) { return {}; } }
  _mergeOvr() {
    const m = { ...this._ovrCfg };
    if (this._c.category_entity) {
      for (const it of this._catItems || []) { const i = String(it.summary).lastIndexOf("="); if (i > 0) m[itemKey(it.summary.slice(0, i))] = it.summary.slice(i + 1).trim(); }
    } else Object.assign(m, this._catLocal());
    this._ovr = m;
  }
  _setCat(name, id) {
    const k = itemKey(name), auto = categoryOf(name, this._ovrCfg).id, ent = this._c.category_entity;
    if (!k) return;
    if (ent) {
      const old = (this._catItems || []).find((it) => { const i = String(it.summary).lastIndexOf("="); return i > 0 && itemKey(it.summary.slice(0, i)) === k; });
      const tgt = { entity_id: ent };
      if (id === auto) { if (old) callService(this._hass, "todo", "remove_item", { item: [old.uid] }, tgt); }
      else if (old) callService(this._hass, "todo", "update_item", { item: old.uid, rename: `${k}=${id}` }, tgt);
      else callService(this._hass, "todo", "add_item", { item: `${k}=${id}` }, tgt);
    } else {
      const m = this._catLocal();
      if (id === auto) delete m[k]; else m[k] = id;
      try { localStorage.setItem("house-shopping-cats", JSON.stringify(m)); } catch (e) { /* privát mód */ }
    }
    if (id === auto) delete this._ovr[k]; else this._ovr[k] = id; // azonnal látszik; a közös lista válasza megerősíti
  }

  // termékek pontszámmal: kiinduló gyakoriság + kipipált előfordulások; a listán lévők kimaradnak a mennyiség nélküli
  // névre gyűlik („Kenyér ×2” = Kenyér)
  _catalog() {
    const cat = new Map(), open = new Set();
    for (const [k, v] of Object.entries(this._seed)) cat.set(k, { n: v.n, s: v.db });
    for (const it of this._items || []) {
      const p = parseItem(it.summary), k = itemKey(p.name);
      if (!k) continue;
      if (this._eff(it) === "needs_action" || this._eff(it) === "checking") { open.add(k); continue; }
      const c = cat.get(k);
      if (c) c.s += 1; else cat.set(k, { n: p.name, s: 1 });
    }
    return [...cat].filter(([k]) => !open.has(k)).map(([k, v]) => ({ k, ...v }));
  }

  _render() {
    this._renderChips();
    if (this._c.list) this._renderList();
  }

  _renderChips() {
    const r = this.shadowRoot;
    if (!r) return;
    const q = r.querySelector("input").value, typed = parseItem(q), qk = itemKey(typed.name), cat = this._catalog();
    r.querySelector(".add").disabled = !qk;
    let list, title;
    if (qk) {
      // gépelés közben: szókezdő egyezés előbb, utána a szó belsejében; azon belül gyakoriság szerint
      const hit = cat.map((x) => ({ ...x, p: x.k.startsWith(qk) || x.k.includes(` ${qk}`) ? 0 : x.k.includes(qk) ? 1 : 9 })).filter((x) => x.p < 9);
      hit.sort((a, b) => a.p - b.p || b.s - a.s || a.n.localeCompare(b.n, "hu"));
      list = hit.slice(0, this._c.max_match);
      title = list.length ? "Javaslatok" : "";
      if (!cat.some((x) => x.k === qk) && !this._openByKey(qk)) list.push({ n: typed.name, k: qk, nw: true });
      // a beírt mennyiség a javaslatra is érvényes („2 ken” → „Kenyér ×2”)
      if (typed.qty > 1) list = list.map((x) => ({ ...x, n: formatItem(x.n, typed.qty) }));
    } else {
      list = cat.sort((a, b) => b.s - a.s || a.n.localeCompare(b.n, "hu")).slice(0, this._c.max_chips);
      title = list.length ? "Gyakran vesszük" : "";
    }
    const html = list.map((x) => `<button class="chip${x.nw ? " new" : ""}" data-n="${escapeHtml(x.n)}"><ha-icon icon="mdi:plus"></ha-icon><span>${escapeHtml(x.nw ? `„${x.n}” felírása` : x.n)}</span></button>`).join("");
    const ch = r.querySelector(".chips");
    ch.classList.toggle("wrap", !!qk);
    if (ch._h !== html) { ch.innerHTML = html; ch._h = html; if (this._c.list) ch.dispatchEvent(new Event("scroll")); }
    r.querySelector(".t").textContent = title;
  }

  // a nyitott (még megveendő) tétel a mennyiség nélküli név szerint
  _openByKey(k) {
    return (this._items || []).find((it) => { const e = this._eff(it); return (e === "needs_action" || e === "checking") && baseKey(it.summary) === k; });
  }

  _add(name, fromChip) {
    const p = parseItem(name);
    if (!itemKey(p.name) || !this._hass) return;
    const inp = this.shadowRoot.querySelector("input");
    // ha már a listán van, nem írja fel kétszer, hanem a sora felvillan; új mennyiséggel („3 kenyér”) a mennyiséget írja át
    const open = this._openByKey(itemKey(p.name));
    if (open) {
      const cur = parseItem(open.summary);
      if (p.qty > 1 && p.qty !== cur.qty) this._svc("update_item", { item: open.uid, rename: formatItem(cur.name, p.qty) });
      this._clear();
      this._flash(open.uid);
      return Promise.resolve(true);
    }
    // a meglévő termék írásmódja (a javaslatból), hogy a gyakoriság egy néven gyűljön
    const known = this._catalog().find((x) => x.k === itemKey(p.name));
    const text = formatItem(known ? known.n : p.name, p.qty);
    // a közös hívón át (common/ha-compat: callService) – a beírt tétel hibájánál a beviteli mező megrázkódik, és a szöveg visszakerül (ha közben nem írtak bele mást). Visszatérés: true / false
    const done = callService(this._hass, "todo", "add_item", { item: text }, { entity_id: this._c.entity }, () => {
      if (!fromChip && !inp.value) { inp.value = name; this._render(); }
      shake(this.shadowRoot.querySelector(".in"));
    });
    if (!fromChip || inp.value) this._clear();
    return done;
  }

  _clear() {
    const inp = this.shadowRoot.querySelector("input");
    inp.value = "";
    this._render();
  }

  // ---- a lista ----
  _svc(service, data, onError) {
    return callService(this._hass, "todo", service, data, { entity_id: this._c.entity }, onError);
  }

  // a megjelenített állapot: az optimista (a válaszig) vagy a HA-é
  _eff(it) {
    const o = this._ov.get(it.uid);
    return o === "checking" ? "checking" : o === "done" ? "completed" : o === "open" ? "needs_action" : o === "gone" ? "gone" : it.status;
  }

  // új lista érkezett: a máshol kipipált tételek a Kosárba, a visszatettek ki onnan; az optimista állapot törlődik, ha a HA már ugyanazt mondja
  _track() {
    const now = new Map((this._items || []).map((it) => [it.uid, it.status]));
    if (this._prev) {
      for (const [uid, st] of now) {
        const was = this._prev.get(uid);
        if (was === "needs_action" && st === "completed") this._cartPut(uid);
        else if (was === "completed" && st === "needs_action") this._cartDel(uid);
      }
    }
    this._prev = now;
    for (const [uid, o] of this._ov) {
      const st = now.get(uid);
      if (st === undefined ? o !== "checking" : (o === "done" && st === "completed") || (o === "open" && st === "needs_action")) this._ov.delete(uid);
    }
  }

  // Kosár: a most kipipált tételek (uid → időbélyeg) eszközönként, cart_hours óráig
  _cartKey() { return `house-shopping-cart:${this._c.entity}`; }
  _cartLoad() {
    let m = {};
    const ent = this._c.cart_entity;
    if (ent) {
      const lim = Date.now() - this._c.cart_hours * 3600e3, a = this._hass?.states?.[ent]?.attributes?.cart;
      for (const [u, t] of Object.entries(a && typeof a === "object" ? a : {})) { const ms = typeof t === "number" ? t * 1000 : Date.parse(t); if (ms > lim) m[u] = ms; }
      for (const [u, v] of this._cl) {
        if (Date.now() - Math.abs(v) > 15000) { this._cl.delete(u); continue; }
        if (v > 0) m[u] ??= v; else delete m[u];
      }
      return m;
    }
    try { m = JSON.parse(localStorage.getItem(this._cartKey()) || "{}") || {}; } catch (e) { /* sérült: üres */ }
    const lim = Date.now() - this._c.cart_hours * 3600e3;
    for (const k of Object.keys(m)) if (!(m[k] > lim)) delete m[k];
    return m;
  }
  _cartSave(m) { try { localStorage.setItem(this._cartKey(), JSON.stringify(m)); } catch (e) { /* privát mód: csak most */ } }
  _cartPut(uid) { if (this._c.cart_entity) { this._cl.set(uid, Date.now()); return; } const m = this._cartLoad(); if (!m[uid]) { m[uid] = Date.now(); this._cartSave(m); } }
  _cartDel(uid) { if (this._c.cart_entity) { this._cl.set(uid, -Date.now()); return; } const m = this._cartLoad(); if (m[uid]) { delete m[uid]; this._cartSave(m); } }

  _rows() {
    const open = [], cart = [], m = this._cartLoad();
    let checking = 0;
    for (const it of this._items || []) {
      const e = this._eff(it);
      if (e === "needs_action" || e === "checking") { open.push(it); if (e === "checking") checking++; }
      else if (e === "completed" && m[it.uid]) cart.push(it);
    }
    cart.sort((a, b) => m[b.uid] - m[a.uid]);
    return { open, cart, checking };
  }

  _rowHtml(it, cls, f, l) {
    const p = parseItem(it.summary), uid = escapeHtml(it.uid), pos = `${f ? " f" : ""}${l ? " l" : ""}`;
    if (this._edit?.uid === it.uid) {
      const e = this._edit;
      return `<div class="row ed${pos}" data-k="${uid}"><input class="en" value="${escapeHtml(e.name)}" enterkeyhint="done" autocomplete="off" aria-label="Név">
        <div class="cats" role="group" aria-label="Csoport">${CATEGORIES.map((c) => `<button data-c="${c.id}" class="${c.id === e.cat ? "on" : ""}" aria-label="${c.n}" title="${c.n}" aria-pressed="${c.id === e.cat}">${ic(c.i)}</button>`).join("")}</div>
        <div class="cn">Csoport: ${CAT_BY_ID[e.cat].n}</div>
        <div class="ctl"><div class="step"><button data-e="dec" aria-label="Kevesebb"${e.qty <= 1 ? " disabled" : ""}>${ic("minus")}</button><span class="qv">${e.qty}</span>` +
        `<button data-e="inc" aria-label="Több">${ic("add")}</button></div><span class="sp"></span>` +
        `<button class="del" data-e="del" aria-label="Törlés" title="Törlés">${ic("trash-bin-minimalistic")}</button><button class="ok" data-e="ok">${ic("check")}Kész</button></div></div>`;
    }
    const say = cls === " cart" ? "vissza a listára" : cls === " chk" ? "kipipálva, visszavonás" : "kipipálás";
    return `<div class="row${cls}${pos}" data-k="${uid}" role="button" tabindex="0" aria-label="${escapeHtml(formatItem(p.name, p.qty))}, ${say}"><span class="disc">${ic("check")}</span><span class="nm">${escapeHtml(p.name)}</span>` +
      `${p.qty > 1 ? `<span class="qty">×${p.qty}</span>` : ""}` +
      (cls === " cart" ? `<span class="eb" aria-hidden="true">${ic("undo-left")}</span>` : `<button class="eb" aria-label="Szerkesztés">${ic("pen")}</button>`) + `</div>`;
  }

  _listHtml() {
    const { open, cart, checking } = this._rows(), left = open.length - checking, groups = new Map();
    for (const it of open) {
      const c = categoryOf(parseItem(it.summary).name, this._ovr);
      if (!groups.has(c.id)) groups.set(c.id, { c, items: [] });
      groups.get(c.id).items.push(it);
    }
    const coll = (a, b) => parseItem(a.summary).name.localeCompare(parseItem(b.summary).name, "hu");
    let h = "";
    const total = left + checking + cart.length, done = checking + cart.length;
    if (open.length) {
      h += `<div class="lh"><span class="lt">A listán</span><span class="ln">${this._lnOf(left, done)}</span></div>`;
      if (done) h += `<div class="prog"><i style="transform: scaleX(${(done / total).toFixed(4)})"></i></div>`;
      for (const { c, items } of [...groups.values()].sort((a, b) => a.c.o - b.c.o)) {
        items.sort(coll);
        h += `<div class="gh" data-k="g:${c.id}"><span class="gi">${ic(c.i)}</span><span>${c.n}</span></div>`;
        h += items.map((it, i) => this._rowHtml(it, this._eff(it) === "checking" ? " chk" : "", i === 0, i === items.length - 1)).join("");
      }
    } else {
      // „Minden megvan” csak bevásárlás után (van mi a kosárban); különben egyszerűen üres a lista
      const [ei, et, es] = !this._items ? ["cart-check", "Betöltés…", ""] : cart.length ? ["confetti", "Minden megvan", "Minden tétel a kosárban van."]
        : ["bag", "Üres a lista", "Írj fel valamit, vagy válassz a gyakoriak közül."];
      h += `<div class="empty" data-k="empty"><span class="ei">${ic(ei)}</span><b>${et}</b><span>${es}</span></div>`;
    }
    if (cart.length) {
      h += `<div class="gh" data-k="g:cart"><span class="gi">${ic("cart-check")}</span><span>Kosárban</span><span class="gc">${cart.length}</span></div>`;
      h += cart.map((it, i) => this._rowHtml(it, " cart", i === 0, i === cart.length - 1)).join("");
    }
    return { h, left, done, total, shown: open.length };
  }

  _lnOf(left, done) { return done ? `Még ${left} · ${done} a kosárban` : `${left} tétel`; }

  // csak a változott lista íródik újra; a megmaradó sorok a régi helyükről csúsznak az újra (FLIP: csak transform), az új sor beúszik
  _renderList() {
    const r = this.shadowRoot, box = r?.querySelector(".lst");
    if (!box) return;
    if (this._edit && r.activeElement?.matches?.(".en")) { this._dirty = true; return; } // gépelés közben nem rajzol át (a fókusz elveszne)
    this._dirty = false;
    const { h, left, done, total, shown } = this._listHtml();
    if (box._h === h) return;
    const first = box._h == null, old = new Map(), anim = !first && !calm();
    if (anim) for (const el of box.querySelectorAll("[data-k]")) old.set(el.dataset.k, el.getBoundingClientRect().top);
    const prevShown = this._shown, prevLn = this._lnText, prevP = this._p;
    box.innerHTML = h;
    box._h = h;
    this._shown = shown;
    this._lnText = box.querySelector(".ln")?.textContent;
    this._p = total ? done / total : 0;
    if (!anim) return;
    for (const el of box.querySelectorAll("[data-k]")) {
      const t0 = old.get(el.dataset.k);
      if (t0 == null) { play(el, [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: EASE.out }); continue; }
      const dy = t0 - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) play(el, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 340, easing: EASE.out });
    }
    const ln = box.querySelector(".ln");
    if (ln && prevLn != null && ln.textContent !== prevLn) roll(ln, left > (this._lnLeft ?? left) ? 1 : -1);
    this._lnLeft = left;
    const bar = box.querySelector(".prog i");
    if (bar && prevP != null && Math.abs(this._p - prevP) > .001) play(bar, [{ transform: `scaleX(${prevP})` }, { transform: `scaleX(${this._p})` }], { duration: 420, easing: EASE.out });
    // az utolsó tétel is a kosárban: „Minden megvan” szikrákkal
    const ei = box.querySelector(".empty .ei");
    if (ei && prevShown > 0 && shown === 0 && Date.now() - (this._checkedAt || 0) < 4000) {
      pop(ei); burst(ei, 2.4); sparks(ei, 28, 28, 10, 120);
    }
  }

  _rowEl(uid) { return [...this.shadowRoot.querySelectorAll(".lst [data-k]")].find((el) => el.dataset.k === uid); }

  _flash(uid) {
    const el = this._rowEl(uid);
    if (!el) return;
    el.scrollIntoView?.({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
    el.classList.add("hit");
    attention(el);
    setTimeout(() => el.classList.remove("hit"), 1400);
  }

  _onListClick(e) {
    const row = e.target.closest(".row");
    if (!row) return;
    const uid = row.dataset.k, act = e.target.closest("[data-e]")?.dataset.e;
    if (this._held) { this._held = false; return; } // a hosszú nyomás saját elengedése nem pipál / nem ment (a következő lenyomás törli)
    if (row.classList.contains("ed")) {
      const cb = e.target.closest("[data-c]");
      if (cb) {
        this._edit.cat = cb.dataset.c;
        for (const b of row.querySelectorAll("[data-c]")) { const on = b === cb; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
        row.querySelector(".cn").textContent = `Csoport: ${CAT_BY_ID[cb.dataset.c].n}`;
        return;
      }
      if (act === "dec" || act === "inc") {
        this._edit.qty = Math.min(99, Math.max(1, this._edit.qty + (act === "inc" ? 1 : -1)));
        const qv = row.querySelector(".qv");
        qv.textContent = this._edit.qty;
        roll(qv, act === "inc" ? 1 : -1);
        row.querySelector('[data-e="dec"]').disabled = this._edit.qty <= 1;
      } else if (act === "del") this._delete(uid);
      else if (act === "ok") this._saveEdit();
      return;
    }
    if (row.classList.contains("cart")) return this._uncheck(uid);
    if (e.target.closest(".eb")) return this._openEdit(uid);
    if (row.classList.contains("chk")) { this._dropFromToast(uid); this._uncheck(uid); this._armSettle(); return; }
    this._check(uid, row);
  }

  _check(uid, row) {
    const it = (this._items || []).find((x) => x.uid === uid);
    if (!it) return;
    if (this._edit) this._closeEdit();
    this._ov.set(uid, "checking");
    this._checkedAt = Date.now();
    row.classList.add("chk");
    this._stale(); // a DOM most kézzel változott: a következő rajzolás akkor is írjon, ha a HTML a kattintás előttivel egyezik (pl. hiba után vissza)
    play(row.querySelector(".disc"), [{ transform: "scale(.55)" }, { transform: "scale(1.18)", offset: .6 }, { transform: "none" }], { duration: 380, easing: EASE.spring });
    this._cartPut(uid);
    this._showToast("check", uid, it.summary);
    // a csoport darabszáma és a fejléc azonnal követi (a sor maga a helyén marad, amíg kiúszik)
    this._patchCounts();
    const p = this._svc("update_item", { item: uid, status: "completed" }, () => {
      this._ov.delete(uid); this._cartDel(uid); this._dropFromToast(uid); this._renderList();
      const el = this._rowEl(uid); if (el) shake(el);
    });
    this._busy.set(uid, p);
    this._armSettle();
  }

  // a kipipált sorok együtt úsznak ki, ha SETTLE_MS-ig nem nyúltak a listához
  _armSettle() { clearTimeout(this._settleT); this._settleT = setTimeout(() => { this._settleT = null; this._settle(); }, SETTLE_MS); }
  _settle() {
    const uids = [...this._ov].filter(([, o]) => o === "checking").map(([u]) => u);
    if (!uids.length) return;
    const apply = () => {
      for (const u of uids) {
        if (this._ov.get(u) !== "checking") continue;
        // ha a HA közben már jelezte, nincs mire várni; különben „done” a válaszig
        if (this._prev?.get(u) === "completed") this._ov.delete(u); else this._ov.set(u, "done");
      }
      this._renderChips(); this._renderList();
    };
    const els = uids.map((u) => this._rowEl(u)).filter(Boolean);
    if (!els.length) return apply();
    let n = 0;
    for (const el of els) leave(el, () => { if (++n === els.length) apply(); });
  }

  _uncheck(uid) {
    this._ov.set(uid, "open");
    this._cartDel(uid);
    this._render();
    this._flash(uid);
    const after = this._busy.get(uid) || Promise.resolve();
    after.then(() => this._svc("update_item", { item: uid, status: "needs_action" }, () => { this._ov.delete(uid); this._render(); }));
  }

  // fejléc- és csoportszámláló frissítése teljes újrarajzolás nélkül (a kipipált sor animációja alatt)
  _stale() { const box = this.shadowRoot.querySelector(".lst"); if (box && box._h != null) box._h = ""; }

  _patchCounts() {
    const box = this.shadowRoot.querySelector(".lst"), { left, done, total } = this._listHtml();
    const ln = box.querySelector(".ln");
    if (ln) { ln.textContent = this._lnOf(left, done); roll(ln, -1); this._lnText = ln.textContent; this._lnLeft = left; }
    let bar = box.querySelector(".prog i");
    const p = total ? done / total : 0;
    if (!bar && done) { box.querySelector(".lh")?.insertAdjacentHTML("afterend", `<div class="prog" data-k="prog"><i></i></div>`); bar = box.querySelector(".prog i"); }
    if (bar) { bar.style.transform = `scaleX(${p.toFixed(4)})`; play(bar, [{ transform: `scaleX(${this._p || 0})` }, { transform: `scaleX(${p})` }], { duration: 420, easing: EASE.out }); }
    this._p = p;
  }

  // ---- szerkesztés ----
  _openEdit(uid) {
    const it = (this._items || []).find((x) => x.uid === uid);
    if (!it) return;
    const p = parseItem(it.summary);
    this._edit = { uid, name: p.name, qty: p.qty, orig: it.summary, cat: categoryOf(p.name, this._ovr).id };
    if (this._toast) { this._toast = null; this._paintToast(false); } // a buborék ne takarja a szerkesztőt (visszatenni a Kosárból is lehet)
    this._renderList();
    const el = this._rowEl(uid);
    if (el) { play(el, [{ opacity: .4, transform: "scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EASE.out }); el.scrollIntoView?.({ block: "nearest" }); }
  }

  _closeEdit() {
    this._edit = null;
    this._renderList();
  }

  _saveEdit() {
    const e = this._edit;
    if (!e) return;
    const pp = parseItem(e.name), name = capitalizeItem(pp.name);
    if (!itemKey(name)) { shake(this._rowEl(e.uid)?.querySelector(".en")); return; }
    const text = formatItem(name, pp.qty > 1 ? pp.qty : e.qty); // a névbe írt mennyiség („Kenyér 3x”, „3 kenyér”) is érvényes
    if (e.cat !== categoryOf(name, this._ovr).id) this._setCat(name, e.cat); // a választott csoport eltér a mostanitól: megjegyzi
    this._edit = null;
    this._renderList();
    if (text !== e.orig) this._svc("update_item", { item: e.uid, rename: text }, () => { const el = this._rowEl(e.uid); if (el) shake(el); });
  }

  _delete(uid) {
    const it = (this._items || []).find((x) => x.uid === uid);
    this._edit = null;
    if (!it) return this._renderList();
    this._ov.set(uid, "gone");
    const el = this._rowEl(uid);
    const fin = () => this._render();
    if (el) leave(el, fin); else fin();
    this._showToast("del", uid, it.summary);
    this._svc("remove_item", { item: [uid] }, () => { this._ov.delete(uid); this._dropFromToast(uid); this._render(); });
  }

  // ---- visszavonás-buborék ----
  _showToast(kind, uid, summary) {
    const t = this._toast?.kind === kind && kind === "check" ? this._toast : (this._toast = { kind, list: [] });
    t.list.push({ uid, summary });
    this._paintToast(true);
  }

  _dropFromToast(uid) {
    if (!this._toast) return;
    this._toast.list = this._toast.list.filter((x) => x.uid !== uid);
    this._paintToast(false);
  }

  _paintToast(fresh) {
    const el = this.shadowRoot.querySelector(".toast"), t = this._toast;
    if (!el) return;
    clearTimeout(this._toastT);
    if (!t || !t.list.length) { el.hidden = true; this._toast = null; return; }
    const n = t.list.length, nm = parseItem(t.list[0].summary).name;
    el.querySelector(".tt").textContent = t.kind === "del" ? `„${nm}” törölve` : n === 1 ? `„${nm}” a kosárban` : `${n} tétel a kosárban`;
    const was = el.hidden;
    el.hidden = false;
    if (was) play(el, [{ opacity: 0, transform: "translateY(12px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: EASE.out });
    else if (fresh) pop(el);
    this._toastT = setTimeout(() => { this._toast = null; leave(el, () => { if (!this._toast) el.hidden = true; el.getAnimations?.().forEach((a) => a.cancel()); }); }, TOAST_MS);
  }

  _undo() {
    const t = this._toast;
    if (!t) return;
    this._toast = null;
    this._paintToast(false);
    if (t.kind === "del") {
      for (const x of t.list) this._svc("add_item", { item: x.summary });
      return;
    }
    for (const { uid } of t.list) {
      this._ov.set(uid, "open");
      this._cartDel(uid);
      const after = this._busy.get(uid) || Promise.resolve();
      after.then(() => this._svc("update_item", { item: uid, status: "needs_action" }, () => { this._ov.delete(uid); this._render(); }));
    }
    this._render();
  }
}
defineElement("house-shopping-card", HouseShoppingCard, { name: "Bevásárlólista (Nappali)", description: "Beviteli mező javaslatokkal, a gyakran vett termékek gombjai, és list: true mellett maga a lista csoportosítva, kipipálással, mennyiséggel" });
