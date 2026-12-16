// house-3d-view – a felugró ablakok közös része: melyik ablak nyíljon (szoba – room-popup.js –, kamera, napló, TV, Poros, eszköz), elhelyezés a
// jelölő mellett, a takart jelölők, tétlenségi bezárás, lapozás, a rejtve megtartott szobaablak és a bezárás animációja.
// Önálló rész: a saját állapota a lapozás (nav: a parkoló szobaablak és az alablak), a záró mozdulat alatt kiemelve maradó szoba
// (fxHoldRoom) és a saját ablak helye a képernyőn (ownRect); a házképpel a host felületen beszél (house-view.js _viewPopups). A nyitott ablak
// azonosítója és a felugró réteg a házképé. A többi rész a house-view.js _popupKit-jén át éri el.
import { bindTapFx } from "../camera/camera-controls.js";
import { calm, animate, play, pop, lens, replayCss, EASE } from "../common/animations.js";
import { CAMS, escapeHtml } from "../common/data.js";
import { TAP_FX_SELECTOR } from "./styles.js";

// a csúszó választó lencséje – a .seg konténer utolsó eleme (a gombok után). A helye a CSS-ből (--n gomb, --i kijelölt;
// styles.js .seg > .ind), a mozgása: segLens → lens()
export const SEG_LENS = `<i class="ind"><i class="sh"></i></i>`;
// az alablak (Poros, TV, eszköz) fejlécének vissza-gombja – csak ha a szobaablakból nyílt (push)
export const BACK_BTN = `<button class="bk" data-back title="Vissza a szobához"><ha-icon icon="mdi:chevron-left"></ha-icon></button>`;
// ennyi bezárt szobaablak marad rejtve a felugró rétegben (_keepRoomPopup) – a legrégebbi kiesik
const ROOM_KEEP = 3;

/**
 * @typedef {object} ViewPopupsHost
 * @property {() => any} layer  a felugró réteg (.popl)
 * @property {() => string|null} openId  a nyitott ablak azonosítója
 * @property {(id: string|null) => void} setOpen  az azonosító írása (újrarajzolás nélkül)
 * @property {() => void} update  a házkép újrarajzolása
 * @property {() => any[]} rooms
 * @property {() => any} marks  a szobajelölők (szobánként)
 * @property {() => any} cameraDots  a kamerapöttyök (kameránként)
 * @property {() => any[]|undefined} otherRects  a másik szint nyitott ablakai a képernyőn (a keret adja)
 * @property {() => any} overlay  a jelölők rétege (.ov)
 * @property {(type: string, detail?: any) => void} emit  esemény a házkép elemén
 * @property {() => any} config
 * @property {() => string} floor
 * @property {() => any} camFs  a teljes képernyős kamerakép (camera-fullscreen.js)
 * @property {() => any} camPop
 * @property {() => any} vacPop
 * @property {() => any} tv
 * @property {() => any} devPop
 * @property {() => any} camLog
 * @property {() => any} roomPop
 * @property {() => void} refreshRoomFx  a szobák 3D-kiemelése újra (engine-sync.js)
 * @property {() => any[]} keepClearRects  a keret által szabadon hagyandó területek a képernyőn (üres: nincs)
 * @property {() => any} rootNode  a házkép gyökere (a keret árnyék-DOM-ja; próbakártyán a dokumentum)
 */
export class ViewPopups {
  /** @param {ViewPopupsHost} host */
  constructor(host) { this._host = host; this._popupNav = null; this._fxHoldRoom = null; this._ownPopupRect = null; }
  // a lapozás állapota (render-state.js: a szobaablakból nyílt alablaknál is a szoba a kijelölt)
  get nav() { return this._popupNav; }
  // a záró mozdulat végéig kiemelve maradó szoba (engine-sync.js)
  get fxHoldRoom() { return this._fxHoldRoom; }
  // a saját nyitott ablak helye a képernyőn (null: nincs) – a keret a többi szint jelölőinek elrejtéséhez használja
  get ownRect() { return this._ownPopupRect; }

