// Az állapotrajz: a fejléc csengője, a chipek (értesítések, zene), a dokk (kapu, jelvények, redőnygombok) és az oldalcímek a hass szerint; a mozgó
// kapu élő állása; a fejléc csúsztatása a csengő megjelenésekor. Önálló rész: a saját állapota a chipek / oldalcímek utolsó kulcsa, a már látott
// chipek és a kapu élő állásának időzítője; a kerettel a host felületen át beszél (house-dashboard.js _stateRender). A frissítés irányítása (mikor
// kell rajzolni, a figyelő hass, a riasztó gombja) a keret _renderState-jében van. Nyilvános: render, gateLive, invalidate, invalidateChips,
// dispose.
import { calm, animate, play, pop, leave, EASE } from "../common/animations.js";
import { escapeHtml } from "../common/data.js";
import { NIGHT_ENTITY, NIGHT_RGB, nightLimit } from "../common/helpers.js";
import { gatePos, GateLive } from "../common/gate.js";
import { E } from "../common/model/entities.js";
import { dueSummary, chipText } from "../common/domain/bills.js";
import { activeNotifications } from "../common/domain/notifications.js";

// a zene-chip „szól” jele
export const EQUALIZER_HTML = `<span class="eq"><i></i><i></i><i></i></span>`;

/**
 * @typedef {object} StateRenderHost
 * @property {() => any} config
 * @property {() => any} frame  a keret gyökéreleme
 * @property {() => any} hass  a rajz alatt a figyelő hass (a mag _renderState-je cseréli)
 * @property {() => any} header  a fejléc (header.js)
 * @property {() => any} pages  a Több panel és az oldalak (pages.js)
 * @property {() => any} dock  a dokk gyorsgombjai (dock-actions.js)
 * @property {() => any} reminders  az emlékeztetők és az időzítők (reminders.js)
 * @property {() => void} layout  újra-elrendezés
 * @property {() => void} infoFitSoon  az infó-sáv igazítása (telefonon a chipek alatt)
 * @property {(name: string) => string} icon
 * @property {() => boolean} isConnected
 */
export class StateRender {
  /** @param {StateRenderHost} host */
  constructor(host) {
    this._host = host; this._chipsKey = null; this._titleStateKey = null; this._seenChips = null;
    this._gateLive = new GateLive(() => this._gateNow(), (el, pos) => { const pe = el.querySelector(".pc"), t = `${Math.round(pos)}%`; if (pe && pe.textContent !== t) pe.textContent = t; });
  }
  // új beállításnál a chipek és az oldalcímek újra kirajzolódnak
  invalidate() { this._chipsKey = this._titleStateKey = this._seenChips = null; }
  // a chipek a következő rajzoláskor újra kirajzolódnak (pl. egy chip kikapcsolása után – interaction.js)
  invalidateChips() { this._chipsKey = null; }
  // a keret leválásakor a kapu élő állása leáll
  dispose() { this.gateLive(false); }

  // a fejléc jobb oldala (személy-jelzők) a csengő megjelenésekor / eltűnésekor a régi helyéről csúszik az újra (FLIP: mérés, változtatás, mérés,
  // transform – mint a személy-kapszula nyílásakor a szomszéd); a mozgás idejére a kapszulák üvege elmosás nélküli (person-card setMoving). A
  // zene-chipet a header.js csúsztatja (markMoved → fitMusicChip2026, a következő measureEdge-nél)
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

  // mozgó kapunál a csempe állása (kapszula + sáv) 5×/mp a kapumodellből (common/gate.js GateLive) – csak a csempéhez nyúl, nem rajzolja újra
  // a keretet; ha a kapu megáll / végállásba ér, a következő állapotrajz veszi át (az állapotváltás úgyis rajzoltat)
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
    // Ha a kapu állapota unknown / unavailable (pl. HA-indulás), nem nyitott kapuról van szó: semleges, szürke „Kapu”
    // chip jelenik meg „nincs jel” felirattal, a dokkban pedig zárt kapu „Kapu” felirattal.
    const gs0 = st(this._host.config().gate.state), gna = gs0 === "unknown" || gs0 === "unavailable", gs = gna ? undefined : gs0;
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
    // Értesítés nélkül a csengő rejtve van; megjelenéskor felpattan. Rejtve a szél (measureEdge) a személy-körökből mérődik.
    // Megjelenéskor a közös pop(), eltűnéskor a közös leave() fut; a mellette álló személy-jelzők és a zene-chip a csengő helyére /
    // helyéről csúsznak (_flipHeader), nem ugranak 68 px-t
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

