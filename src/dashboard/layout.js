// Az elrendezés: a keret magassága és a rendszersávok, a ház helye és mérete, a bal felső szabad hely (kicsi szint, kültéri kamerák),
// telefonon az infó-oszlop tömör sávja.
import { animate, calm } from "../common/animations.js";
import { VIEW_FLOOR } from "./floors.js";
import { browserMod, hasOpenPopup } from "../common/ha-compat.js";

// az ennél alacsonyabb keret (fekvő telefon) a telefonos elrendezést kapja; fekvő helyzetben a ház mellett balra az óra /
// chipek oszlopa (LAND_L), jobbra az infó-sáv (LAND_R) – a .fr.land CSS-e ugyanezekkel a számokkal dolgozik
const LOW_H = 520, LAND_L = 196, LAND_R = 252;
// a kitöltős naptár legkisebb magassága álló kereten (~2 esemény: a kártya kerete, a nap fejléce és két sor)
const FILL_MIN = 160;

export class LayoutMixin {
  // a dashboard nézete a képernyő aljáig ér (kioszk módban a teljes képernyő)
  _fitHeight() {
    if (this._config?.fit_height === false) { this.style.height = "100%"; this._frame?.classList.remove("fs"); return; }
    // Telefonon a keret a teljes képernyőt fedi (lásd .fr.fs); váltáskor az elrendezés is újra lefut (a rendszersávok miatt). Ez
    // igaz fekvő telefonon (alacsony ablak) is; ott nincs 480 px-es alsó korlát, különben a 390 / 430 px magas képernyőn a keret 480
    // px magas lenne, és a dokk alja levágódna.
    const low = innerWidth < 700 || innerHeight < LOW_H, minH = low ? 240 : 480;
    if (this._frame && this._frame.classList.contains("fs") !== low) { this._frame.classList.toggle("fs", low); this._layout(); }
    const top = this.getBoundingClientRect().top + (window.scrollY || 0), h = Math.max(minH, innerHeight - Math.max(0, top));
    this.style.height = `${h}px`;
    // Ha a HA nézet margója miatt a lap pár px-szel mégis túlnyúlik, PC-n görgetősáv jelenik meg; felugró ablaknál a HA elrejti, a nézet
    // kiszélesedik, és a „fixed” háttérkép elcsúszik. Ezért a keret ennyivel alacsonyabb, így nincs görgetősáv. Nyitott browser_mod ablak
    // alatt a lap ~35 px-szel magasabb (PC 1115 / 1080, telefon 879 / 844), ezt nem szabad túlnyúlásnak venni (különben a keret alacsonyabb
    // lenne: alul fekete sáv, a dokk feljebb, és bezárás után is így maradna). Nyitott ablaknál ezért nem mér: a legutóbbi, ablak nélkül mért
    // korrekció marad; bezáráskor újramér (_watchPopups).
    let over = this._fitOver || 0;
    if (!this._popupOpen()) {
      const se = document.scrollingElement, o = se ? se.scrollHeight - se.clientHeight : 0;
      over = this._fitOver = o > 0 && o < 80 ? o : 0;
    }
    if (over > 0) this.style.height = `${Math.max(minH, h - over)}px`;
  }

  // van-e nyitott browser_mod ablak (ha-compat: hasOpenPopup)
  _popupOpen() { return hasOpenPopup(); }

  // Az ablak bezárása után a keret magassága újra számolódik (a záró mozgás alatt a lap még magasabb lehet, ezért később még
  // kétszer). A browser_mod a betöltés után jelenik meg; ha még nincs, 2 mp-enként újra próbál (legfeljebb egy percig).
  _watchPopups(tries = 0) {
    const bm = browserMod();
    if (!this.isConnected || (bm && this._popupWatched === bm)) return;
    if (!bm?.addEventListener) { clearTimeout(this._popupWatchTimer); if (tries < 30) this._popupWatchTimer = setTimeout(() => this._watchPopups(tries + 1), 2000); return; }
    this._unwatchPopups();
    this._onPopupClosed = () => {
      requestAnimationFrame(() => this.isConnected && this._fitHeight());
      for (const ms of [450, 1200]) setTimeout(() => this.isConnected && this._fitHeight(), ms);
    };
    bm.addEventListener("browser-mod-popup-closed", this._onPopupClosed);
    this._popupWatched = bm;
  }