  // a választók (.seg: a Poros módjai, a kamera HD / 4K, a napló Egész nap / Éjszaka) lencséje.
  // A gombok .on osztályából számol (azt a koppintás azonnal, optimistán állítja; a HA-ból visszajövő azonos állapot nem változtat rajta,
  // így a lencse nem ugrik vissza): ha a kijelölt elem az előző híváshoz képest máshol van, a lencse átúszik (közös lens(); csökkentett
  // mozgásnál csak átáll). A konténer kulcsa a data-seg; az első híváskor (megnyitás) nincs mozgás. root: a választókat tartó, megmaradó elem
  segLens(root) {
    if (!root) return;
    const was = root._segIdx || {}, now = {};
    for (const seg of root.querySelectorAll(".seg")) {
      const i = [...seg.querySelectorAll(":scope > button")].findIndex((b) => b.classList.contains("on")), k = seg.dataset.seg || "";
      now[k] = i;
      if (seg.style.getPropertyValue("--i") !== String(Math.max(0, i))) seg.style.setProperty("--i", Math.max(0, i));
      seg.classList.toggle("nosel", i < 0); // nincs kijelölt elem (pl. ismeretlen állapot): nincs lencse
      if (i >= 0 && k in was && was[k] !== i) lens(seg, was[k], i, 3);
    }
    root._segIdx = now;
  }

  // az ablakok gombjainak visszajelzése koppintáskor fényhullám,
  // az ikon az értelmének megfelelően mozdul (common/animations: bindTapFx / playIconFx); csökkentett mozgásnál semmi.
  // A gombok, csempék, választók és a kameraablak gombjai (common/animations: bindTapFx)
  bindTapEffects(pl) { bindTapFx(pl, TAP_FX_SELECTOR); }

  // állapotváltás a választókon és lapkákon – ami az előző rajzoláshoz képest most lett kiválasztva (.on), az felpattan
  // (common/animations: pop; csökkentett mozgásnál semmi). root: az újrarajzolt rész, sel: a gombok; az első rajzoláskor nincs mozgás.
  // A gomb kulcsa a data-* attribútumai (ennek híján a sorszáma a teljes listában – mindkét oldalon ugyanaz a számítás)
  newlyOn(root, sel) {
    if (!root) return;
    const btns = [...root.querySelectorAll(sel)];
    const keys = btns.map((b, i) => [...b.attributes].filter((a) => a.name.startsWith("data-")).map((a) => `${a.name}=${a.value}`).join("|") || String(i));
    const now = new Set(keys.filter((k, i) => btns[i].classList.contains("on"))), was = root._onKeys?.[sel];
    (root._onKeys ||= {})[sel] = now;
    if (!was) return;
    btns.forEach((b, i) => { if (b.classList.contains("on") && !was.has(keys[i])) pop(b); });
  }

  headerHtml(r) {
    return `<div class="ri"><ha-icon icon="${r.icon}"></ha-icon></div>` +
      `<div class="ht"><b>${escapeHtml(r.name)}</b><small class="hs"></small></div>` +
      `<div class="x" data-close title="Bezár"><ha-icon icon="mdi:close"></ha-icon></div>`;
  }