  // a chipek listája: [szín, ikon, tárgy, lényeg, (nyugtázó), rgb, hosszan nyomva, nincs értesítése, művelet, második sor, haladás (0–100, az ikon körüli gyűrű)]
  _stateChips(h, gs, gna) {
    const st = (e) => h.states[e]?.state;
    // a chip 8. eleme (nb): nincs hozzá értesítés az értesítési központban (ablak, kapu) – koppintásra nem nyitja meg
    const chips = [];
    if (st("binary_sensor.water_leak") === "on") chips.push(["crit", "mdi:water-alert", "", "Vízszivárgás!", null, "239,107,94"]);
    if (st(E.hvacCentral) === "SAFETY_DUMP") chips.push(["crit", "mdi:fire-alert", "Kazán", "Túlmelegedés", null, "239,107,94"]);
    if (st(E.heatingFault) === "on") chips.push(["warn", "mdi:radiator-off", "Fűtés", "Hiba", null, "232,161,90"]);
    // Ajtó / ablak nyitva chip nincs: a 3D-s házon látszik, és a huzat is jelzi.
    if (gna) chips.push(["note", "mdi:gate", "Kapu", "nincs jel", null, "154,163,173", null, true]); // rövid felirat
    // megállt kapunál a chipen csak „Megállt” áll – a „(nyitás közben)” / „(zárás közben)” túl hosszúvá tette
    if (gs && gs !== "Zárva") chips.push(["warn", "mdi:gate-open", "Kapu", gs.startsWith("Megállt") ? "Megállt" : gs, null, "240,198,116", null, true]);
    // A szemétszállítás chipje nincs: a 3D-s házon a bejárati lépcső előtt ugráló kuka jelzi, koppintásra nyugtázva (house-view/trash.js). Ezért a chipek
    // nyugtázó ága (data-ack, _acknowledge) sincs, mert csak ez használta hosszan nyomva kikapcsol. Felül „Vendég mód”, alatta a vendég wifin lévő eszköz
    // neve (több eszköznél vesszővel, ami nem fér ki, fut) – a 10. elem a második sor; vendég wifi-eszköz nélkül (kézi vendég mód) egysoros a chip
    if (st(this._host.config().guest) === "on") {
      const gw = this._host.config().guest_wifi ? h.states[this._host.config().guest_wifi] : null;
      const names = (Array.isArray(gw?.attributes?.clients) ? gw.attributes.clients : []).map((c) => c && c.name).filter(Boolean);
      chips.push(["note", "mdi:account-group", "", "Vendég mód", null, "179,136,255", this._host.config().guest, false, null, names.join(", ")]);
    }
    const sl = this._host.config().sleep; // alatta a Chime néma (a HA alvás-sablonja); az entitás és a név a beállításból jön (a csomag nyilvános)
    if (sl?.entity && st(sl.entity) === "on") chips.push(["note", "mdi:baby-face-outline", sl.name || "", "Alszik", null, "150,170,240", null, true]);
    // éjszakai mód – amíg él a határ (éjjel és a reggeli felfutás alatt): „Éjszakai mód · 21 °C”; hosszan nyomva ma éjjelre szünetel
    // (input_text.house_text = „mind”, reggel törlődik), a szünetelő chipet hosszan nyomva újra él
    const nl = nightLimit(h);
    if (nl != null) {
      const na = h.states[NIGHT_ENTITY].attributes, paused = (na.kivetelek || []).includes("mind");
      // rövid feliratok: „Éjszaka · 21 °C”, „Felfutás · 21 °C”, „Éjszaka · szünetel”
      chips.push(["note", "mdi:weather-night", paused ? "Éjszaka" : na.fazis === "felfutas" ? "Felfutás" : "Éjszaka",
        paused ? "szünetel" : `${nl.toLocaleString("hu-HU")} °C`, null, NIGHT_RGB, paused ? "night:on" : "night:off"]);
    }
    // vegyes kazán, amíg megy a fa-fűtés (elhaló tűznél eltűnik), a kazán hőfokával; érvénytelen szondánál nem ír elavult számot
    if (st(E.heatingMixedActive) === "on") {
      const t = parseFloat(st(E.mixedStoveTemp));
      chips.push(["note", "mdi:pine-tree-fire", "Kazán", // a felirat „Kazán”
        st(E.heatingBoilerProbeValid) === "on" && isFinite(t) ? `${Math.round(t)} °C` : "nincs adat", null, "240,138,93", null, true]);
    }
    // az Echo futó időzítője (a gyűrű a lement rész) és a 12 órán belüli legközelebbi emlékeztető (common/domain/reminders.js);
    // koppintásra az Emlékeztetők ablak (actions.reminders) telefonon az emlékeztető csak a csengő és az idő: a felirattal nem férne
    // ki, és órákig futna a szövege
    const remAct = this._host.config().actions?.reminders ? "reminders" : null, narrow = !!this._host.frame()?.classList.contains("narrow");
    for (const c of this._host.reminders().chips()) {
      const timer = c.kind === "timer";
      chips.push(["note", timer ? "mdi:timer-outline" : "mdi:bell-ring-outline", timer || !narrow ? c.sub : "", c.val, null, timer ? "111,168,220" : "230,194,122", null, !remAct, remAct, null, c.progress]);
    }
    // mosás / szárítás, amíg megy (templates/mosas_szaritas.yaml).: a hátralévő idő, röviden és kiemelve („Mosás · ~34 p”, egy óra fölött „Szárítás · ~1:58 p”; a ~ jelzi,
    // hogy becslés), az ikon körüli gyűrű a ciklusból lement rész. A gép nem mondja meg a programot, ezért a várható hossz becslés: az utolsó 5 ciklus átlaga
    // (sensor.*_varhato_idotartam), amíg az nincs, az utolsó ciklus hossza; ha a becslés letelt, de a gép még megy: „mindjárt”, teli gyűrűvel. Becslés nélkül az indulás óta
    // eltelt idő: „Mosás · 47 p”.
    for (const [machine, ico, nm, rgb] of [["mosogep", "mdi:washing-machine", "Mosás", "111,168,220"], ["szaritogep", "mdi:tumble-dryer", "Szárítás", "232,161,90"]]) {
      if (st(`binary_sensor.${machine}_running`) !== "on") continue;
      const t = h.states[`input_datetime.${machine}_started`]?.attributes?.timestamp;
      const el = t ? Math.max(0, Date.now() / 60000 - t / 60) : null; // eltelt percek
      const exp = [`sensor.${machine}_expected_duration`, `input_number.${machine}_last_duration`].map((e) => parseFloat(st(e))).find((v) => v >= 10);
      if (el !== null && exp) {
        const left = Math.ceil(exp - el);
        chips.push(["note", ico, nm, left < 1 ? "mindjárt" : left < 60 ? `~${left} p` : `~${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} p`,
          null, rgb, null, true, null, null, Math.round(Math.min(1, el / exp) * 100)]);
      } else {
        const m = el === null ? null : Math.floor(el);
        chips.push(["note", ico, "", m === null ? nm : `${nm} · ${m < 60 ? `${m} p` : `${Math.floor(m / 60)} ó ${m % 60} p`}`, null, rgb, null, true]);
      }
    }
    // befizetendő számla (Rezsikövető) – halk chip a határidővel, 3 napon belül figyelmeztet, lejártnál erősebb színnel (a dizájn ok /
    // figyelmeztetés / hiba színe; a kritikus, hullámzó jelzés a vízszivárgásé és a kazáné marad); koppintásra a Számlák ablak (actions.bills),
    // ott „Befizettem”
    const bill = dueSummary(h.states[E.billsDue]);
    if (bill) {
      const [sub, val] = chipText(bill), hasAct = !!this._host.config().actions?.bills;
      chips.push([bill.level === "due" ? "note" : "warn", "mdi:receipt-text-outline", sub, val, null,
        bill.level === "overdue" ? "239,107,94" : bill.level === "soon" ? "242,184,75" : "140,197,154", null, !hasAct, hasAct ? "bills" : null]);
    }
    const low = parseInt(st("sensor.low_batteries")) || 0;
    if (low) chips.push(["warn", "mdi:battery-alert", "Akku", `${low} merülő`, null, "126,196,230"]); // rövid felirat
    return chips;
  }

