// house-dashboard-impl – az állapotrajz: a fejléc csengője, a chipek (értesítések, zene), a dokk (kapu, jelvények, redőnygombok) és az oldalcímek
// a hass szerint; a mozgó kapu élő állása; a fejléc csúsztatása a csengő megjelenésekor.
// Önálló rész: a saját állapota a chipek / oldalcímek utolsó kulcsa, a már látott chipek és a kapu élő állásának időzítője; a kerettel
// a host felületen beszél (house-dashboard.js _stateRender). A frissítés irányítása (mikor kell rajzolni, a figyelő hass, a riasztó gombja) a
// keret _renderState-je. Nyilvános: render, gateLive, invalidate, invalidateChips, dispose.
import { calm, animate, play, pop, leave, EASE } from "../common/animations.js";
import { escapeHtml } from "../common/data.js";
import { NIGHT_ENTITY, NIGHT_RGB, nightLimit } from "../common/helpers.js";
import { gateKnown, gatePos, GateLive } from "../common/gate.js";
import { E } from "../common/model/entities.js";
import { dueSummary, chipText } from "../common/domain/bills.js";
import { activeNotifications } from "../common/domain/notifications.js";
import { laundryRows } from "../common/domain/laundry.js";
import { TIER, EQUALIZER_HTML, orderChips, splitChips, moreChip, syncChips } from "./chips.js";

const SOON_MS = 30 * 60e3; // az emlékeztető ennyivel előtte sürgős

/**
 * @typedef {object} StateRenderHost
 * @property {() => any} config
 * @property {() => any} frame  a keret gyökéreleme
 * @property {() => any} hass  a rajz alatt a figyelő hass (a mag _renderState-je cseréli)
 * @property {() => any} header  a fejléc (header.js)
 * @property {() => any} pages  a Több panel és az oldalak (pages.js)
 * @property {() => any} dock  a dokk gyorsgombjai (dock-actions.js)
 * @property {() => any} reminders  az emlékeztetők és az időzítők (reminders.js)
 * @property {() => any} chipSheet  a „még N” chip ablaka (chip-sheet.js)
 * @property {() => boolean} laundryOnHouse  a földszint nagyban látszik (a mosás / szárítás a Mosókonyha jelölőjén van, nem a fejlécben)
 * @property {() => void} layout  újra-elrendezés
 * @property {() => void} infoFitSoon  az infó-sáv igazítása (telefonon a chipek alatt)
 * @property {(name: string) => string} icon
 * @property {() => boolean} isConnected
 */
export class StateRender {
  /** @param {StateRenderHost} host */
  constructor(host) {
    this._host = host; this._chipsKey = null; this._titleStateKey = null; this._seenChips = null; this._hidden = [];
    this._gateLive = new GateLive(() => this._gateNow(), (el, pos) => { const pe = el.querySelector(".pc"), t = `${Math.round(pos)}%`; if (pe && pe.textContent !== t) pe.textContent = t; });
  }
  // új beállításnál a chipek és az oldalcímek újra kirajzolódnak
  invalidate() { this._chipsKey = this._titleStateKey = this._seenChips = null; }
  // a chipek a következő rajzoláskor újra (pl. egy chip kikapcsolása után – interaction.js): a pipát mutató elem is cserélődik
  invalidateChips() {
    this._chipsKey = null;
    for (const el of this._host.frame()?.querySelectorAll(".chips > .chip, .chs-l > .chip") || []) el._html = null;
  }
  // a fejlécből kimaradt chipek (a „még N” ablaka mutatja)
  hiddenChips() { return this._hidden; }
  // a keret leválásakor a kapu élő állása leáll
  dispose() { this.gateLive(false); }