  // az oldal (ikon fölött / alatt) a megnyitáskor dől el, és utána nem változik.
  // a jelölőhöz (szoba, kamera) tartozó ablak a jelölő 3D-s helyéhez igazodik (a megnyitáskor rögzítve, p._anchorPos); a többi
  // (TV, Poros) a horgonya (r.x / r.y, %) szerint.
  place(p, r) {
    const mk = r && (this._host.marks()?.[r.id] || this._host.cameraDots()?.[r.id]);
    if (mk?._pos) {
      if (!p._anchorPos) p._anchorPos = [...mk._pos];
      r = { ...r, x: p._anchorPos[0], y: p._anchorPos[1] };
    }
    const W = this._host.layer().clientWidth, H = this._host.layer().clientHeight, pw = p.offsetWidth, ph = p.offsetHeight;
    const pic = this._host.overlay().parentElement; // .pic: a .stage-en belül, középre igazítva
    // a .popl a rendszersáv alatt kezdődhet
    const ix = pic.offsetLeft + (r.x / 100) * pic.clientWidth,
      iy = pic.offsetTop + (r.y / 100) * pic.clientHeight - this._host.layer().offsetTop, m = 6, gap = 26;
    const camLog = /^(cam|log):/.test(p.dataset.r || "");
    if (!p._side) {
      const est = Math.max(ph, p._estimatedHeight || 0);
      const roomAbove = iy - gap - m, roomBelow = H - iy - gap - m;
      // ha sem fölé, sem alá nem fér (PC: a 718 px magas Nappali, Hálószoba, Gyerekszoba ablak), a jelölő mellé kerül – előbb a
      // kép közepétől kifelé eső oldalra (ott kevesebbet takar a házból), ha ott nem fér, a másikra. A képernyő széléhez tolva a jelölőt
      // is, a szobát is eltakarná. A kamera- és a naplóablakot _avoidKeepClear helyezi, azoknál a régi elrendezés érvényes
      const fitR = W - m - ix - gap >= pw, fitL = ix - gap - pw >= m, outR = ix >= pic.offsetLeft + pic.clientWidth / 2;
      const beside = camLog ? null : outR ? (fitR ? "right" : fitL ? "left" : null) : fitL ? "left" : fitR ? "right" : null;
      p._side = est <= roomAbove ? "above" : est <= roomBelow ? "below" : beside || (roomAbove >= roomBelow ? "above" : "below");
    }
    let left = Math.max(m, Math.min(ix - pw / 2, W - pw - m));
    let top = p._side === "above" ? iy - ph - gap : iy + gap;
    if (p._side === "left" || p._side === "right") { // a jelölő mellett, függőlegesen a jelölőhöz középre igazítva, de legfeljebb a réteg közepéig (alul a dokk)
      left = Math.max(m, Math.min(p._side === "right" ? ix + gap : ix - gap - pw, W - pw - m));
      top = Math.min(iy - ph / 2, (H - ph) / 2);
      // PC-n a magas Nappali ablak teteje a réteg közepére igazítva az óra-blokk dátumsorának felét takarta. Ha a keret
      // óra-blokkja (fölötte) és dokkja (alatta) közé befér, oda kerül: a jelölőhöz középre, de az óra alá és a dokk fölé; ha nem fér be, marad a régi
      const band = this._frameBand(left, pw, m);
      if (band && band[1] - band[0] >= ph) top = Math.max(band[0], Math.min(iy - ph / 2, band[1] - ph));
    }
    top = Math.max(m, Math.min(top, H - ph - m));
    // a kamera- és a naplóablak ne lógjon az infó-oszlopba (PC, a tablet Kívül nézete), ha mellette / alatta elfér (camera-popup.js)
    if (camLog) [left, top] = this._avoidKeepClear(left, top, pw, ph, ix, iy, W, H, m);
    p.style.transformOrigin = `${ix - left}px ${iy - top}px`; // nyitás/zárás a szoba ikonja felé
    const key = `${left},${top},${pw},${ph}`;
    if (p._positionKey === key) return;
    p._positionKey = key;
    p.style.left = `${left}px`;
    p.style.top = `${top}px`;
    this._hideUnderPopup({ left, top, right: left + pw, bottom: top + ph });
  }

  // a keret (main dashboard, ennek a kártyának a gazdája) óra-blokkja és dokkja a felugró réteg koordinátáiban: [y0, y1] –
  // a kettő közti sáv (m margóval), ahova a jelölő mellé nyíló ablak a keret saját elemeinek takarása nélkül elfér. Az óra csak akkor számít, ha
  // vízszintesen az ablak alá esik (left, pw). Keret nélkül (próbakártya) vagy ha egyik sem látszik: null
  _frameBand(left, pw, m) {
    const root = /** @type {ShadowRoot} */ (this._host.rootNode()), ref = this._host.layer()?.getBoundingClientRect();
    if (!root?.host || !ref) return null;
    const box = (sel) => { const r = root.querySelector(sel)?.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : null; };
    const clk = box(".fr > .clk"), dock = box(".fr > .dock"), H = ref.height;
    let y0 = m, y1 = H - m;
    if (clk && clk.left - ref.left < left + pw && clk.right - ref.left > left && clk.bottom - ref.top < H / 2) y0 = Math.max(y0, clk.bottom - ref.top + m);
    if (dock && dock.top - ref.top > H / 2) y1 = Math.min(y1, dock.top - ref.top - m);
    return clk || dock ? [y0, y1] : null;
  }

  // a felugró ablak alá eső szobaikonok és kamerapontok elhalványulnak: saját backdrop-filterük miatt a böngésző nem mossa el
  // őket az ablak üvege alatt, és élesen átütnének. b: az ablak helye az .ov-ban (null = nincs ablak)
  _hideUnderPopup(b) {
    const ov = this._host.layer()?.getBoundingClientRect();
    this._ownPopupRect = b && ov ? { left: ov.left + b.left, top: ov.top + b.top, right: ov.left + b.right, bottom: ov.top + b.bottom } : null;
    this.markUnder();
    this._host.emit("house-popup-rect"); // a másik szint jelölői is rejtőzzenek az ablak alatt (a keret, _otherPopupRects)
  }