  // a zene-chip: a fejlécben külön elem (.chip.np); telefonon a chipek közé is bekerül, az első helyre
  _renderMusicChip(h, fr, chips) {
    // zene (Music Assistant) – a fejlécben a person-chipek előtt; telefonon itt, a chipek között (az első helyen)
    const player = this._host.config().music && h.states[this._host.config().music], ms = player?.state;
    const np = fr.querySelector(".chip.np");
    if (player && ["playing", "paused", "buffering"].includes(ms)) {
      const a = player.attributes, play = ms !== "paused", pic = a.entity_picture_local || a.entity_picture;
      const m = [play ? "play" : "note", pic ? `img:${pic}` : play ? "mdi:music" : "mdi:pause", a.media_artist || "", a.media_title || a.friendly_name || "Zene", null, play ? "140,197,154" : "154,163,173", null, false, "music"];
      if (fr.classList.contains("narrow")) chips.unshift(m);
      const nk = JSON.stringify(m);
      if (np._renderKey !== nk) {
        const first = np.hidden;
        np._renderKey = nk; np.hidden = false; np.style.setProperty("--cc", m[5]); np.title = "Zene – koppintásra a lejátszó";
        np.classList.toggle("play", play); np.classList.toggle("new", first);
        np.innerHTML = `<span class="ic">${pic ? `<img src="${escapeHtml(pic)}" alt="">` : this._host.icon(m[1])}</span>` +
          `<span class="tx"><b>${escapeHtml(m[3])}</b>${m[2] ? `<span class="sub"> · ${escapeHtml(m[2])}</span>` : ""}</span>${play ? EQUALIZER_HTML : ""}`; // a cím elöl áll: szűk helyen az előadó vágódik le
        requestAnimationFrame(() => { this._host.header().fitMusicChip(); if (first && this._host.frame()?.classList.contains("side-hdr")) this._host.layout(); }); // új sor esetén újra-elrendezés
      }
    } else if (!np.hidden) { np.hidden = true; np._renderKey = null; if (this._host.frame()?.classList.contains("side-hdr")) requestAnimationFrame(() => this._host.layout()); }
  }

