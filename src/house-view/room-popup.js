// A szoba felugró ablaka (house-3d-view): létrehozás és koppintások (fűtés −/+, redőny, Poros, lámpák, hangulatfény, TV / eszköz alablak),
// elrendezés (egy vagy két oszlop), fejléc-összegzés, csempék (eszközök), úszó nevek, kamerák; csak a változott részek íródnak újra. Önálló
// rész: a ház többi része csak a render / tileHtml / deviceOn metódust hívja; a házzal a host felületen beszél (house-view.js _roomPop: a közös
// alap, a felugró ablakok kezelője, a szoba részei – lámpák, redőny, klíma, riasztás, TV, Poros –, a kamerák).
import { tileOn, tileOff, growBar, pop, roll, animate } from "../common/animations.js";
import { coverMotion } from "../common/cover-motion.js";
import { fitMarquee, fitMarqueeHtml, marqueeTime } from "../common/marquee.js";
import { fitChartAxis, bindChartScrub } from "../common/climate-view.js";
import { PRINTING, vacMode, escapeHtml } from "../common/data.js";
import { OFF_STATES, DOMAIN_ICON } from "../common/helpers.js";
import { E } from "../common/model/entities.js";

const PRINTER_STATE_LABELS = { idle: "Készenlétben", printing: "Nyomtat", processing: "Nyomtat", busy: "Nyomtat", stopped: "Megállt" };
// A klíma módja a szobaablak eszközcsempéjén (a house-device-card HVAC feliratai szerint).
const CLIMATE_MODE_LABELS = { heat: "Fűtés", cool: "Hűtés", dry: "Szárítás", fan_only: "Ventilátor", auto: "Auto", heat_cool: "Auto" };

/**
 * @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit,
 *   lights: () => import("./lights.js").Lights, covers: () => import("./covers.js").Covers, climate: () => import("./climate.js").Climate,
 *   alarms: () => import("./alarms.js").Alarms, tv: () => import("./tv.js").Tv, vacPop: () => import("./vacuum-popup.js").VacuumPopup,
 *   vac: () => import("./vacuum.js").Vacuum, calm: () => boolean, compact: () => boolean, climateState: (r: any) => any,
 *   cameraName: (e: string) => string, cameraFullscreen: (slot: any) => void, mountCameraCard: (slot: any, e: string) => Promise<boolean>,
 *   cameraFallbackHtml: (e: string) => string, realHass: () => any, toggle: (e: string, what: string) => void, moreInfo: (e: string) => void,
 *   navBack: (p: any, roomId: string) => any, navReturn: (p: any) => void }} RoomPopupHost
 */
export class RoomPopup {
  /** @param {RoomPopupHost} host */
  constructor(host) { this._host = host; }