  // b: az ablak(ok) a képernyőn – a saját (_ownPopupRect) és a másik szinté (_otherPopupRects, a keret adja)
  markUnder() {
    const bs = [this._ownPopupRect, ...(this._host.otherRects() || [])].filter(Boolean);
    for (const el of [...Object.values(this._host.marks() || {}), ...Object.values(this._host.cameraDots() || {})]) {
      let u = false;
      // a nyitott szoba saját ikonja / a kiválasztott kamerapont mindig látszik (az ablak ehhez képest nyílik)
      if (bs.length && !el.classList.contains("sel")) {
        const r = el.getBoundingClientRect(), m = 12; // az állapotgyűrű túlnyúlik az ikonon
        u = bs.some((b) => r.right + m > b.left && r.left - m < b.right && r.bottom + m > b.top && r.top - m < b.bottom);
      }
      el.classList.toggle("under", u);
    }
  }

  // szoba ablaka: ha popup_timeout mp-ig nem nyúlnak hozzá, bezárul; minden érintés, csúszkahúzás, görgetés újraindítja.
  // Teljes képernyős kamera alatt nem zár (a nézet bezárása után újra számol). A kamera ablaka és a személyészlelés
  // értesítése nem zár be így (az utóbbi a saját cam_alert_hold idejével tűnik el)
  armIdleClose(p) {
    const ms = (this._host.config().popup_timeout ?? 60) * 1000;
    if (!ms) return;
    const reset = () => {
      clearTimeout(p._idleTimer);
      p._idleTimer = setTimeout(() => {
        if (this._host.layer()?.querySelector(".pop:not(.out)") !== p) return; // közben bezárták vagy másik nyílt
        if (this._host.camFs().isOpen()) { reset(); return; }
        this._host.setOpen(null);
        this._host.update();
      }, ms);
    };
    for (const t of ["pointerdown", "input", "wheel", "keydown"]) p.addEventListener(t, reset, { passive: true });
    p._idleReset = reset; // a parkolásból visszatérő szobaablak újraindítja (_navBack)
    reset();
  }