  // a fejléc jobb oldala (személy-jelzők) a csengő megjelenésekor / eltűnésekor a régi helyéről csúszik az újra (FLIP: mérés, változtatás,
  // mérés, transform – mint a személy-kapszula nyílásakor a szomszéd); a mozgás idejére a kapszulák üvege elmosás nélküli (person-card setMoving).
  // A zene-chipet a header.js csúsztatja (markMoved → fitMusicChip2026, a következő measureEdge-nél)
  _flipHeader(change) {
    const els = [...this._host.frame().querySelectorAll(".hdrc > *")].filter((e) => e.getClientRects().length), before = els.map((e) => e.getBoundingClientRect().left);
    change();
    this._host.header().markMoved();
    if (calm()) return;
    els.forEach((e, i) => {
      const dx = before[i] - e.getBoundingClientRect().left;
      if (Math.abs(dx) < 0.5) return;
      e.setMoving?.(true);
      const a = play(e, [{ transform: `translateX(${dx.toFixed(1)}px)` }, { transform: "none" }], { duration: 420, easing: EASE.out });
      const end = () => e.setMoving?.(false);
      if (a) { a.onfinish = end; a.oncancel = end; } else end();
    });
  }

  // mozgó kapunál a csempe állása (kapszula + sáv) 5×/mp a kapumodellből (common/gate.js GateLive) – csak a csempéhez nyúl,
  // nem rajzolja újra a keretet; ha a kapu megáll / végállásba ér, a következő állapotrajz veszi át (az állapotváltás úgyis rajzoltat)
  gateLive(on) { this._gateLive.run(on); }
  _gateNow() {
    const hass = this._host.hass(), el = this._host.frame()?.querySelector(".gate");
    return hass && el && this._host.isConnected() ? { hass, gate: this._host.config().gate, el } : null;
  }

  // a rajz (a mag _renderState-je hívja, a figyelő hass-szal): sorban csengő, chipek (összeállítás, zene, kirajzolás), dokk (kapu, lámpák és bevásárlás jelvénye, redőnyök), oldalcímek
  render() {
    const h = this._host.hass(), fr = this._host.frame();
    if (!h || !fr) return;
    const st = (e) => h.states[e]?.state;
    this._renderBell(h, fr);
    // a kapu állapota unknown / unavailable (pl. HA-indulás): nem nyitott kapu –
    // semleges, szürke „Kapu” chip „nincs jel” felirattal, a dokkban „Nincs jel” felirattal.
    const gs0 = st(this._host.config().gate.state), gna = !gateKnown(h, this._host.config().gate), gs = gna ? undefined : gs0;
    const chips = this._stateChips(h, gs, gna);
    this._renderMusicChip(h, fr, chips);
    this._renderStateChips(fr, chips);
    // dokk: kapu, bevásárlás, redőnyök
    this._renderGateTile(h, fr, gs);
    this._renderDockBadges(h, fr);
    this._renderCoverButtons(h, fr);
    this._renderPageTitles(h);
  }

  // a fejléc csengője: szín (kritikus / figyelmeztetés), ikon, darabszám; értesítés nélkül rejtve
  _renderBell(h, fr) {
    const list = activeNotifications(h), crit = list.some((x) => x.level === "crit"), n = list.length;
    const bell = fr.querySelector(".bell");
    bell.classList.toggle("crit", crit);
    bell.classList.toggle("warn", !crit && n > 0);
    bell.querySelector("ha-icon").setAttribute("icon", crit ? "mdi:bell-alert" : n ? "mdi:bell-badge-outline" : "mdi:bell-outline");
    bell.querySelector(".bd").textContent = n ? String(n) : "";
    // értesítés nélkül a csengő rejtve (mint a régi fejléc
    // feltételes chipje); megjelenéskor felpattan. Rejtve a szél (measureEdge) a személy-körökből mérődik.
    // megjelenéskor a közös pop(), eltűnéskor a közös leave(); a mellette álló
    // személy-jelzők és a zene-chip a csengő helyére / helyéről csúsznak (_flipHeader), nem ugranak 68 px-t
    const quiet = !n, wasQuiet = bell.classList.contains("none") || !!bell._leaving;
    if (wasQuiet !== quiet) {
      if (!quiet) {
        if (bell._leaving) { bell._leaving = false; for (const a of bell.getAnimations()) a.cancel(); } // eltűnés közben újra kell: marad
        if (bell.classList.contains("none")) this._flipHeader(() => bell.classList.remove("none"));
        if (bell._shown) pop(bell);
      } else if (bell._shown) {
        bell._leaving = true;
        leave(bell, () => {
          if (!bell._leaving) return;
          bell._leaving = false;
          this._flipHeader(() => bell.classList.add("none"));
          for (const a of bell.getAnimations()) a.cancel(); // a leave „forwards” kitöltése lekerül (rejtve már nem látszik), a következő megjelenés tiszta
          this._host.header().measureEdge();
        });
      } else bell.classList.add("none");
      queueMicrotask(() => this._host.header().measureEdge());
    }
    bell._shown = true;
  }