  _unwatchPopups() {
    clearTimeout(this._popupWatchTimer);
    this._popupWatched?.removeEventListener("browser-mod-popup-closed", this._onPopupClosed);
    this._popupWatched = null;
  }

  // a rendszersávok magassága képpontban, csak a teljes képernyős (telefonos) keretben
  _safeArea() {
    const p = this._frame?.classList.contains("fs") && this._frame.querySelector(".sap");
    return p ? { t: p.offsetHeight, b: p.offsetWidth } : { t: 0, b: 0 };
  }

  _isNarrow() { return (this._frame?.clientWidth || 1024) < 700 || (this._frame?.clientHeight || 1638) < LOW_H; } // az alacsony keret is

  // ---- elrendezés (a keret méretéből; 1024 × 1638-as keretnél a tervezett számok) ----
  _layout() {
    this._header.measureEdge();
    const fr = this._frame;
    if (!fr) return;
    const W = fr.clientWidth, H = fr.clientHeight;
    if (!W || !H) { this._layoutSideSlot(); return; } // méret nélkül is: a látható szintek egyeztetése (lásd _layoutSideSlot)
    // Az alacsony keret (fekvő telefon, 844 × 390, 932 × 430) is a telefonos ágat kapja. Különben se nem keskeny, se nem széles volna, így az álló tablet
    // elrendezését kapná: a 240 px-es óra a házra lógna, a kicsi Emelet óriási lenne, a Földszint, az infó-oszlop és a dokk egymásra rajzolódna. Fekvő
    // helyzetben (land) a ház a teljes magasságot kapja a dokk fölött, középen; a szintválasztó felül középre, az infó-sáv jobbra, a ház mellé kerül, a
    // chipek balra, az óra alá (lásd .fr.land).
    const narrow = W < 700 || H < LOW_H, land = narrow && W > H * 1.3;
    fr.classList.toggle("land", land);
    // PC (fekvő, széles keret): a ház a középső sávban, fix szélességű infó-oszlop, középre zárt dokk
    const wide = !narrow && W >= 1100 && W / H > 1.15;
    fr.classList.toggle("wide", wide);
    // a nyitott oldal oszlopszáma (wide_columns) a széles / nem széles váltáshoz igazodik (közvetlen címnél az oldal ennél előbb nyílik)
    const pgc = this._pages.current() && (this._config.pages || []).find((x) => x.id === this._pages.current()), hac = pgc && fr.querySelector(".page .hac");
    if (hac) { const cols = wide && pgc.wide_columns ? pgc.wide_columns : pgc.columns; cols ? hac.style.setProperty("--cols", cols) : hac.style.removeProperty("--cols"); }
    const wasNarrow = fr.classList.contains("narrow");
    fr.classList.toggle("narrow", narrow);
    fr.querySelector("house-clock-card")?.toggleAttribute("compact", narrow); // az óra-blokk telefonos méretei
    fr.querySelector("house-person-card")?.toggleAttribute("compact", narrow); // a személy-jelzők telefonos mérete (kisebb kör, a felirat a kör alatt)
    if (wasNarrow !== narrow && this._hass) queueMicrotask(() => this._renderState()); // a zene-chip helye (felül / a chipek között)
    else { this._header.fitMusicChip(); this._header.marqueeChips(); }
    const sa = this._safeArea(); // a rendszersávok alá ne kerüljön a ház se
    const hdrH = (narrow ? 76 : 104) + sa.t, dockTop = H - (narrow ? 100 : 116) - (narrow && !land ? 48 : 0) - sa.b; // a dokk 8 px-re az aljától, a teteje változatlan
    const info = fr.querySelector("div.info"); // a chipek osztálya nem lehet „info”
    const put = (f, s, L, T) => {
      const el = this._floors[f]?.el;
      if (!el) return;
      el.style.setProperty("--pic-left", `${L.toFixed(1)}px`);
      el.style.setProperty("--pic-top", `${T.toFixed(1)}px`);
      el.style.setProperty("--pic-width", `${(1920 * s).toFixed(1)}px`);
      el.style.setProperty("--pic-height", `${(1200 * s).toFixed(1)}px`);
    };
    // Széles keretben a ház a bal oszlop (óra, chipek) és a jobb infó-oszlop közötti sávba kerül. Fekvő telefonon a ház az óra /
    // chipek oszlopa (LAND_L) és a jobb oldali infó-sáv (LAND_R, lásd .fr.land .info.strip.col) között van.
    const INFO_W = 400, xl = wide ? this._header.edgeLeft() + 390 : land ? LAND_L : 0, xr = wide ? W - INFO_W - 8 - 24 : land ? W - LAND_R : W;
    // a középre zárt dokk 16 px-cel az infó-oszlop előtt
    // véget ér, ha így is legalább tablet-széles (1024 px) marad – ekkor az infó-oszlop a keret aljáig érhet (dockFree). Különben a 1280 px-es dokk
    // marad, és az oszlop a dokk teteje fölött áll meg
    const dockW = W - 2 * (INFO_W + 8 + 16), dockFree = wide && dockW >= 1024;
    fr.querySelector(".dock").style.width = dockFree && dockW < 1280 ? `${dockW}px` : "";
    // a hő- / páratérkép színskálája (.legend) a dokk fölött: alja lgB px-re a keret aljától, ~40 px magas
    const lgB = (narrow ? 152 : 136) + sa.b, legendTop = H - lgB - 40, mapOn = !!this._map.mode();
    const single = (f, top, bottom) => {
      // Telefonon a ház a teljes szélességet kitölti (nincs 85 %-os kicsinyítés és lefelé tolás). Tableten 12 px-re a
      // szélektől, az infó-oszlop és a dokk közötti sávban középen áll. A forgatható „Kívül” nézetnél a csomag doboza
      // számít (minden szögből befoglal, így forgatáskor nem változik a méret).
      const [x0, x1, y0, y1] = this._floors[f]?.el.houseBox?.();
      let s = Math.min((xr - xl - (narrow ? 16 : 24)) / (x1 - x0), (bottom - top) / (y1 - y0));
      // Telefonon (a szélesség szab határt) a ház a dokk fölé kerül, nem középre, különben ~170 px üres sáv maradna alatta.
      let T = narrow && !land ? bottom - 36 - y1 * s : (top + bottom) / 2 - ((y0 + y1) / 2) * s; // fekvő telefonon középen
      // a nagy ház mindig fixen lent áll: álló tableten a ház a dokk fölé tapad, nem a sávja közepére –
      // így nem jön feljebb, ha az infó-oszlop rövidebb. A ház alja és a dokk (menü) között 60 px
      // (bottom = a dokk teteje − 6)
      if (this._frame.classList.contains("side-hdr") && !narrow && !wide) { s = Math.min(s, (bottom - 54 - top) / (y1 - y0)); T = bottom - 54 - y1 * s; }
      // Bekapcsolt hő- / páratérképnél (Földszint, Emelet; a Kívül nézetben nincs) a ház alja a színskála fölött marad, különben a skála a homlokzat alsó ~40 px-ét és a
      // bejárati ajtó jelölőjét takarná. A ház csak annyival kerül feljebb, amennyi kell (1024 × 1638-on a Földszint nem mozdul, az Emelet ~30 px-et); ha a sávjában
      // nincs hely, kicsit kisebb lesz. A térkép nélküli elrendezés nem változik.
      const lb = Math.min(bottom, legendTop - 8);
      if (!narrow && mapOn && VIEW_FLOOR[f] !== "kulso" && T + y1 * s > lb) { s = Math.min(s, (lb - top) / (y1 - y0)); T = lb - y1 * s; }
      put(f, s, (xl + xr) / 2 - ((x0 + x1) / 2) * s, T);
      return T + y0 * s; // a ház tetejének helye (lásd lent, setTransientRoom)
    };
    if (!narrow) info.hidden = false; // telefonon a _infoFit dönt (sáv vagy rejtett)
    for (const f in this._floors) this._floors[f].el.toggleAttribute("compact", narrow); // telefonon kisebb jelölők (house-3d-view)
    // nem telefonon a személyek és a csengő a bal oszlopba, az óra-blokk alá kerülnek (fr.side-hdr: a
    // .hdr sor az óra alatt, balra igazítva, a kapszulák jobbra nyílnak – person-card mirror); az infó-oszlop a képernyő tetejéig felcsúszik.
    // álló telefonon is így, kisebb közökkel – a jobb oldal felső része az infó-sávé, a naptár több eseményt mutat.
    // Fekvő telefonon (land) a fejléc jobbra fent marad: a bal oszlop alacsony, a chipeké
    const clk = fr.querySelector(".clk"), sideHdr = !land, infoTop = sideHdr ? 8 + sa.t : 78, gap = narrow ? 12 : 20;
    info.style.top = `${infoTop}px`;
    fr.classList.toggle("side-hdr", sideHdr);
    fr.querySelector("house-person-card")?.toggleAttribute("mirror", sideHdr);
    const hdr = fr.querySelector(".hdr"), clkBottom = Math.round(6 + sa.t + (clk.offsetHeight || 200));
    if (sideHdr) hdr.style.top = `${clkBottom + gap}px`; else hdr.style.top = ""; // a névnap alatt ugyanakkora rés, mint a személyek és a chipek között
    const sideH = sideHdr ? hdr.offsetHeight : 0; // a teljes sor (a zene-chip a személyek alatt, új sorban is lehet)
    fr.querySelector(".chips").style.top = `${clkBottom + gap + (sideH ? sideH + gap : 0)}px`; // 20 (telefonon 12) px térköz az óra blokkja és az első chip között (mindenhol)
    // Álló keretben az oszlop legalább 320 px széles (különben 700–1023 px között W / 2 + 156-tól indulna: 800 px-en csak 236 px, az időjárás fejléce levágva,
    // a hősávok pöttyé zsugorodnának), de az óra számjegyeit nem takarja (az oszlop teteje az óra magasságában van); 1024 px-en nem változik. Az óra
    // számjegyei az óra-blokk árnyék-DOM-jában vannak (.tm); a keret saját .tm-jét nem szabad keresni, az nincs. Különben az infó-oszlop 700–1023 px-en
    // rácsúszhatna az órára.
    const tmR = clk.querySelector("house-clock-card")?.shadowRoot?.querySelector(".tm")?.getBoundingClientRect(), clkR = tmR?.width ? tmR.right - fr.getBoundingClientRect().left : 0;
    info.style.left = `${Math.round(wide ? W - INFO_W - 8 : Math.max(Math.min(Math.max(W / 2 + 156, W - 356), W - 8 - 320), clkR + 16))}px`;
    // álló tableten az infó-oszlop alja legfeljebb a teljes méretű ház teteje (a ház a dokk fölé kerülhet, de nem kicsinyedik).
    // A kitöltős naptár (fill: true) eddig ér: ne a 4 esemény szabja meg a méretét, hanem ameddig a 3D-ig lefér.
    // A felső korlát a LÁTHATÓ szint házdobozával számol (nem a három szint legmagasabbikával, ami szintváltáskor nem ugrana, de Földszinten
    // egy eseménnyel kevesebbet mutatna) – a több esemény fontosabb, az ugrást vállaljuk
    let infoMax = Math.max(120, dockFree ? H - 8 - sa.b - infoTop : dockTop - infoTop - (wide ? 16 : 260));
    this._infoExact = !narrow && (!wide || dockFree); // a kitöltős naptár pontosan a kapott magasságig ér (lásd _fillInfo)
    const box = !narrow && !wide && this._floors[this._view]?.el.houseBox?.();
    // side-hdr: a ház alja 60 px-re a dokk fölött (lásd single), a naptár legfeljebb a ház teteje fölött 12 px-ig ér: a ház mérete és helye fix
    if (box) infoMax = Math.max(160, Math.min(infoMax, dockTop - (sideHdr ? 60 : 6) - ((box[3] - box[2]) * (xr - xl - 24)) / (box[1] - box[0]) - 12 - infoTop));
    // A kitöltős naptárnak legalább ~2 esemény helye marad (FILL_MIN px): keskenyebb álló kijelzőn (pl. 800 px) a ház teteje ennél
    // lejjebb nem engedné, ott a ház lesz kisebb (a sávjába illesztve), nem a naptár tűnik el.
    if (box) { const r = this._infoRest(); if (r.fill) infoMax = Math.max(infoMax, Math.min(r.rest + FILL_MIN * r.fill, dockTop - infoTop - 260)); }
    info.style.maxHeight = `${Math.round(infoMax)}px`;
    if (!narrow) this._fillInfo(infoMax);
    this._infoFade?.();
    // Álló tableten a kitöltős naptár átmeneti hibasora (_infoTransient) nem tolja lejjebb a házat (és a kicsi szintet, lásd _sideSlotRect). A naptár így
    // legfeljebb a ház tetejéig maradó helyen nőhet (setTransientRoom); ha ott nincs elég hely (szűk álló kijelző, ahol a ház a sávjába szorul), a lista rövidül.
    // PC-n és telefonon a ház helye nem függ az infó-oszlop magasságától.
    const tablet = !narrow && !wide, infoB = infoTop + (info.offsetHeight || 0) - (tablet ? this._infoTransient() : 0);
    const top = land ? 66 + sa.t /* a felül középre került szintválasztó alatt */ : narrow ? hdrH + 20 : wide ? 40 + sa.t : Math.min(dockTop - 300, infoB + 12);
    const houseTop = single(this._view, top, dockTop - 6);
    this._mainHouseTop = houseTop; // a kicsi szint ehhez igazodik (side-hdr: közvetlenül a nagy ház fölé, lásd _layoutSideSlot)
    for (const c of this._cards?.info || []) c.setTransientRoom?.(tablet ? houseTop - 4 - infoB : Infinity);
    this._infoLaidOutHeight = info.offsetHeight;
    fr.querySelector(".legend").style.bottom = `${lgB}px`;
    if (!this._viewLensAnim || this._viewLensAnim.playState !== "running") this._moveViewLens(null);
    requestAnimationFrame(() => { this._clampMarks(); this._infoFit(); });
    this._layoutSideSlot();
    // A látszó „Poros végzett” buborék helye az új elrendezésből is újraszámolódik (popups.js placeVacuumDone), különben csak a megjelenésekor és az üzenetbuborék
    // váltásakor mérődne. Így nem takarná a 20 mp alatt bekapcsolt hőtérkép színskáláját (tablet: 254 × 39 px), és telefon-forgatás (fekvő → álló) után sem a szintsáv
    // gombjait (ott a koppintás a buborékot zárná be, nem szintet váltana). A térkép be- / kikapcsolása (heat-map.js set) és az átméretezés is ide fut.
    if (fr.querySelector(":scope > .vdone.on")) this._popups.placeVacuumDone();
  }