  // ablakváltás ugyanazon a kamerán (élőkép ↔ napló): lapozás – a régi ablak kicsúszik (dir = 1: balra), az új a másik oldalról
  // becsúszik. Csak transform / opacity mozog, közben az ablakokon nincs elmosás (a backdrop-filter minden képkockán
  // újraszámolódna), helyette sötétebb üveg; a végén az elmosás visszajön. from: melyik ablakból lapozhat így; ha nem onnan
  // (vagy kímélt mozgás): a szokásos bezárás, null
  morphOut(p, from, dir) {
    const noMotion = !p?.animate || calm();
    if (!p || p.dataset.r !== from || noMotion) { this.close(p); return null; }
    p.classList.add("out", "mfx");
    clearTimeout(p._idleTimer);
    animate(p, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-dir * 56}px)` }],
      { duration: 220, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }).onfinish = () => p.remove();
    return { dir };
  }

  morphIn(p, m) {
    p.classList.add("mf", "mfx"); // nincs kinövés
    animate(p, [{ opacity: 0, transform: `translateX(${m.dir * 72}px)` }, { opacity: 1, transform: "none" }],
      { duration: 360, delay: 70, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" }).onfinish = () => p.classList.remove("mfx");
  }

  // lapozó ablak: a szobaablakból nyíló alablakban marad, vissza-nyíllal ---- A szobaablak csempéjéről nyitott Poros- / TV- / eszközablak a szobaablak
  // helyén nyílik (ugyanaz a horgony és oldal), a tartalom lapozva vált: a régi blokkjai balra ki, az újéi jobbról be, lépcsőzve; a megérintett csempe
  // ikonja ívben a fejlécbe repül. Az üveg (.pop) közben csak áttűnik – transzformot nem kap (az álüveg rögzített háttere elcsúszna). A szobaablak nem zárul
  // be, hanem rejtve parkol (.out.park): a ‹ (vagy a szoba jelölője) azonnal, az állapotával együtt hozza vissza; az X, a tétlenségi idő, a forgatás, másik
  // jelölő mindent bezár (_syncNav). A közvetlenül nyitott ablaknak (a Poros jelölője, a TV képernyője, ?eszkoz= hivatkozás) nincs ‹. Állapot:
  // this._popupNav = { room, top, dir, from, snap } – room: a szobaablak, top: az alablak azonosítója, dir: 1 = most nyílik, −1 = vissza, 0 = áll; from: a
  // megérintett csempe ikonja (szelektor a szobaablakban); csökkentett mozgásnál csak csere
  push(id, from) {
    const room = this._host.openId();
    this._popupNav = (this._host.rooms() || []).some((x) => x.id === room) ? { room, top: id, dir: 1, from } : null;
    this._host.setOpen(id);
    this._host.update();
  }
  // egy lépés vissza (a ‹ gomb): a szobaablakhoz; ha nincs hova, bezár
  back() {
    const n = this._popupNav;
    this._host.setOpen(n && this._host.openId() === n.top ? n.room : null);
    this._host.update();
  }
  // a render elején: az ablak-azonosítót sok helyen írják (X, tétlenség, forgatás, jelölők) – itt dől el, mi lett belőle. Az alablak maradt: semmi;
  // a szobája lett (‹, a szoba jelölője): vissza; bármi más: a parkoló szobaablak és a repülő ikon azonnal eltűnik
  _syncNav() {
    const n = this._popupNav, id = this._host.openId();
    if (!n || id === n.top) return;
    if (id === n.room) { n.dir = -1; return; }
    this._popupNav = null;
    for (const q of this._host.layer()?.querySelectorAll(".pop.out") || []) if (q._parked) { q._parked = false; this._navRest(q); if (!this._keepRoomPopup(q)) q.remove(); }
    for (const h of this._host.layer()?.querySelectorAll(".navhero") || []) { h._an?.cancel(); h.remove(); }
  }
  // az alablak létrehozásakor a régi ablak: ha a szobaablak, és most innen léptek tovább, parkol (és visszaadja), különben bezárul (null)
  park(p) {
    const n = this._popupNav;
    if (!(n?.dir === 1 && p && p.dataset.r === n.room)) { this.close(p); return null; }
    n.snap = this._navSnap(p.querySelector(n.from));
    p.classList.add("out");
    p._parked = true;
    clearTimeout(p._idleTimer);
    const an = this._navSlide(p, 1, false);
    if (!an) p.classList.add("park");
    else an.onfinish = () => { if (p._parked) { p.classList.add("park"); this._navRest(p); } };
    return p;
  }
  // az új alablak a szobaablak helyén: ugyanaz a horgony (a szoba) és oldal; visszaadja a szobát (az elhelyezés horgonyát)
  inherit(p, par) {
    p.classList.add("nv");
    p._anchorPos = par._anchorPos; p._side = par._side;
    return this._host.rooms().find((x) => x.id === par.dataset.r);
  }
  // az alablak az első elhelyezése után: a blokkok beúsznak, a csempe ikonja a fejlécbe repül
  enter(p) {
    const n = this._popupNav;
    if (!n) return;
    n.dir = 0;
    this._navSlide(p, 1, true);
    this._navHero(n.snap, this._navHeadIcon(p));
    n.snap = null;
  }
  // vissza a szobaablakhoz: az alablak (p) kiúszik és eltűnik, a parkoló szobaablak előjön (null: nincs ilyen – a hívó újat épít)
  navBack(p, roomId) {
    const n = this._popupNav;
    if (!n || n.room !== roomId) return null;
    this._popupNav = null;
    const q = [...this._host.layer().querySelectorAll(".pop.out")].find((x) => x._parked && x.dataset.r === roomId);
    if (!q) return null;
    q._navBack = { snap: p && this._navSnap(this._navHeadIcon(p)), from: n.from };
    if (p) {
      p.classList.add("out");
      clearTimeout(p._idleTimer);
      const an = this._navSlide(p, -1, false);
      if (an) an.onfinish = () => p.remove(); else p.remove();
    }
    q._parked = false;
    this._navRest(q);
    q.classList.remove("out", "park");
    q._positionKey = null; // az elhelyezés újra jelzi a takart jelölőket
    q._idleReset?.();
    return q;
  }
  // a visszatért szobaablak a feltöltése és elhelyezése után: a blokkok balról beúsznak, az ikon vissza a csempéjébe repül
  navReturn(p) {
    const b = p._navBack;
    p._navBack = null;
    if (!b) return;
    this._navSlide(p, -1, true);
    this._navHero(b.snap, p.querySelector(b.from));
  }
  // az ablak lapozó mozgása: a blokkok (fejléc, szakaszok, eszközkártya) vízszintesen úsznak, az üveg csak áttűnik; enter: be / ki; dir: 1 előre, −1 vissza.
  // Visszaadja az üveg animációját (a végére lehet kötni), csökkentett mozgásnál null
  _navSlide(p, dir, enter) {
    this._navRest(p);
    if (!p.animate || calm()) return null;
    const blocks = [...p.querySelectorAll(":scope > .hd, .rs, :scope > house-device-card")];
    const A = blocks.map((b, i) => animate(b, enter ? [{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: "none" }]
      : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-dir * 24}px)` }],
    enter ? { duration: 360, delay: 110 + Math.min(i, 6) * 45, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" } : { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }));
    const g = animate(p, enter ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
      enter ? { duration: 240, easing: "ease-out" } : { duration: 260, delay: 40, easing: "ease-in", fill: "forwards" });
    p._navAnims = [...A, g];
    return g;
  }
  // a lapozó mozgás maradéka le (a parkoló ablak nyugalmi állapotban várjon; új mozgás előtt a régi ne szóljon bele)
  _navRest(p) { for (const a of p._navAnims || []) a.cancel(); p._navAnims = null; }
  // az ablak fejlécének ikonja (az eszközablaké a kártya árnyék-DOM-jában van)
  _navHeadIcon(p) { return p.querySelector(":scope > .hd .ri") || p.querySelector("house-device-card")?.shadowRoot?.querySelector(".t > .h > .ico") || null; }
  // egy ikon-kör pillanatképe a repüléshez (hely, szín, ikon) – egyetlen mérés, képkockánként semmi
  _navSnap(el) {
    const icon = el?.querySelector("ha-icon")?.getAttribute("icon") || (el?.matches?.("ha-icon") ? el.getAttribute("icon") : null), r = el?.getBoundingClientRect();
    if (!icon || !r?.width) return null;
    const cs = getComputedStyle(el);
    return { icon, r, bg: cs.backgroundColor, color: cs.color };
  }
  // egy elem nyugalmi helye: ahol a rá és az őseire ható, épp futó (véges) animációk – a lapozó beúszás, a kártya saját belépője – lefutása után áll.
  // Az animációk a mérés idejére a végükre ugranak, utána vissza (ugyanabban a feladatban: kép nem készül róla, „finish” esemény nem megy ki)
  _navRestRect(el) {
    const A = []; // elemenként kérdezve: a document.getAnimations() az árnyék-DOM-ok animációit nem adja vissza
    for (let n = el; n; n = n.parentNode || n.host) for (const x of n.getAnimations?.() || []) if (isFinite(x.effect?.getComputedTiming().endTime)) A.push(x);
    const T = A.map((x) => x.currentTime);
    for (const x of A) x.currentTime = x.effect.getComputedTiming().endTime;
    const r = el.getBoundingClientRect();
    A.forEach((x, i) => { x.currentTime = T[i]; });
    return r;
  }
  // a repülő ikon: a pillanatkép helyéről ívben a cél ikon-körébe (a cél addig rejtve); csak transform, a felugró réteg saját elemén.
  // (mérve a Nappali → Légtisztító váltáson):
  // a cél helye a NYUGALMI helye (_navRestRect) – a beúszás kezdőállapotában mérve (a fejléc 28 px-szel eltolva, a kártya belépője közben: 30 px-szel
  // jobbra, 16 px-szel lejjebb) az ikon a végén a valódi helyére ugrana; a színe menet közben vált át a cél színére;
  // érkezéskor a cél a teljes méretéről rugózik egy kicsit (82 %-ról felpattanva az ikon egy pillanatra összeugrana)
  _navHero(snap, to) {
    const L = this._host.layer();
    if (!snap || !to || !L || calm()) return;
    const b = this._navRestRect(to);
    if (!b.width) return;
    const lr = L.getBoundingClientRect(), a = snap.r, h = document.createElement("div"), cs = getComputedStyle(to);
    h.className = "navhero";
    h.style.cssText = `left:${(a.left - lr.left).toFixed(1)}px;top:${(a.top - lr.top).toFixed(1)}px;width:${a.width.toFixed(1)}px;height:${a.height.toFixed(1)}px;` +
      `background:${snap.bg};color:${snap.color};--mdc-icon-size:${Math.round(a.width * 0.55)}px`;
    h.innerHTML = `<ha-icon icon="${snap.icon}"></ha-icon>`;
    L.appendChild(h);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), k = b.width / a.width;
    const T = { duration: 440, easing: "cubic-bezier(.45,0,.35,1)", fill: "forwards" };
    // a szín külön animáció: így a mozgás (transform) a kompozitoron marad
    h._col = animate(h, [{ backgroundColor: snap.bg, color: snap.color }, { backgroundColor: cs.backgroundColor, color: cs.color }], T);
    to.style.opacity = "0";
    const end = () => { h._col?.cancel(); h.remove(); to.style.opacity = ""; };
    h._an = animate(h, [{ transform: "none" }, { offset: 0.55, transform: `translate(${(dx / 2).toFixed(1)}px, ${(dy / 2 - 26).toFixed(1)}px) scale(${(((1 + k) / 2) * 1.12).toFixed(3)})` },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${k.toFixed(3)})` }], T);
    h._an.onfinish = () => { end(); play(to, [{ transform: "scale(1)" }, { transform: "scale(1.09)", offset: .4 }, { transform: "scale(1)" }], { duration: 300, easing: EASE.out }); };
    h._an.oncancel = end;
  }

  // bezárás: az ablak visszahúzódik a szoba ikonjába, utána eltűnik
  close(p) {
    if (!p) return;
    p.classList.add("out");
    clearTimeout(p._idleTimer);
    this._hideUnderPopup(null);
    const noMotion = !p.animate || calm();
    if (noMotion) { if (!this._keepRoomPopup(p)) p.remove(); return; }
    // a szoba 3D-kiemelése a záró animáció végéig marad (engine-sync.js _roomEffects): a kiemelés nélküli újrarajzolás a tableten 40–80 ms, és az
    // animáció közepén akadást okozna; ha közben másik szoba nyílik, az azonnal érvényes
    const hold = p.classList.contains("rp") && p.dataset.r;
    if (hold) this._fxHoldRoom = hold;
    const an = animate(p, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.5)" }],
      { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
    p._closeAnim = an; // közben újranyitva visszajöhet (kept / wake)
    an.onfinish = () => {
      p._closeAnim = null;
      if (this._keepRoomPopup(p)) an.cancel(); else p.remove(); // a megtartott ablak már rejtett: a záró mozdulat vége nem kell rá
      if (hold && this._fxHoldRoom === hold) { this._fxHoldRoom = null; this._host.refreshRoomFx(); }
    };
  }

  // ---- rejtve megtartott szobaablak ----
  // A bezárt szobaablak nem törlődik, hanem rejtve (.out.park, _kept) a rétegben marad; ugyanannak a szobának az újranyitásakor nem épül újra (a tableten
  // a felépítés és a vele járó teljes stílus-újraszámolás a nyitás akadásának nagyobbik fele), csak frissül és ugyanúgy kinő (room-popup.js render).
  // Legfeljebb ROOM_KEEP darab; a kamera helyén csak névtábla van (a teljes képernyő élőképe a slotból kikerül). Visszaadja, megtartotta-e (különben a hívó törli)
  _keepRoomPopup(p) {
    if (!p?.isConnected || !p.classList.contains("rp") || p._parked) return false;
    for (const slot of p.querySelectorAll(".slot.cam")) { slot._card = null; slot.innerHTML = ""; }
    clearTimeout(p._idleTimer);
    p.classList.add("out", "park");
    p._kept = performance.now();
    const kept = [...this._host.layer().querySelectorAll(".pop.rp.park")].filter((x) => x._kept).sort((a, b) => b._kept - a._kept);
    for (const x of kept.slice(ROOM_KEEP)) x.remove();
    return true;
  }
  // a szoba megtartott ablaka (még rejtve, vagy épp bezáródik – gyors oda-vissza váltásnál a záró mozdulat az új ablak felépítése miatt később indul);
  // a hívó dönti el, felhasználható-e (wake), vagy eldobja; null: nincs
  kept(id) {
    return [...(this._host.layer()?.querySelectorAll(".pop.rp.out") || [])].find((x) => (x._kept || x._closeAnim) && !x._parked && x.dataset.r === id) || null;
  }
  // a megtartott ablak újra látszik: a jelölő mostani helyéhez igazodik (mint egy új ablak), a CSS-belépője (kinövés az ikonból) elölről fut
  wake(p) {
    p._closeAnim?.cancel(); // bezárás közben visszahozva: a záró mozdulat (és a vége: megtartás) elmarad
    p._closeAnim = null;
    if (this._fxHoldRoom === p.dataset.r) this._fxHoldRoom = null; // a 3D-kiemelést újra a nyitott ablak adja (engine-sync.js)
    p._kept = 0;
    p._anchorPos = p._side = p._positionKey = null;
    p.classList.remove("out", "park");
    replayCss(p, "pop");
    p._idleReset?.();
    return p;
  }

  // a keret által szabadon hagyandó területek (az infó-oszlop: időjárás, naptár – a keret adja: _keepClearRects, képernyő-
  // koordinátákban) a ref téglalaphoz képest (alap: a felugró réteg); telefonon és a keret nélkül (próbakártya) nincs ilyen
  keepClearBoxes(ref = this._host.layer()?.getBoundingClientRect()) {
    const rs = this._host.keepClearRects();
    if (!rs.length || !ref) return [];
    return rs.map((r) => ({ x0: r.left - ref.left, y0: r.top - ref.top, x1: r.right - ref.left, y1: r.bottom - ref.top }));
  }

  // a kamera- és a naplóablak helye úgy, hogy ne lógjon az infó-oszlopba: ha belelógna, oldalra tolódik (a jelölő felőli
  // oldalra, az oszlop elé), ha ott nem fér el, az oszlop alá / fölé (a jelölőt ilyenkor takarhatja – PC-n is így van); ha sehol sem
  // fér el, az oszlop túloldalára húzódik (a lehető legkevesebbet takarja). left / top / pw / ph: az ablak, ix / iy: a jelölő, W / H: a réteg
  // mérete, m: a margó (a .popl-ben; place)
  _avoidKeepClear(left, top, pw, ph, ix, iy, W, H, m) {
    for (const K of this.keepClearBoxes()) {
      if (!(left < K.x1 + m && left + pw > K.x0 - m && top < K.y1 + m && top + ph > K.y0 - m)) continue;
      if (K.x0 > ix && K.x0 - m - pw >= m) left = K.x0 - m - pw;
      else if (K.x1 < ix && K.x1 + m + pw <= W - m) left = K.x1 + m;
      else if (K.y1 < iy && K.y1 + m + ph <= H - m) top = K.y1 + m;
      else if (K.y0 > iy && K.y0 - m - ph >= m) top = K.y0 - m - ph;
      else if (K.x0 > ix) left = m; // sehol sem fér el: legalább a lehető legkisebb részét takarja
      else if (K.x1 < ix) left = W - pw - m;
    }
    return [left, top];
  }

  // a naplóablak szélessége ebből számol: a felugró réteg szélessége, de ha jobbra magas infó-oszlop áll (PC), csak az előtte
  // lévő sáv – a teljes szélességből (OW − 12) az oszlop 87 %-át takarná. A tablet álló elrendezésében az ablak az oszlop alá kerül:
  // ott a teljes szélesség marad
  freeWidth() {
    const W = this._host.layer().clientWidth, H = this._host.layer().clientHeight;
    let w = W;
    for (const K of this.keepClearBoxes()) if (K.x0 > W / 2 && K.y1 - K.y0 > H / 2) w = Math.min(w, Math.max(0, K.x0));
    return w;
  }

  render() {
    this._syncNav();
    const cam = (CAMS[this._host.floor()] || []).find((c) => `cam:${c.id}` === this._host.openId());
    for (const id in this._host.cameraDots() || {}) this._host.cameraDots()[id].classList.toggle("sel", cam?.id === id);
    if (cam) { this._host.camPop().render(cam); return; }
    if (this._host.openId() === "vac") { this._host.vacPop().render(); return; }
    if (this._host.openId()?.startsWith("tv:")) { this._host.tv().render(); return; }
    if (this._host.openId()?.startsWith("dev:")) { this._host.devPop().render(); return; }
    if (this._host.openId()?.startsWith("log:")) {
      const lc = (CAMS[this._host.floor()] || []).find((x) => `log:${x.id}` === this._host.openId());
      if (lc) { this._host.camLog().render(lc); return; }
    }
    const r = this._host.rooms().find((x) => x.id === this._host.openId());
    if (!r) { this.close(this._host.layer().querySelector(".pop:not(.out)")); return; }
    this._host.roomPop().render(r); // a szoba ablaka (room-popup.js)
  }
}