  // a chipek listája (a mezők: chips.js). A fontosság (tier) dönti el a sorrendet: kritikus, teendő,
  // sürgős, folyamatban, tartós állapot; azonos szinten az itteni sorrend marad. A szint az időtől is függhet (a mosás vége, a közeli emlékeztető).
  // na: nincs hozzá ablak (koppintásra nem nyílik semmi)
  _stateChips(h, gs, gna) {
    const st = (e) => h.states[e]?.state;
    const chips = [];
    if (st("binary_sensor.water_leak") === "on") chips.push({ id: "water", tier: TIER.critical, tone: "crit", icon: "mdi:water-alert", sub: "", val: "Vízszivárgás!", rgb: "239,107,94" });
    if (st(E.hvacCentral) === "SAFETY_DUMP") chips.push({ id: "overheat", tier: TIER.critical, tone: "crit", icon: "mdi:fire-alert", sub: "Kazán", val: "Túlmelegedés", rgb: "239,107,94" });
    if (st(E.heatingFault) === "on") chips.push({ id: "fault", tier: TIER.action, tone: "warn", icon: "mdi:radiator-off", sub: "Fűtés", val: "Hiba", rgb: "232,161,90" });
    // ajtó / ablak nyitva chip nincs (a 3D-s házon látszik, és a huzat is jelzi)
    // rövid felirat
    if (gna) chips.push({ id: "gate", tier: TIER.action, tone: "note", icon: "mdi:gate", sub: "Kapu", val: "nincs jel", rgb: "154,163,173", na: true });
    // megállt kapunál a chipen csak „Megállt” – a „(nyitás közben)” / „(zárás közben)” túl hosszúvá tette
    if (gs && gs !== "Zárva") chips.push({ id: "gate", tier: TIER.action, tone: "warn", icon: "mdi:gate-open", sub: "Kapu", val: gs.startsWith("Megállt") ? "Megállt" : gs, rgb: "240,198,116", na: true });
    // a szemétszállítás chipje kikerült – a 3D-s házon a bejárati lépcső előtt ugráló
    // kuka jelzi, koppintásra nyugtázva (house-view/trash.js); vele a chipek nyugtázó ága (data-ack, _acknowledge) is, mert csak ez használta
    // hosszan nyomva kikapcsol. felül „Vendég mód”, alatta a vendég wifin lévő eszköz neve (több eszköznél
    // vesszővel, ami nem fér ki, fut) – a 10. elem a második sor; vendég wifi-eszköz nélkül (kézi vendég mód) a régi, egysoros chip
    if (st(this._host.config().guest) === "on") {
      const gw = this._host.config().guest_wifi ? h.states[this._host.config().guest_wifi] : null;
      const names = (Array.isArray(gw?.attributes?.clients) ? gw.attributes.clients : []).map((c) => c && c.name).filter(Boolean);
      chips.push({ id: "guest", tier: TIER.mode, tone: "note", icon: "mdi:account-group", sub: "", val: "Vendég mód", rgb: "179,136,255", hold: this._host.config().guest, line2: names.join(", ") });
    }
    // éjszakai mód (templates/futes.yaml 1/b) – amíg él a határ (éjjel és a reggeli felfutás alatt): „Éjszakai mód · 21 °C”; hosszan
    // nyomva ma éjjelre szünetel (input_text.house_text = „mind”, reggel törlődik), a szünetelő chipet hosszan nyomva újra él
    const nl = nightLimit(h);
    if (nl != null) {
      const na = h.states[NIGHT_ENTITY].attributes, paused = (na.kivetelek || []).includes("mind");
      // rövidebb feliratok: „Éjszaka · 21 °C”, „Felfutás · 21 °C”, „Éjszaka · szünetel”
      chips.push({ id: "night", tier: TIER.mode, tone: "note", icon: "mdi:weather-night", sub: paused ? "Éjszaka" : na.fazis === "felfutas" ? "Felfutás" : "Éjszaka",
        val: paused ? "szünetel" : `${nl.toLocaleString("hu-HU")} °C`, rgb: NIGHT_RGB, hold: paused ? "night:on" : "night:off" });
    }
    // az Echo futó időzítője (a gyűrű a lement rész) és a 12 órán belüli legközelebbi emlékeztető
    // (common/domain/reminders.js); koppintásra az Emlékeztetők ablak (actions.reminders)
    // telefonon az emlékeztető csak a csengő és az idő: a felirattal nem férne ki, és órákig futna a szövege
    const remAct = this._host.config().actions?.reminders ? "reminders" : null, narrow = !!this._host.frame()?.classList.contains("narrow");
    // a futó időzítő sürgős; az emlékeztető az utolsó fél órában az (előtte csak folyamatban)
    for (const c of this._host.reminders().chips()) {
      const timer = c.kind === "timer", tier = timer || (c.at != null && c.at - Date.now() <= SOON_MS) ? TIER.soon : TIER.active;
      chips.push({ id: c.kind, tier, tone: "note", icon: timer ? "mdi:timer-outline" : "mdi:bell-ring-outline", sub: timer || !narrow ? c.sub : "", val: c.val,
        rgb: timer ? "111,168,220" : "230,194,122", na: !remAct, act: remAct, progress: c.progress });
    }
    // mosás / szárítás, amíg megy (common/domain/laundry.js: a hátralévő idő, az ikon körüli gyűrű a ciklusból lement rész). Amíg a földszint nagyban
    // látszik, a Mosókonyha jelölője mutatja (house-view), a fejlécben nincs; a többi nézetben itt.
    // Az utolsó 5 percben (és a „mindjárt”-nál) sürgős.
    if (!this._host.laundryOnHouse()) {
      for (const w of laundryRows(h.states)) chips.push(w.estimate
        ? { id: w.id, tier: /** @type {number} */ (w.left) <= 5 ? TIER.soon : TIER.active, tone: "note", icon: w.icon, sub: w.name, val: w.time, rgb: w.rgb, na: true, progress: w.progress }
        : { id: w.id, tier: TIER.active, tone: "note", icon: w.icon, sub: "", val: w.time ? `${w.name} · ${w.time}` : w.name, rgb: w.rgb, na: true });
    }
    // befizetendő számla (Rezsikövető) – halk chip a határidővel, 3 napon belül figyelmeztet, lejártnál erősebb
    // színnel (a dizájn ok / figyelmeztetés / hiba színe; a kritikus, hullámzó jelzés a vízszivárgásé és a kazáné marad); koppintásra a Számlák
    // ablak (actions.bills), ott „Befizettem”. A lejárt teendő, a 3 napon belüli sürgős.
    const bill = dueSummary(h.states[E.billsDue]);
    if (bill) {
      const [sub, val] = chipText(bill), hasAct = !!this._host.config().actions?.bills;
      chips.push({ id: "bill", tier: bill.level === "overdue" ? TIER.action : bill.level === "soon" ? TIER.soon : TIER.active, tone: bill.level === "due" ? "note" : "warn",
        icon: "mdi:receipt-text-outline", sub, val, rgb: bill.level === "overdue" ? "239,107,94" : bill.level === "soon" ? "242,184,75" : "140,197,154", na: !hasAct, act: hasAct ? "bills" : null });
    }
    const low = parseInt(st("sensor.low_batteries")) || 0;
    // rövid felirat
    if (low) chips.push({ id: "battery", tier: TIER.mode, tone: "warn", icon: "mdi:battery-alert", sub: "Akku", val: `${low} merülő`, rgb: "126,196,230" });
    return chips;
  }