  // a bal felső szabad hely (az óra és a chipek alatt, az infó-oszlop mellett, a nagy ház fölött), a chipeket kikerülve; null, ha nincs
  _sideSlotRect() {
    const fr = this._frame;
    if (!this._sideSlotEnabled()) return null;
    const F = fr.getBoundingClientRect(), clk = fr.querySelector(".clk"), info = fr.querySelector("div.info"), chips = fr.querySelector(".chips");
    if (!clk || !info || info.hidden) return null;
    const rel = (r) => ({ x0: r.left - F.left, y0: r.top - F.top, x1: r.right - F.left, y1: r.bottom - F.top });
    const I = rel(info.getBoundingClientRect()), C = rel(clk.getBoundingClientRect());
    let R = { x0: this._header.edgeLeft(), y0: C.y1 + 16, x1: I.x0 - 14, y1: I.y1 - 2 - this._infoTransient() }; // a naptár átmeneti hibasora nélkül
    // a chipek: ahol több hely marad – alattuk vagy mellettük
    const cs = [...(chips?.children || [])].filter((c) => c.getClientRects().length && !c.hidden).map((c) => rel(c.getBoundingClientRect()));
    // a kicsi szint a nagy ház fölött áll, és a chipek miatt nem lesz kisebb – legfeljebb 24 px-et rájuk lóghat;
    // a sáv alja a nagy ház teteje (a helyét a _layoutSideSlot a sáv aljához igazítja)
    if (fr.classList.contains("side-hdr") && this._mainHouseTop) {
      const U = cs.length ? cs.reduce((a, c) => ({ x1: Math.max(a.x1, c.x1) }), { x1: 0 }) : null;
      R = { x0: Math.max(R.x0, U ? U.x1 - 24 : R.x0), y0: R.y0, x1: R.x1, y1: this._mainHouseTop - 40, bottom: true }; // 40 px rés (10-zel „túl közel kerül a két szint”)
      return R.x1 - R.x0 > 160 && R.y1 - R.y0 > 120 ? R : null;
    }
    if (cs.length) {
      const U = cs.reduce((a, c) => ({ x0: Math.min(a.x0, c.x0), y0: Math.min(a.y0, c.y0), x1: Math.max(a.x1, c.x1), y1: Math.max(a.y1, c.y1) }));
      const below = { ...R, y0: Math.max(R.y0, U.y1 + 12) }, right = { ...R, x0: Math.max(R.x0, U.x1 + 12) }, A = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
      R = A(below) >= A(right) ? below : right;
    }
    return R.x1 - R.x0 > 160 && R.y1 - R.y0 > 120 ? R : null;
  }