  // a chipek kirajzolása (legfeljebb 5, több esetén 4 + „még N”); csak ha a lista változott
  _renderStateChips(fr, chips) {
    // legfeljebb 5 chip egymás alatt (több esetén 4 + „még N”); álló telefonon eggyel kevesebb: a személyek sora is a bal oszlopban van, az ötödik a ház jelölőit takarná
    const MAXC = this._host.frame()?.matches(".narrow:not(.land)") ? 4 : 5;
    const shown = chips.slice(0, chips.length > MAXC ? MAXC - 1 : MAXC);
    const bellMore = chips.slice(shown.length).some((x) => !x[6] && !x[7] && !x[8]); // a „még N” csak akkor nyit, ha a rejtettek közt van értesítéses
    const ck = JSON.stringify(chips);
    if (this._chipsKey !== ck) {
      this._chipsKey = ck;
      // színes ikonkorong (kategória) + „tárgy · lényeg”, a lényeg kiemelve
      // új chip (az előző rajzban nem látszott): egyszer beúszik; a már látszók nem mozdulnak újra
      // haladás (pr, 0–100): álló gyűrű az ikonkorong körül (mosás / szárítás) – nem animál, a rajzolással lép
      const ring = (pr) => pr == null ? "" : `<svg class="pr" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="17.5" pathLength="100"></circle>` +
        `<circle class="v" cx="19" cy="19" r="17.5" pathLength="100" stroke-dasharray="${pr} 100"></circle></svg>`;
      const ic = (i, pr) => `<span class="ic">${ring(pr)}${i.startsWith("img:") ? `<img src="${escapeHtml(i.slice(4))}" alt="">` : this._host.icon(i)}</span>`, key = (x) => `${x[1]}|${x[2]}`;
      const was = this._seenChips || new Set();
      this._seenChips = new Set(shown.map(key));
      fr.querySelector(".chips").innerHTML = shown.map(([c, i, sub, val, , rgb, hold, nb, act, l2, pr], k) => // (az 5. elem – a nyugtázó – nincs használatban)
        `<button class="chip ${c}${was.has(key(shown[k])) ? "" : " new"}${nb ? " na" : ""}" style="--cc:${rgb}" ${hold ? `data-hold="${hold}" data-name="${escapeHtml(val)}" title="${hold === "night:off" ? "Tartsd nyomva: ma éjjel szünetel" : hold === "night:on" ? "Tartsd nyomva: újra él" : "Tartsd nyomva a kikapcsoláshoz"}"` : nb ? "" : `data-act="${act || "bell"}"`}>${hold ? `<span class="rg"></span>` : ""}${ic(i, pr)}` +
        (l2 ? `<span class="tx two"><b>${escapeHtml(val)}</b><span class="l2">${escapeHtml(l2)}</span></span>` : // kétsoros (Vendég mód + eszköz)
        `<span class="tx">${act === "music" ? `<b>${escapeHtml(val)}</b>${sub ? `<span class="sub"> · ${escapeHtml(sub)}</span>` : ""}` : `${sub ? `<span class="sub">${escapeHtml(sub)} · </span>` : ""}<b>${escapeHtml(val)}</b>`}</span>`) + `${act === "music" && c === "play" ? EQUALIZER_HTML : ""}</button>`).join("") +
        (chips.length > MAXC ? `<button class="chip note${bellMore ? "" : " na"}" style="--cc:159,176,195"${bellMore ? ' data-act="bell"' : ""}>${ic("mdi:dots-horizontal")}<span class="tx"><b>még ${chips.length - shown.length}</b></span></button>` : "");
      this._host.infoFitSoon(); // telefonon a sáv a chipek alatt van
      requestAnimationFrame(() => this._host.header().marqueeChips());
    }
  }