  // a zene-chip: a fejlécben külön elem (.chip.np); telefonon a chipek közé is bekerül
  _renderMusicChip(h, fr, chips) {
    // zene (Music Assistant) – a fejlécben a person-chipek előtt; telefonon itt, a chipek között
    const player = this._host.config().music && h.states[this._host.config().music], ms = player?.state;
    const np = fr.querySelector(".chip.np");
    if (player && ["playing", "paused", "buffering"].includes(ms)) {
      const a = player.attributes, play = ms !== "paused", pic = a.entity_picture_local || a.entity_picture;
      // telefonon a chipek között: a „folyamatban” szint elején (a fontosabbak előtte)
      const m = { id: "music", tier: TIER.active, tone: play ? "play" : "note", icon: pic ? `img:${pic}` : play ? "mdi:music" : "mdi:pause", sub: a.media_artist || "",
        val: a.media_title || a.friendly_name || "Zene", rgb: play ? "140,197,154" : "154,163,173", act: "music" };
      if (fr.classList.contains("narrow")) chips.unshift(m);
      const nk = JSON.stringify(m);
      if (np._renderKey !== nk) {
        const first = np.hidden;
        np._renderKey = nk; np.hidden = false; np.style.setProperty("--cc", m.rgb); np.title = "Zene – koppintásra a lejátszó";
        np.classList.toggle("play", play); np.classList.toggle("new", first);
        np.innerHTML = `<span class="ic">${pic ? `<img src="${escapeHtml(pic)}" alt="">` : this._host.icon(m.icon)}</span>` +
          `<span class="tx"><b>${escapeHtml(m.val)}</b>${m.sub ? `<span class="sub"> · ${escapeHtml(m.sub)}</span>` : ""}</span>${play ? EQUALIZER_HTML : ""}`; // a cím elöl áll: szűk helyen az előadó vágódik le
        // új sor → újra-elrendezés
        requestAnimationFrame(() => {
          this._host.header().fitMusicChip();
          if (first && this._host.frame()?.classList.contains("side-hdr")) this._host.layout(); });
      }
    } else if (!np.hidden) { np.hidden = true; np._renderKey = null; if (this._host.frame()?.classList.contains("side-hdr")) requestAnimationFrame(() => this._host.layout()); }
  }