  _layoutSideSlot() {
    const fr = this._frame;
    if (!fr) return;
    // A setConfig új keretet (új .chips elemet) épít, a megfigyelő pedig mindig a mostanit figyelje (különben a régi,
    // eltávolított elemet figyelné tovább).
    const chips = fr.querySelector(".chips");
    if (chips && (!this._chipsResizeObserver || this._chipsObservedEl !== chips)) {
      this._chipsResizeObserver?.disconnect();
      this._chipsResizeObserver ||= new ResizeObserver(() => this._layoutSideSlot());
      this._chipsResizeObserver.observe(chips);
      this._chipsObservedEl = chips;
    }
    const R = this._sideSlotRect(), mk = this._miniView();
    // A látható 3D-s szintek a választott nézethez igazodnak. Az első nézetbeállításkor a keretnek még nincs narrow / wide osztálya,
    // ezért a kicsi szint (álló tablet) PC-n és mobilon is megjelenne, és ott maradna (PC-n a Földszint fölé rajzolva). Itt, az
    // elrendezés után újra egyeztetünk: ami nem látszik, rejtve lesz; ha álló tabletre vált, a kicsi szint előjön.
    const show = new Set(this._shownFloors());
    if (mk && show.has(mk) && !this._floors[mk]) this._floorView(mk);
    for (const [k, x] of Object.entries(this._floors)) {
      const mini = k === mk, on = show.has(k);
      x.el.toggleAttribute("mini", mini); if (mini) x.el.toggleAttribute("compact", true);
      if (on !== x.el.hidden) continue;
      if (on && this._hass) x.el.hass = this._hass;
      x.el.hidden = !on;
      x.el.refreshCameraAlerts?.();
    }
    if (mk && R && this._floors[mk]) {
      const el = this._floors[mk].el, [x0, x1, y0, y1] = el.houseBox?.() || [0, 1920, 0, 1200], s = Math.min((R.x1 - R.x0) / (x1 - x0), (R.y1 - R.y0) / (y1 - y0));
      // side-hdr: a kép alja a sáv alján (a nagy ház teteje fölött), nem középen
      const L = (R.x0 + R.x1) / 2 - ((x0 + x1) / 2) * s, T = R.bottom ? R.y1 - y1 * s : (R.y0 + R.y1) / 2 - ((y0 + y1) / 2) * s;
      // A vászon egyszer méreteződik át. A régi és új téglalap között a kompozitor mozgatja a képet.
      const bounds = [L, T, 1920 * s, 1200 * s].map(n => Number(n.toFixed(1)));
      const keys = ["--pic-left", "--pic-top", "--pic-width", "--pic-height"];
      const old = keys.map(k => parseFloat(el.style.getPropertyValue(k)));
      if (bounds.some((n, i) => n !== old[i])) {
        this._miniMotion?.cancel();
        keys.forEach((k, i) => el.style.setProperty(k, bounds[i] + "px"));
        const pic = el.picture;
        if (pic && !el.hasAttribute("noanim") && !calm() && old.every(Number.isFinite)
            && old[2] > 0 && old[3] > 0 && bounds[2] > 0 && bounds[3] > 0) {
          const x = old[0] - bounds[0], y = old[1] - bounds[1];
          const scale = old[2] / bounds[2];
          this._miniMotion = animate(pic, [
            { transformOrigin: "0 0", transform: `translate(${x}px,${y}px) scale(${scale})` },
            { transformOrigin: "0 0", transform: "none" },
          ], { duration: 500, easing: "cubic-bezier(.4,0,.2,1)", group: "level" });
        }
      }
    }
    this._camTiles.layout(this._view === "k3" ? R : null);
  }