  // a dokk kapucsempéje: felirat, állás-kapszula, ikon (nyitáskor „kitárul”), mozgás / megállás jelzése
  _renderGateTile(h, fr, gs) {
    const g = fr.querySelector(".gate");
    let gt = gs && gs !== "Zárva" ? gs : "Kapu", gpc = "";
    // mozgás és megállás közben is a kapu állása.: a „Záródik – 45%” nem fért ki a csempén (…-tal levágva) – a felirat csak a szó, a százalék
    // az ikon jobb felső sarkában kapszulában (mint a Riasztó mód-címkéje); állás nélkül nincs kapszula.: az állás a kapumodellből élőben
    // (common/gate.js, sensor.gate_position) (a kamera-osztályozó mozgás közben 3–7 mp-et késne és 10%-os lépésekben ugrálna); mozgás közben a
    // GateLive frissíti 5×/mp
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
    g.title = mv ? "Koppints a megállításhoz" : "Tartsd nyomva 1 mp-ig a nyitáshoz"; // mozgás közben koppintásra megáll (interaction.js); élő modellnél rövid sáv-átmenet (5×/mp frissül), tartalék (kamera) módban 1,2 mp
    if (mv || stp) g.style.setProperty("--gp", isFinite(gpo.pos) ? `${gpo.pos.toFixed(1)}%` : "100%");
    this.gateLive(gpo.moving || !!gpo.settle);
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
    // a bevásárlólista jelvénye, mint a többi: az új szám azonnal látszik (az adat nem pörög fel)
    const sh = parseInt(st(this._host.config().shopping)) || 0, sbd = fr.querySelector('[data-act="shopping"] .bd'), stxt = sh ? String(sh) : "";
    if (sbd && sbd.textContent !== stxt) sbd.textContent = stxt;
  }

  // a dokk redőnygombjai: menetirány / stop, és csak az az irány aktív, amerre még tud menni redőny
  _renderCoverButtons(h, fr) {
    const st = (e) => h.states[e]?.state;
    const cs = st(this._host.config().covers);
    // a stop a menetiránnyal ellentétes gombon van (felfelé menet a „le” gomb), a menetirány gombja úszó nyíl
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