  // A szoba ablaka: létrehozás (vagy a parkoló / rejtve megtartott szobaablak visszahozása), koppintások, kitöltés, elhelyezés (popups.js render hívja).
  render(r) {
    const H = this._host, Pk = H.popups, layer = Pk.layer();
    let p = /** @type {any} */ (layer.querySelector(".pop:not(.out)"));
    const back = (!p || p.dataset.r !== r.id) && H.navBack(p, r.id); // az alablakból vissza: a parkoló szobaablak (nem épül újra)
    if (back) p = back;
    let built = false, woke = false;
    if (!p || p.dataset.r !== r.id) {
      // A szoba rejtve megtartott ablaka (popups.js _keepRoomPopup) – ha ugyanarra a szobára és ugyanakkora rétegre épült, nem épül újra.
      const shape = this._shape(r, layer), kept = Pk.kept(r.id);
      if (kept && (kept._room !== r || kept._shape !== shape.key)) kept.remove();
      else if (kept) {
        Pk.close(p);
        p = Pk.wake(kept);
        p._quiet = true; // a rejtve töltött idő alatti változások azonnal látszanak, utólagos mozdulat nélkül (_fill)
        woke = true;
        this._mountCameras(p, r);
      }
    }
    if (!p || p.dataset.r !== r.id) {
      Pk.close(p);
      p = /** @type {any} */ (document.createElement("div"));
      p.className = "pop rp";
      p.dataset.r = r.id;
      p.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.target.closest("[data-close]")) { Pk.open(null); return; }
        const cs = ev.target.closest(".rp-cam")?.querySelector(".slot.cam");
        if (cs?._card) { H.cameraFullscreen(cs); return; } // kamerakép: teljes képernyő
        // Fűtés −/+: lépésköz és határ az entitásból; gyors koppintásnál a helyben léptetett értékről folytatja.
        const tb = ev.target.closest("[data-tset]");
        if (tb) {
          const c = H.climateState(r);
          const base = p._targetTemp && Date.now() - p._targetTemp.at < 4000 ? p._targetTemp.v : c?.set;
          if (base == null) return;
          let v = Math.round((base + Number(tb.dataset.tset) * c.step) / c.step) * c.step;
          v = +Math.min(c.max ?? v, Math.max(c.min ?? v, v)).toFixed(1);
          p._targetTemp = { v, at: Date.now() };
          // A kijelzett érték azonnal lép; a termosztát csak az utolsó koppintás után 0,6 mp-cel kapja meg a végső értéket.
          clearTimeout(p._targetTempTimer);
          p._targetTempTimer = setTimeout(() => H.callService("climate", "set_temperature", { entity_id: c.e, temperature: v }), 600); // hibakezeléssel
          this._fill(p, r);
          const sv = p.querySelector(".rp-set"), dir = Number(tb.dataset.tset);
          // Csak transform / opacity animál (a színt nem animáljuk: az minden képkockán újrafestene); a szín 0,6 mp-ig marad, aztán
          // visszaáll.
          if (sv && !H.calm()) {
            sv.style.color = dir > 0 ? "var(--c-heat)" : "var(--c-cool)";
            animate(sv, [{ transform: `translateY(${dir * 12}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" });
            clearTimeout(p._setColorTimer);
            p._setColorTimer = setTimeout(() => { const e = p.querySelector(".rp-set"); if (e) e.style.color = ""; }, 600);
          }
          return;
        }
        const cb = ev.target.closest("[data-cv]");
        if (cb) {
          const v = cb.dataset.cv;
          if (v === "stop_cover") { p._coverStopAt = Date.now(); p._coverTap = null; coverMotion().stop(r.cover); } else p._coverTap = { d: v === "open_cover" ? "up" : "dn", at: Date.now() };
          H.callService("cover", v, { entity_id: r.cover }); // hibakezeléssel
          this._fill(p, r);
          return;
        }
        const vb = ev.target.closest("[data-vseg],[data-vcmd],[data-vpop]");
        if (vb) { if (!H.vacPop().action(vb.dataset, p)) this._fill(p, r); return; }
        if (ev.target.closest(".rp-range")) return;
        // Hosszú nyomás után ne kapcsolja a lámpát is. Időkorlát nélkül, különben 1,25 mp-nél tovább nyomva a hangulatfény mellett a fő lámpa
        // is kapcsolhatna; a jelzőt a következő lenyomás törli.
        if (p._swallowClick) { p._swallowClick = false; return; }
        const tp = ev.target.closest("[data-tvpop]");
        if (tp) { Pk.push(`tv:${tp.dataset.tvpop}`, `[data-tvpop="${CSS.escape(tp.dataset.tvpop)}"] .rp-ico`); return; } // a TV-ablak (lapozva, push)
        const dp = ev.target.closest("[data-devpop]");
        if (dp) { Pk.push(`dev:${r.id}|${dp.dataset.devpop}`, `[data-devpop="${CSS.escape(dp.dataset.devpop)}"] .rp-ico`); return; } // az eszközablak (device-popup.js)
        const t = ev.target.closest("[data-tog],[data-more]");
        if (!t) return;
        if (t.dataset.tog) H.toggle(t.dataset.tog, `${r.name} – ${t.querySelector(".mq")?.textContent || "lámpa"}`); // a buborékban a csempe neve
        else H.moreInfo(t.dataset.more);
      });
      // Redőny csúszka: húzás közben csak a felirat és a sáv követi, elengedéskor állítja a pozíciót.
      p.addEventListener("input", (ev) => {
        const rg = ev.target.closest(".rp-range");
        if (!rg) return;
        const v = +rg.value;
        rg.closest(".rs")._dragging = true;
        // Húzás közben a gomb a kért érték, a sáv kitöltése (--p) marad a redőny valódi helyén; a százalék „most → cél”.
        const cur = Math.round(coverMotion().pos(r.cover) ?? v);
        rg.closest(".rp-cv").querySelector(".pc").textContent = cur === v ? `${v}%` : `${cur}% → ${v}%`;
      });
      p.addEventListener("change", (ev) => {
        const rg = ev.target.closest(".rp-range");
        if (!rg) return;
        rg.closest(".rs")._dragging = false;
        H.covers().setPending(r.cover, +rg.value); // a gomb a kért értéken marad, amíg a redőny elindul felé
        H.covers().live();
        H.callService("cover", "set_cover_position", { entity_id: r.cover, position: +rg.value }); // hibakezeléssel
      });
      for (const e of ["pointerup", "pointercancel"]) p.addEventListener(e, () => H.later(() => { let was = false; p.querySelectorAll(".rs").forEach((rs) => { if (rs._dragging) { rs._dragging = false; was = true; } }); if (was) H.update(); }, 600));
      // Hosszú nyomás a lámpacsempén: a kapcsoló hangulatfénye be/ki (a csempe közben újrarajzolódhat, ezért p-n figyeljük).
      p.addEventListener("pointerdown", (ev) => {
        p._swallowClick = false; // új mozdulat – az előző hosszú nyomás kattintás-elnyelése törlődik
        // A csúszka gombjára tett ujj már a lenyomáskor „húzásnak” számít – mozgó redőnynél a blokk képkockánként újrarajzolódna, és a kicserélt
        // csúszka elvenné a mozdulatot; a felengedés (lent) 600 ms múlva oldja.
        const rg = ev.target.closest(".rp-range");
        if (rg) rg.closest(".rs")._dragging = true;
        const t = ev.target.closest("[data-mood]");
        if (!t) return;
        const md = t.dataset.mood, x0 = ev.clientX, y0 = ev.clientY;
        const stop = () => { clearTimeout(p._longPressTimer); p.removeEventListener("pointerup", stop); p.removeEventListener("pointercancel", stop); p.removeEventListener("pointermove", mv); };
        const mv = (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) stop(); };
        p.addEventListener("pointerup", stop);
        p.addEventListener("pointercancel", stop);
        p.addEventListener("pointermove", mv);
        clearTimeout(p._longPressTimer);
        p._longPressTimer = setTimeout(() => {
          stop();
          p._swallowClick = true; // a felengedéskor jövő kattintás nem kapcsol
          navigator.vibrate?.(20);
          H.toggle(md, `${r.name} – esti fény`); // a buborékban ez a név (az entitásé hosszú)
        }, 550);
      });
      p.addEventListener("contextmenu", (ev) => { if (ev.target.closest("[data-mood]")) ev.preventDefault(); });
      const shape = this._shape(r, layer); // az új ablak beillesztése előtt mérve (nem kell hozzá újra elrendezni)
      layer.appendChild(p);
      Pk.armIdleClose(p);
      // Ha a funkciók száma már eldönti, egyből széles: a keskeny felépítés, kitöltés és mérés a tableten az ablaknyitás akadásának jó része volt;
      // különben keskeny, és ha nem fér ki, széles.
      if (shape.wideOk && shape.many) this._build(p, r, true);
      else {
        this._build(p, r, false);
        if (shape.wideOk && p.scrollHeight > shape.layerH - 12) this._build(p, r, true);
      }
      p._estimatedHeight = p.scrollHeight;
      p._room = r; p._shape = shape.key; // a rejtve megtartott ablak csak ugyanerre a szobára és rétegméretre használható újra
      built = true;
      this._mountCameras(p, r);
    }
    const h = H.hass();
    if (!built) this._fill(p, r); // a most felépített ablakot a _build már kitöltötte
    for (const slot of p.querySelectorAll(".slot.cam")) {
      if (slot._card) slot._card.hass = H.realHass() || h;
      else if (!slot.firstChild) slot.innerHTML = H.cameraFallbackHtml(slot._entity);
    }
    Pk.place(p, r);
    if (back) H.navReturn(p);
    if (woke) this._host.later(() => this._updateMarquees(p), 0); // a rejtve töltött idő alatt átírt csempenevek úszása
  }

  // Az ablak felépítését meghatározó adatok: görgetés helyett, ha egy oszlopban nem fér ki, széles változat (ha van hozzá hely).
  // Széles képernyőn (tablet) akkor is két oszlop, ha legalább 3 funkciója van, és mindkét oldalra jut (bal: fűtés / redőny /
  // takarítás, jobb: világítás / eszközök) – így nem nyúlik le a képernyő feléig; a kis szobák (pl. WC) keskenyek maradnak. Az
  // eszközök közül csak a létezők számítanak (_presentExtras) – hiányzó entitásoknál nem nyílik szélesre. key: ha ez változik, a
  // rejtve megtartott ablak nem használható újra (más a réteg mérete vagy a szakaszok köre).
  _shape(r, layer) {
    const layerW = layer.clientWidth, layerH = layer.clientHeight, ex = this._presentExtras(r).length;
    const nL = [r.climate && !r.fixed, r.cover, this._host.vacPop().segment(r)].filter(Boolean).length, nR = [r.lights?.length, ex].filter(Boolean).length;
    const many = !!(nL && nR && nL + nR + (r.cams?.length ? 1 : 0) >= 3), wideOk = layerW >= 600;
    return { layerW, layerH, many, wideOk, key: `${layerW}x${layerH}|${nL}|${nR}|${ex}|${r.cams?.length || 0}|${many}` };
  }

  // A szobaablak kameraképei (felépítéskor és a rejtve megtartott ablak újranyitásakor – parkolás alatt a kártya kikerül).
  _mountCameras(p, r) {
    const H = this._host, Pk = H.popups;
    for (const slot of p.querySelectorAll(".slot.cam")) {
      slot._entity = slot.dataset.e;
      H.mountCameraCard(slot, slot._entity).then((ok) => ok && p.isConnected && !p.classList.contains("out") && requestAnimationFrame(() => Pk.place(p, r)));
    }
  }

  // Csempe állapotváltása (az új elemen, a régi állapothoz képest): lámpa felgyúl / kialszik, eszköz (TV) képcsőszerűen be / ki.
  _animateTile(t, on, dev) {
    // A mozgás a közös animációs modulban van (common/animations.js: tileOn / tileOff).
    const ic = t.querySelector(".rp-ico");
    if (!ic || this._host.calm()) return;
    if (on) tileOn(t, ic, ic.firstElementChild, dev); else tileOff(ic.firstElementChild, dev);
  }

  // A ki nem férő csempenevek úszása: a túllógás mértékéből a távolság és az idő (kb. 25 px/mp). Nem végtelen – néhány kör után az elején
  // megáll (styles.js: iteration-count), ekkor a név „…”-tal levágva marad (.end); a fél kör ideje a közös futószövegé (common/marquee.js
  // marqueeTime – ugyanaz a képlet).
  _updateMarquees(root) {
    for (const tn of /** @type {any} */ (root.querySelectorAll(".tn"))) {
      const over = tn.firstElementChild.scrollWidth - tn.clientWidth;
      tn.classList.toggle("run", over > 2);
      if (over > 2) {
        tn.classList.remove("end");
        tn.style.setProperty("--d", `${-over}px`);
        tn.style.setProperty("--t", `${marqueeTime(over).toFixed(1)}s`);
        const mq = tn.firstElementChild;
        if (!mq._mqEnd) {
          mq._mqEnd = true;
          mq.addEventListener("animationend", () => { tn.classList.remove("run"); tn.classList.add("end"); });
        }
      }
    }
  }

  // Fekvő csempe: ikon balra, mellette a név (ha nem fér ki, úszik – _updateMarquees) és az állapot; tail – a csempe vége (a tévénél nyíl,
  // az égő lámpánál fényerőcsík). A name escape-elt szöveg, a sub HTML is lehet (pl. „Esti fény” kiemelés).
  tileHtml(cls, icon, name, sub, attrs = "", ring = "", tail = "") {
    return `<div class="rp-tile ${cls}" ${attrs}><span class="rp-ico ${ring}"><ha-icon icon="${icon}"></ha-icon></span>` +
      `<span class="tx"><span class="tn"><span class="mq">${name}</span></span><span class="ts">${sub}</span></span>${tail}</div>`;
  }

  // Eszköz megy-e: az állapota nem „ki” jellegű (a szenzorok közül csak a nyomtató számít eszköznek).
  deviceOn(x) {
    const s = this._host.hass().states[x.e];
    if (x.e === E.printer) return PRINTING.includes(String(s?.state).toLowerCase());
    return !!s && !OFF_STATES.includes(s.state) && !x.e.startsWith("sensor.");
  }

  // A szoba eszközei közül a létezők (átnevezett / törölt entitás nélkül) – az Eszközök szakasz és az ablak szélessége ebből számol; az r.extras hossza
  // nem döntő, mert hiányzó entitásoknál üres „ESZKÖZÖK” fejléc maradna, és az ablak üres jobb oldallal szélesre nyílna.
  _presentExtras(r) {
    const h = this._host.hass();
    return (r.extras || []).filter((x) => h.states[x.e]);
  }

  _extrasHtml(r) {
    const H = this._host, h = H.hass(), tv = H.tv();
    return (r.extras || []).map((x) => {
      const s = h.states[x.e];
      if (!s) return "";
      const dom = x.e.split(".")[0];
      const un = s.state === "unavailable";
      const on = this.deviceOn(x);
      const name = escapeHtml(x.name || s.attributes.friendly_name || x.e);
      const icon = x.icon || s.attributes.icon || DOMAIN_ICON[dom] || "mdi:dots-horizontal-circle-outline";
      const unit = s.attributes.unit_of_measurement ? " " + s.attributes.unit_of_measurement : "";
      // TV: a boxon futó alkalmazás (pl. „Netflix”) a „Be” helyett.
      const tvd = tv.definitions().find((d) => d.tv === x.e), app = tvd && tv.runningApp(tvd);
      // Klímánál a mód (és a cél) a „Be” helyett – a szobaablakba került klímák (Nappali, a két folyosó) csempéjén.
      const clim = dom === "climate" && on ? [CLIMATE_MODE_LABELS[s.state] || "Be", s.attributes.temperature != null ? `${String(s.attributes.temperature).replace(".", ",")}°` : ""].filter(Boolean).join(" · ") : "";
      const sub = un ? "Nem elérhető" : dom === "sensor" ? escapeHtml(PRINTER_STATE_LABELS[String(s.state).toLowerCase()] || `${s.state}${unit}`) : app ? app.n : clim || (on ? "Be" : "Ki");
      // A dashboard beállításában eszközkártyával megadott eszköz (x.dev, common/helpers.js mergeRoom) az eszközablakot nyitja
      // (device-popup.js); a tévé továbbra is a TV-ablakot.
      const attrs = tvd ? `data-tvpop="${x.e}"` : x.dev ? `data-devpop="${escapeHtml(x.e)}"` : x.more ? `data-more="${x.e}"` : "";
      return this.tileHtml(`d${un ? " un" : on ? " on" : ""}${x.ro ? " ro" : ""}`, icon, name, sub, attrs, "",
        tvd || x.dev || x.more ? `<ha-icon class="chev" icon="mdi:chevron-right"></ha-icon>` : ""); // nyíl azon, ami ablakot nyit
    }).join("");
  }

  _camerasHtml(r) {
    return `<div class="rs-t">Kamerák</div><div class="rp-cams ${r.cams.length === 1 ? "one" : ""}">${r.cams.map((e) =>
      `<div class="rp-cam" data-cam="${e}"><div class="slot cam" data-k="cam" data-e="${e}"></div>` +
      `<span class="live">ÉLŐ</span><span class="fs"><ha-icon icon="mdi:fullscreen"></ha-icon></span>` +
      `<div class="nm"><span>${this._host.cameraName(e)}</span><span class="who"></span></div></div>`).join("")}</div>`;
  }

  // A fejléc egysoros összképe – [osztály, szöveg] párok: hőfok, fűtés / pára, redőny, lámpák, eszközök, Poros. Ami éppen
  // megy, a saját színével áll (hot / cold / lit / dv / vc), a többi halvány.
  _summaryParts(r) {
    const H = this._host, h = H.hass(), st = (e) => h.states[e], f1 = (v) => Number(v).toLocaleString("hu-HU", { maximumFractionDigits: 1 }), out = [];
    const t = H.climate().roomTemperature(r);
    if (t != null) out.push(["", `${f1(t)}°`]);
    const c = r.climate && !r.fixed ? H.climateState(r) : null;
    if (c?.state === "active" && c.set != null) out.push([c.kind === "cool" ? "cold" : "hot", `${c.kind === "cool" ? "hűt" : "fűt"} ${f1(c.set)}°-ra`]);
    else { const hum = H.climate().roomHumidity(r); if (hum != null) out.push(["", `${Math.round(hum)}%`]); }
    const cv = r.cover && st(r.cover);
    if (cv && cv.state !== "unavailable" && cv.state !== "unknown") {
      // A közös mozgásmodell állása; menet közben „redőny nyílik / záródik” (nem a cél százaléka).
      const cm = coverMotion(); cm.ingest(h, [r.cover]);
      const pos = cv.attributes.current_position, mp = cm.pos(r.cover), pv = typeof pos === "number" ? Math.round(typeof mp === "number" ? mp : pos) : cv.state === "closed" ? 0 : 100;
      const md = cm.moving(r.cover) ? cm.dir(r.cover) : "";
      out.push(["", md === "up" ? "redőny nyílik" : md === "dn" ? "redőny záródik" : pv <= 0 ? "redőny zárva" : pv >= 100 ? "redőny nyitva" : `redőny ${pv}%`]);
    }
    const lit = (r.lights || []).filter((l) => st(l.e)?.state === "on").length;
    if (lit) out.push(["lit", `${lit} lámpa ég`]); else if (r.lights?.length) out.push(["", "lámpák ki"]);
    const devs = (r.extras || []).filter((x) => this.deviceOn(x)).map((x) => {
      const n = x.name || st(x.e).attributes.friendly_name || x.e, d = H.tv().definitions().find((q) => q.tv === x.e), app = d && H.tv().runningApp(d);
      return app ? `${n}: ${app.n}` : `${n} megy`;
    });
    if (devs.length > 2) out.push(["dv", `${devs.length} eszköz megy`]); else for (const d of devs) out.push(["dv", d]);
    const V = H.vacPop().segment(r) && H.vac().state(), vm = V && vacMode(st(V.c.entity)?.state);
    if (V && (vm === "run" || vm === "pause") && (V.room === "Lépcsőház" ? "Folyosó" : V.room) === r.name) out.push(["vc", `${V.c.name} ${vm === "run" ? "takarít" : "szünetel"}`]);
    return out;
  }

  // Az összkép kiírása; ha nem fér ki, fut – a közös futószöveg szerint, de az elemek színesek, ezért a kész HTML-lel. Csak változáskor
  // nyúl a DOM-hoz, a futás nem indul újra. A közös fitMarqueeHtml-t használja – ugyanaz az oda-vissza futás, mint a csempenevekné, és
  // néhány kör után az elején megáll.
  _fitSummary(el, parts) {
    const html = parts.map(([cls, tx]) => `<i class="si${cls ? " " + cls : ""}">${escapeHtml(tx)}</i>`).join("");
    el.classList.add("mqb", "sum");
    fitMarqueeHtml(el, html);
  }

  // Fejléc-összegzés (pl. „2 lámpa ég · TV megy”), ikon, kamerák személyjelzése.
  _popupStatus(p, r) {
    const h = this._host.hass(), st = (e) => h.states[e];
    const lit = (r.lights || []).filter((l) => st(l.e)?.state === "on").length;
    // Egysoros, színes összkép; telefonon csak ami éppen megy (színes elemek); ha semmi, a hőfok és a lámpák – a hőfok, a pára és a redőny
    // úgyis ott van az ablak blokkjaiban, így a sor nem fut. Ha így semmi sem maradna (pl. a Kívül nézet redőny-ablakai), legalább az első
    // elem (ott a redőny állapota).
    let parts = this._summaryParts(r);
    if (this._host.compact()) {
      const act = parts.filter(([cls]) => cls), calm = parts.filter(([, tx]) => /°$|lámp/.test(tx)).slice(0, 2);
      parts = act.length ? act : calm.length ? calm : parts.slice(0, 1);
    }
    this._fitSummary(p.querySelector(".hs"), parts);
    p.querySelector(".ri").classList.toggle("lit", !!lit);
    this._cameraPersonMarks(p);
  }

  // A szoba kameraképein a személyjelzés („most”) – a fejléc-összegzésből kiemelve, a tartalma változatlan.
  _cameraPersonMarks(p) {
    const h = this._host.hass(), st = (e) => h.states[e];
    for (const el of p.querySelectorAll(".rp-cam")) {
      const a = (this._host.config().cam_alerts || []).find((x) => x.camera === el.dataset.cam);
      const on = (a?.sensors || []).some((e) => st(e)?.state === "on");
      if (el.classList.contains("person") === on) continue;
      el.classList.toggle("person", on);
      el.querySelector(".who").innerHTML = on ? `<ha-icon icon="mdi:account"></ha-icon>most` : "";
    }
  }

  // A szoba ablakának tartalma: csak a változott részek íródnak újra (az úszó nevek és a csúszka miatt).
  _fill(p, r) {
    const put = (el, html) => {
      if (!el || el._html === html || el._dragging) return false;
      el.innerHTML = html;
      el._html = html;
      return true;
    };
    const q = (k) => p.querySelector(`[data-k="${k}"]`);
    const H = this._host, quiet = p._quiet; // quiet: a rejtve megtartott ablak újranyitása – az állapotváltások nem animálnak (az adat azonnal látszik)
    p._quiet = false;
    put(q("al"), H.alarms().html(r));
    const ch = { cl: put(q("cl"), H.climate().html(r, p)), cv: put(q("cv"), H.covers().html(r, p)), vc: put(q("vc"), H.vacPop().roomHtml(r, p)) };
    if (quiet) p._coverWord = p._vacuumButtons = null; // a _popupMotion így csak megjegyzi a mostani állapotot
    this._popupMotion(p, ch);
    bindChartScrub(p); // ujjal leolvasható görbe (egyszer köt, delegálással)
    fitChartAxis(p); // az időtengely feliratai ne fedjék egymást / a „most”-ot (minden kitöltéskor; csak változáskor mér)
    for (const [el, html] of [[p.querySelector(".lights"), H.lights().html(r)], [p.querySelector(".extras"), this._extrasHtml(r)]]) {
      if (!put(el, html)) continue;
      requestAnimationFrame(() => this._updateMarquees(el));
      // Ami az előző rajzoláshoz képest be- vagy kikapcsolt, az animál (az első rajzoláskor semmi).
      const dev = el.classList.contains("extras"), M = (p._tileStates ||= new Map());
      [...el.children].forEach((t, i) => {
        const k = (dev ? "d" : "l") + (t.dataset.tog || t.dataset.tvpop || t.dataset.devpop || t.dataset.more || i), on = t.classList.contains("on"), was = M.get(k);
        M.set(k, on);
        if (!quiet && was != null && was !== on && !t.classList.contains("un")) this._animateTile(t, on, dev);
        // A fényerőcsík felkapcsoláskor nő ki; fényerő-állításnál csak átáll. Az első rajzoláskor (ablaknyitás) nem animál – az adat azonnal látszik.
        const lv = t.querySelector(".lvl i");
        if (lv && !quiet && was != null && was !== on && on) growBar(lv, lv.style.getPropertyValue("--v") || 1, 120);
      });
    }
    this._popupStatus(p, r);
  }

  // A szobaablak blokkjainak mozgásai a közös animációs modulból (csak transform / opacity, egyszer futnak le; a play() csökkentett mozgásnál
  // nem csinál semmit). ch: mely blokk íródott most újra. A fűtésgörbe NEM animál, mert terheli a tabletet: az előzmény megérkezése után nem nő
  // fel alulról a görbe, nem nő ki balról a fűtési szakaszok sávja, nem pattan fel a mostani érték pontja: minden azonnal a helyén áll. A többi
  // mozgás animál.
  _popupMotion(p, ch) {
    // Redőny: az állapotszó változásakor (Nyitva → Nyílik → Félig …) a szó begördül.
    const word = p.querySelector(".cv-t b"), wt = word?.textContent || "";
    if (ch.cv && word && p._coverWord != null && p._coverWord !== wt) roll(word, 1);
    if (word) p._coverWord = wt;
    // Takarítás: amikor a gombsor lecserélődik (töltőn ↔ futás közben), az új gombok felpattannak.
    const vk = [...p.querySelectorAll(".vct .rp-btn")].map((b) => b.dataset.vcmd || (b.dataset.vseg ? "seg" : "vpop" in b.dataset ? "more" : "ok")).join("|");
    if (ch.vc && p._vacuumButtons != null && p._vacuumButtons !== vk) p.querySelectorAll(".vct .rp-btn").forEach((b) => pop(b));
    p._vacuumButtons = vk;
    // a hosszú feliratok futnak (a Takarítás sor két sora)
    for (const el of ch.vc ? p.querySelectorAll('[data-k="vc"] .mqb') : []) fitMarquee(el, el.textContent);
  }

  // A szoba ablakának felépítése. Keskeny: egy oszlop (figyelmeztetés, fűtés, redőny, világítás, eszközök, kamerák). Ha
  // így nem fér ki: széles, két oszlop (bal fűtés + redőny, jobb világítás + eszközök, kamerák a rövidebb oldalra); ha
  // a jobb oldalon minden szakasz egysoros, soronként párban, egyforma magasan.
  _build(p, r, wide) {
    const sec = (k, inner = "") => `<section class="rs" data-k="${k}">${inner}</section>`;
    // Fekvő csempék, soronként legfeljebb kettő (a sort kitöltik); a jobb oldali oszlopot a kamera tölti ki a maradék helyen (a két
    // oszlop egy vonalban végződik).
    const ex = this._presentExtras(r); // csak a létező eszközök
    const S = {
      al: r.alarms?.length ? `<div class="rp-als" data-k="al"></div>` : "",
      cl: r.climate && !r.fixed ? sec("cl") : "",
      li: r.lights?.length ? sec("li", `<div class="rs-t">Világítás</div><div class="rp-tiles lights"></div>`) : "",
      ex: ex.length ? sec("ex", `<div class="rs-t">Eszközök</div><div class="rp-tiles extras"></div>`) : "",
      cm: r.cams?.length ? sec("cm", this._camerasHtml(r)) : "",
      cv: r.cover ? sec("cv") : "",
      vc: this._host.vacPop().segment(r) ? sec("vc") : "",
    };
    let body, camsRight = false;
    if (!wide) body = S.al + S.cl + S.cv + S.li + S.ex + S.vc + S.cm;
    else {
      const L = [S.cl, S.cv, S.vc].filter(Boolean), R = [S.li, S.ex].filter(Boolean);
      if (S.cm) { if (L.length <= R.length) L.push(S.cm); else { R.push(S.cm); camsRight = true; } }
      body = `${S.al}<div class="rp-cols"><div class="rp-col">${L.join("")}</div><div class="rp-col">${R.join("")}</div></div>`;
    }
    p.classList.toggle("wide", wide);
    p._coverWord = p._vacuumButtons = null; // az újraépített ablak mozgásai elölről indulnak (_popupMotion)
    p.innerHTML = `<div class="hd">${this._host.popups.headerHtml(r)}</div>${body}`;
    // A látványterv méretei: bal oszlop 425 px, a jobb 415 px (két fekvő csempe), egyetlen csempénél keskenyebb; a csak csempékből álló
    // ablak keskenyebb (két csempe egymás mellett 460, egy 320 px).
    const most = Math.min(3, Math.max(0, r.lights?.length || 0, ex.length));
    p.style.width = "";
    if (wide) {
      const lw = 425, rw = most >= 2 || camsRight || S.cm ? 415 : 300;
      p.querySelector(".rp-cols").style.gridTemplateColumns = `minmax(0, ${lw}px) minmax(0, ${rw}px)`;
      p.style.width = `min(${40 + lw + 20 + rw}px, calc(100% - 12px))`;
    } else if (!S.cl && !S.cv && !S.cm && !S.vc) p.style.width = `min(${most >= 2 ? 460 : 320}px, calc(100% - 12px))`;
    p.querySelectorAll(".rs").forEach((s, i) => s.style.setProperty("--i", String(i)));
    this._fill(p, r);
  }
}