  // a chipek kirajzolása fontossági sorrendben (legfeljebb 5, több esetén 4 + „még N”, a többi a „még N” ablakában); csak ha a lista vagy a
  // férőhely változott (a férőhely a kulcsban: telefon forgatásakor más), és csak a változott chip eleme cserélődik (chips.js syncChips)
  _renderStateChips(fr, chips) {
    // álló telefonon eggyel kevesebb: a személyek sora is a bal oszlopban van, az ötödik a ház jelölőit takarná
    const MAXC = this._host.frame()?.matches(".narrow:not(.land)") ? 4 : 5;
    const list = orderChips(chips), ck = JSON.stringify([MAXC, list]);
    if (this._chipsKey === ck) return;
    this._chipsKey = ck;
    const { shown, hidden } = splitChips(list, MAXC);
    this._hidden = hidden;
    const row = hidden.length ? [...shown, moreChip(hidden.length)] : shown;
    // új chip (az előző rajzban nem látszott): egyszer beúszik; a már látszók nem mozdulnak újra
    const was = this._seenChips || new Set();
    this._seenChips = new Set(row.map((c) => c.id));
    const changed = syncChips(fr.querySelector(".chips"), row, this._host.icon, (id) => !was.has(id));
    this._host.chipSheet().update(hidden);
    if (!changed.length) return;
    this._host.infoFitSoon(); // telefonon a sáv a chipek alatt van
    requestAnimationFrame(() => this._host.header().marqueeChips(changed));
  }