  // telefonon (keskeny keret) az infó-oszlop kártyái tömör sávként (strip) a chipek / óra alatt, a ház legfelső jelölője fölött.
  // Ha kevés a hely, csak az időjárás, ha az sem fér el, rejtett. A kártyák (house-weather-card, house-calendar-card) a strip
  // attribútumra a saját tömör sorukat rajzolják (ugyanazok a feliratkozások és koppintások), és house-strip eseménnyel jelzik, ha megváltozott.
  _infoFit() {
    const fr = this._frame, info = fr?.querySelector("div.info");
    if (!info) return;
    const narrow = fr.classList.contains("narrow"), cards = this._cards?.info || [];
    const strip = narrow && this._config.phone_info !== false && cards.length > 0;
    const land = fr.classList.contains("land"); // fekvő telefon – mindig a jobb oldali sáv (a ház mellett)
    const col = strip && (land || this._config.phone_info !== "strip"); // alap a két sáv; phone_info: "strip" = a teljes szélességű sáv a chipek alatt
    info.classList.toggle("strip", strip);
    info.classList.toggle("col", col);
    for (const c of cards) if (c.hasAttribute("strip") !== strip || c.hasAttribute("col") !== col) { c.toggleAttribute("strip", strip); c.toggleAttribute("col", col); c.refresh?.(); }
    if (!narrow) return;
    if (!strip) { info.hidden = true; return; }
    const F = fr.getBoundingClientRect(), chips = fr.querySelector(".chips"), clk = fr.querySelector(".clk");
    const above = (chips?.children.length ? chips : clk)?.getBoundingClientRect();
    let top = (above ? above.bottom - F.top : 200) + 8;
    if (col) { // a jobb sáv a fejléc (person-chipek / csengő) alatt kezdődik
      let hb = 0;
      for (const el of fr.querySelectorAll(".hdrc > *, .hdr .hb")) { const b = el.getBoundingClientRect(); if (b.height) hb = Math.max(hb, b.bottom - F.top); }
      top = fr.classList.contains("side-hdr") ? 8 + this._safeArea().t : (hb || 64) + 40; // a bal oszlopos fejlécnél a sáv a képernyő tetején kezdődik; különben 10 → 40 px, mint PC-n (infoTop 104 = 64 + 40): a person-chipek alatti felirat (pl. „Mintaváros / 2ó”) ebbe a résbe kerül, nem lóg az időjárásba
    }
    // a látható szint legfelső jelölője (ha még nincs: a kép teteje)
    // a sáv alja legfeljebb a ház teteje is (a doboza a képen; a jelölőtől 8 px rés, a háztetőig rés nélkül, mint a Földszinten –
    // a 2 px-es tűrés a kerekítésé, így a Földszint telefonon változatlan). Kívül nézetben a jelölők a falakon vannak, a naptár-sáv különben a tetőre lógna
    // (390 px-en 89, 360 px-en 45 px-en takarná), Emeleten a tető sarkára.
    // limMk: a legfelső jelölő; a csak időjárásos sáv (first-only) csak ehhez igazodik: alacsony képernyőn, pl. 375 × 667, a ház tetejéig nem
    // férne ki, és eltűnne – így az időjárás marad, a naptár sosem lóg a házra
    let lim = Infinity, limMk = Infinity;
    if (land) { const d = fr.querySelector(".dock")?.getBoundingClientRect(); lim = limMk = d?.height ? d.top - F.top : F.height; } // fekvő telefonon a ház mellett: a dokkig
    else for (const f of this._shownFloors()) {
      const el = this._floors[f]?.el, p = el?.picture?.getBoundingClientRect(), hb = el?.houseBox?.();
      for (const m of el?.markerElements?.() || []) { const b = m.getBoundingClientRect(); if (b.height) limMk = Math.min(limMk, b.top - F.top); }
      if (!isFinite(limMk)) { if (p?.height) limMk = p.top - F.top + 20; }
      lim = Math.min(lim, limMk);
      if (p?.width && hb) lim = Math.min(lim, Math.ceil(p.top - F.top + hb[2] * (p.width / 1920)) + 8 + 2);
    }
    if (!isFinite(lim)) lim = top + 200;
    if (!isFinite(limMk)) limMk = lim;
    const avail = lim - 8 - top;
    info.style.top = `${Math.round(top)}px`;
    info.hidden = false;
    info.classList.remove("first-only");
    const kids = [...info.children], k1 = kids.find((c) => c.localName === "house-weather-card") || kids.find((c) => c.offsetHeight > 0) || kids[0];
    for (const c of kids) c.classList.toggle("k1", c === k1);
    // a két telefonos kártya kb. fele-fele, mint a tableten: az időjárás legfeljebb a sáv feléig ér, a naptáré a többi
    if (col) for (const c of cards) c.setStripRoom?.((avail - (parseFloat(getComputedStyle(info).rowGap) || 0)) / 2);
    if (col) this._fillInfo(avail); // a kitöltős naptár annyi eseményt mutat, amennyi a ház legfelső jelölőjéig elfér
    if (info.scrollHeight > avail) info.classList.add("first-only");
    if (info.scrollHeight > Math.max(avail, limMk - 8 - top)) info.hidden = true; // csak az időjárás: a legfelső jelölőig
  }