  // a dokk kapucsempéje: felirat, állás-kapszula, ikon (nyitáskor „kitárul”), mozgás / megállás jelzése
  _renderGateTile(h, fr, gs) {
    const g = fr.querySelector(".gate");
    let gt = !gs ? "Nincs jel" : gs !== "Zárva" ? gs : "Kapu", gpc = "";
    // mozgás és megállás közben is a kapu állása. a „Záródik – 45%” nem fért ki a csempén (…-tal levágva) – a felirat
    // csak a szó, a százalék az ikon jobb felső sarkában kapszulában (mint a Riasztó mód-címkéje); állás nélkül nincs kapszula.
    // az állás a kapumodellből élőben (common/gate.js, sensor.gate_position) (a kamera-osztályozó mozgás
    // közben 3–7 mp-et késne és 10%-os lépésekben ugrálna); mozgás közben a GateLive frissíti 5×/mp
    const gpo = gatePos(h, this._host.config().gate);
    if (gs === "Nyílik" || gs === "Záródik" || gs?.startsWith("Megállt")) {
      gt = gs.startsWith("Megállt") ? "Megállt" : gs;
      if (isFinite(gpo.pos)) gpc = `${Math.round(gpo.pos)}%`;
    }
    else if (gs === "Nyitva") {
      const m = Math.floor((Date.now() - new Date(h.states[this._host.config().gate.state].last_changed)) / 60000);
      gt = m < 1 ? "Nyitva" : m < 60 ? `Nyitva · ${m} p` : `Nyitva · ${Math.floor(m / 60)} ó`;
    }
    g.querySelector(".lb").textContent = gt;
    const gpe = g.querySelector(".pc");
    if (gpe && gpe.textContent !== gpc) gpe.textContent = gpc;
    // nyitáskor / zárásnál az ikon „kitárul” / „becsukódik” (összehúzódik, ikoncsere, rugózva szétnyílik)
    const gi = g.querySelector("ha-icon"), gn = gs && gs !== "Zárva" ? "mdi:gate-open" : "mdi:gate", gold = gi._iconNext || gi.getAttribute("icon");
    if (gold !== gn) {
      if (gold && gi.animate && !calm()) {
        animate(gi, [{ transform: "none" }, { transform: "scaleX(.15)", opacity: .5, offset: .35 }, { transform: "scaleX(1.22)", opacity: 1, offset: .7 }, { transform: "none" }],
          { duration: 700, easing: "cubic-bezier(.3,.7,.3,1)" });
        // a csere a mozgás közepén történik: addig a célt jegyezzük, hogy egy közbeeső rajzolás ne indítsa újra
        gi._iconNext = gn;
        setTimeout(() => { if (gi._iconNext !== gn) return; gi.setAttribute("icon", gn); gi._iconNext = null; }, 245);
      } else { gi._iconNext = null; gi.setAttribute("icon", gn); }
    }
    g.classList.toggle("open", !!gs && gs !== "Zárva");
    const mv = gs === "Nyílik" || gs === "Záródik";
    const stp = !!gs?.startsWith("Megállt");
    g.classList.toggle("moving", mv);
    g.classList.toggle("stopped", stp);
    g.classList.toggle("live", !!gpo.live);
    // élő modellnél rövid sáv-átmenet (5×/mp frissül), tartalék (kamera) módban a régi 1,2 mp
    g.title = mv ? "Koppints a megállításhoz" : "Tartsd nyomva 1 mp-ig a nyitáshoz"; // mozgás közben koppintásra megáll (interaction.js)
    if (mv || stp) g.style.setProperty("--gp", isFinite(gpo.pos) ? `${gpo.pos.toFixed(1)}%` : "100%");
    this.gateLive(!!gs && (gpo.moving || !!gpo.settle));
  }

  // a dokk jelvényei: égő lámpák száma, bevásárlólista tételszáma (növekedéskor felpörög)
  _renderDockBadges(h, fr) {
    const st = (e) => h.states[e]?.state;
    const lo = this._host.dock().countLightsOn(), lb = fr.querySelector("[data-off]");
    if (lb) {
      const b = lb.querySelector(".bd, .ct");
      if (b) b.textContent = lo ? String(lo) : "";
      lb.classList.toggle("idle", !lo);
    }
    // a bevásárlólista jelvénye, mint a többi: az új szám azonnal (az adat nem pörög fel)
    const sh = parseInt(st(this._host.config().shopping)) || 0, sbd = fr.querySelector('[data-act="shopping"] .bd'), stxt = sh ? String(sh) : "";
    if (sbd && sbd.textContent !== stxt) sbd.textContent = stxt;
  }

  // a dokk redőnygombjai: menetirány / stop, és csak az az irány aktív, amerre még tud menni redőny
  _renderCoverButtons(h, fr) {
    const st = (e) => h.states[e]?.state;
    const cs = st(this._host.config().covers);
    // a stop a menetiránnyal ellentétes gombon (felfelé menet a „le” gomb), a menetirány gombja úszó nyíl
    const cvo = fr.querySelector('[data-cv="open"]'), cvc = fr.querySelector('[data-cv="close"]');
    cvo.querySelector("ha-icon").setAttribute("icon", cs === "closing" ? "mdi:stop" : "mdi:arrow-up");
    cvc.querySelector("ha-icon").setAttribute("icon", cs === "opening" ? "mdi:stop" : "mdi:arrow-down");
    cvo.title = cs === "closing" ? "Megállítás" : cs === "opening" ? "Redőnyök mennek fel" : "Összes redőny fel";
    cvc.title = cs === "opening" ? "Megállítás" : cs === "closing" ? "Redőnyök mennek le" : "Összes redőny le";
    cvo.classList.toggle("mv", cs === "closing");
    cvc.classList.toggle("mv", cs === "opening");
    cvo.classList.toggle("go", cs === "opening");
    cvc.classList.toggle("go", cs === "closing");
    // csak az az irány aktív, amerre legalább egy redőny még tud menni (mozgás közben mindkét gomb aktív: stop + menetirány)
    const cst = h.states[this._host.config().covers], pos = (x) => {
      const p = x?.attributes.current_position;
      return typeof p === "number" ? p : x?.state === "closed" ? 0 : x?.state === "open" ? 100 : null;
    };
    const ps = (cst?.attributes.entity_id || []).map((m) => pos(h.states[m])).filter((p) => p != null);
    if (!ps.length && pos(cst) != null) ps.push(pos(cst));
    const mov = cs === "opening" || cs === "closing";
    cvo.disabled = !mov && ps.length > 0 && ps.every((p) => p >= 100);
    cvc.disabled = !mov && ps.length > 0 && ps.every((p) => p <= 0);
  }

  // az oldalcímek, amelyek állapottól függnek (vendég mód, state_title)
  _renderPageTitles(h) {
    const st = (e) => h.states[e]?.state;
    const tk = [st(this._host.config().guest), ...(this._host.config().pages || []).map((x) => x.state_title && st(x.state_title.entity))].join("|");
    if (this._titleStateKey !== tk) {
      this._titleStateKey = tk;
      if (this._host.frame().querySelector(".more.on")) this._host.pages().toggleMore(true);
      const p = this._host.pages().current() && (this._host.config().pages || []).find((x) => x.id === this._host.pages().current());
      if (p) this._host.frame().querySelector(".page h1").textContent = this._host.pages().title(p)[0];
    }
  }
}