  // az infó-oszlop kártyáinak átmeneti többlet-magassága px-ben (house-calendar-card transientHeight: a kitöltős lista alatti hibasor, ha a
  // lista mellett is elfér); a 3D-s ház és a kicsi szint helye ezt nem követi, így a naptárhiba idejére nem ugranak le és vissza
  _infoTransient() { return (this._cards?.info || []).reduce((a, c) => a + (+c.transientHeight || 0), 0); }

  // az infó-oszlop nem kitöltős kártyáinak és a hézagoknak a magassága (rest), és a kitöltős kártyák száma (fill) – lásd _fillInfo
  _infoRest() {
    const info = this._frame?.querySelector("div.info"), fill = (this._cards?.info || []).filter((c) => c.setFillHeight && c.parentNode === info);
    if (!info || !fill.length) return { rest: 0, fill: 0 };
    const gap = parseFloat(getComputedStyle(info).rowGap) || 0, kids = [...info.children].filter((c) => fill.includes(c) || c.offsetHeight > 0);
    return { rest: kids.filter((c) => !fill.includes(c)).reduce((a, c) => a + c.offsetHeight, 0) + gap * Math.max(0, kids.length - 1), fill: fill.length };
  }

  // A kitöltős infó-kártyák (setFillHeight, pl. a naptár fill: true-val) a többi kártya és a hézagok után maradó magasságot kapják.
  // maxH: az infó-oszlop teljes magassága (tableten a 3D-s ház tetejéig, PC-n a dokkig, telefonon a ház legfelső jelölőjéig)
  _fillInfo(maxH) {
    const info = this._frame?.querySelector("div.info"), fill = (this._cards?.info || []).filter((c) => c.setFillHeight && c.parentNode === info);
    if (!info || !fill.length) return;
    const gap = parseFloat(getComputedStyle(info).rowGap) || 0, kids = [...info.children].filter((c) => fill.includes(c) || c.offsetHeight > 0);
    const rest = kids.filter((c) => !fill.includes(c)).reduce((s, c) => s + c.offsetHeight, 0);
    let each = (maxH - rest - gap * Math.max(0, kids.length - 1)) / fill.length;
    // az időjárás és a naptár egyenlően osztozik: a bal oszlopos fejléc mellett (side-hdr) a kitöltős naptár legfeljebb
    // akkora, mint a többi kártya (az időjárás) – a két kártya egyforma magas; a maradék hely a 3D-s házé
    // álló tableten nincs ilyen korlát, és a naptár nem egész eseménynél áll meg – lefelé a ház tetejéig tart.
    // PC-n is pontos, ha a dokk nem lóg az oszlop alá (_infoExact) – a naptár alja egy vonalban az időjáráséval
    const wide = this._frame.classList.contains("wide"), exact = !this._frame.classList.contains("narrow") && !!this._infoExact;
    if (wide && kids.length === 2 && rest > 0) each = Math.min(each, rest);
    for (const c of fill) c.setFillHeight(Math.max(0, each), exact);
  }
}
