// Szobapanel – ébredés, láthatóság, REST-frissítés, kapcsolatfigyelés, toast és nyomkövetés. A HouseRoomPanelView metódusai szó szerint
// ide kerültek; a room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import * as fx from "../../common/animations.js";
import { keepReconnectingWhenHidden, muteConnectionToast, callApi, hasRestApi } from "../../common/ha-compat.js";
import { trace, tracing, deepTrace, traceFlush } from "../trace.js";

export class RoomPanelConnectionMixin {
  // ---- Ébredés azonnal friss adattal ----
  // A panel (NSPanel Pro + HA Companion app) kijelzője 30 mp után elalszik, a lap rejtett lesz (vagy befagy). A HA felülete ilyenkor nem
  // kapcsolódik újra, ébredéskor pedig lassan (0,5–2 mp: hitelesítés, teljes állapot, beállítások, a kártya újraépítése) – addig a régi adat
  // látszana, aztán minden ugrana. A megoldás:
  // 1. alvás közben a kapcsolat megmarad, és ha megszakad, rejtve is azonnal újrakapcsolódik (ha-compat: keepReconnectingWhenHidden,
  //     blockFreezeSuspend) – amíg a lap fut, a felület alvás közben is friss;
  // 2. ébredéskor (láthatóság, resume, kihagyott óraütem) a panel a saját entitásait azonnal lekéri REST-en (a websockettől függetlenül, ~0,1–0,3
  //     mp), és animáció nélkül beírja (.snap) – a HA lassú újrakapcsolódását nem várja meg; az óra azonnal a mostani időt mutatja;
  // 3. a HA újraépítheti a kártyát: a nézet megmarad (lásd HouseRoomPanel), ebből semmi nem látszik;
  // 4. a websocketet ping ellenőrzi (3,5 mp alatt néma → kényszerített újrakapcsolás); amíg nem igazolt, a parancsok REST-en mennek (_call);
  // 5. a HA „Megszakadt a kapcsolat” üzenete ébredés után 6 mp-ig nem jelenik meg.
  _onTick() {
    const now = Date.now(), gap = now - (this._tickAt || now);
    this._tickAt = now;
    if (document.hidden) this._hiddenTicks = (this._hiddenTicks || 0) + 1;
    else if (gap > 2500) this._wake("kihagyott ütem"); // a lap állt (befagyott): most ébredt
    this._clock();
  }
  _onHidden() {
    this._hiddenAt = Date.now(); this._hiddenTicks = 0; this._hiddenHass = 0; this._drops = 0;
    this._hidPerf = performance.now(); this._hm = 0; this._hmFirst = this._hmLast = null; this._watchUntil = 0;
    trace("rejtve", `ws ${this._raw?.connection?.connected ? "él" : "nem él"}${window.__houseAudio ? ` | hang ${window.__houseAudio.state}` : ""}${deepTrace() ? ` | ${this._age()} | kép: ${this._fp()}` : ""}`);
    muteConnectionToast(24 * 3600000, () => this._raw);
    this._wokeAt = 0; // a következő ébredés biztosan lefusson (és oldja a némítást) – különben az 1,5 mp-es kihagyás miatt egy gyors
    // Elrejtés–megjelenés után a „Megszakadt a kapcsolat” 24 órára néma maradna, miközben a panel látszik. A HA saját kezelője (előbb
    // fut) most függesztette fel az újrakapcsolódást a következő láthatóságig – feloldjuk (azonnal, és egy ütemmel később is – a valódi
    // panelen a lap a rejtés után rögtön befagy, az időzítő már csak ébredéskor futna le).
    if (keepReconnectingWhenHidden(this._raw)) trace("rejtve is újrakapcsolódhat");
    else setTimeout(() => { if (keepReconnectingWhenHidden(this._raw)) trace("rejtve is újrakapcsolódhat (késve)"); }, 0);
    traceFlush(0); // a rejtés pillanatában: az addig összegyűlt nyomok (az előző ébredésé)
  }
  _wake(why, ev) {
    const now = Date.now();
    if (document.hidden || now - (this._wokeAt || 0) < 1500) return;
    this._wokeAt = this._tickAt = now;
    const hid = this._hiddenAt ? Math.round((now - this._hiddenAt) / 1000) : "?";
    // Nyomkövetés: esemény→kezelő késés (a lap „kiolvadása”), monoton idő (ha jóval kevesebb a falinál: a készülék aludt), rejtve feldolgozott
    // ws-üzenetek, a felület adatainak kora és amit most mutat.
    const pnow = performance.now(), lag = ev && ev.timeStamp != null ? Math.round(pnow - ev.timeStamp) : "?";
    const mono = this._hidPerf != null ? Math.round((pnow - this._hidPerf) / 1000) : "?";
    const hm = this._hm ? ` (első +${Math.round((this._hmFirst - this._hidPerf) / 1000)} mp a rejtés után, utolsó ${Math.round(pnow - this._hmLast)} ms-mal ébredés előtt)` : "";
    trace("ébredés", `${why}; rejtve ${hid} mp, közben ${this._hiddenTicks || 0} ütem, ${this._hiddenHass || 0} hass, ${this._drops || 0} bontás; ws ${this._raw?.connection?.connected ? "él" : "nem él"} | ${new Date(now).toISOString().slice(11, 23)}Z | esemény→kezelő ${lag} ms | monoton ${mono} mp | rejtve feldolgozott ws-üzenet ${this._hm || 0}${hm} | ${window.__houseAudio ? `hang ${window.__houseAudio.state} | ` : ""}${deepTrace() ? `${this._age()} | kép: ${this._fp()}` : "–"}`);
    this._watchT0 = pnow; this._watchUntil = now + 7000; this._wm = 0; this._wmB = 0; this._wmFirst = this._wmLast = null; this._whass = 0; this._fpLast = deepTrace() ? this._fp() : null; this._hidPerf = null;
    clearTimeout(this._winTimer);
    this._winTimer = setTimeout(() => { trace("ablak vége", `ébredés után ws-üzenet ${this._wm} db, ${this._wmB} B, első +${this._wmFirst ?? "–"} ms, utolsó +${this._wmLast ?? "–"} ms; hass ${this._whass}${deepTrace() ? ` | ${this._age()} | kép: ${this._fp()}` : ""}`); traceFlush(300); }, 7000);
    this._hiddenAt = 0;
    this._snapOn();
    this._clock();
    if (this._c.sky_local) { this._sky(); this._weather(); setTimeout(() => this._skyPreload(), 3000); } // még az első képkocka előtt
    muteConnectionToast(6000, () => this._raw);
    this._checkSocket(); // él a websocket → a felület már friss (az alvás alatt érkezett változások ébredéskor azonnal feldolgozódtak); ha nem → REST
    if (tracing()) {
      const t0 = performance.now();
      requestAnimationFrame(() => { trace("1. képkocka", `${Math.round(performance.now() - t0)} ms | ${this._fp()}`); requestAnimationFrame(() => trace("2. képkocka", `${Math.round(performance.now() - t0)} ms | ${this._fp()}`)); });
      traceFlush(4000);
    }
  }
  // Animáció nélküli beállás: amíg tart, a CSS-átmenetek és a közös animációk kikapcsolva (az ébredés utáni első, friss rajzhoz).
  _snapOn(ms = 1500) {
    const root = this.shadowRoot?.querySelector(".root");
    if (!root) return;
    if (!this._snapping) { this._snapping = true; this._animOff = fx.ANIMATION_SETTINGS.off; fx.ANIMATION_SETTINGS.off = true; root.classList.add("snap"); }
    clearTimeout(this._snapTimer); this._snapTimer = setTimeout(() => this._snapOff(), ms);
  }
  _snapOff() {
    clearTimeout(this._snapTimer);
    if (!this._snapping) return;
    const end = () => { if (!this._snapping) return; this._snapping = false; fx.ANIMATION_SETTINGS.off = this._animOff; this.shadowRoot?.querySelector(".root")?.classList.remove("snap"); };
    requestAnimationFrame(() => requestAnimationFrame(end)); // két képkocka: a friss állapot animáció nélkül kirajzolódott
    setTimeout(end, 400); // rejtett lapon nincs képkocka
  }
  // A HA hass-a + a REST-en lekért, annál frissebb állapotok (entitásonként a későbbi last_updated nyer); ha a HA utolérte, a REST-adat eldobható.
  _merge(h) {
    const f = this._fresh;
    if (!f || !h?.states) return h;
    let over = null;
    for (const id in f) { const a = f[id], b = h.states[id]; if (!b || Date.parse(a.last_updated) - Date.parse(b.last_updated) > 5) (over ||= {})[id] = a; }
    if (!over) { this._fresh = null; return h; }
    return { ...h, states: { ...h.states, ...over } };
  }
  // A panel által olvasott entitások friss állapota REST-en (a HA hitelesítésével; a websocket állapotától független).
  _refresh(why) {
    const h = this._raw;
    if (!hasRestApi(h) || this._refreshing) return;
    const ids = [...(this._deps || [])].filter((id) => /^[a-z0-9_]+\.[a-z0-9_]+$/.test(id) && h.states[id]);
    if (!ids.length) return;
    const t0 = Date.now();
    this._refreshing = true;
    // Legfeljebb 4 mp-et vár (egy beragadt kérés ne blokkolja a későbbi frissítéseket); ami addig megjött, az számít.
    const list = ids.map(() => null);
    Promise.race([Promise.all(ids.map((id, i) => callApi(h, "GET", `states/${id}`).then((x) => { list[i] = x; }, () => {}))), new Promise((r) => setTimeout(r, 4000))]).then(() => {
      this._refreshing = false;
      const fresh = {}; let n = 0;
      for (const s of list) if (s?.entity_id && s.last_updated) { fresh[s.entity_id] = s; n++; }
      if (!n) { trace("REST", `${why}: sikertelen, ${Date.now() - t0} ms`); this._snapOff(); return; }
      this._fresh = fresh;
      const before = this._hass;
      this._hass = this._merge(this._raw);
      const changed = !deepTrace() ? [] : ids.filter((id) => before?.states[id] !== this._hass.states[id] && (before?.states[id]?.state !== this._hass.states[id]?.state || JSON.stringify(before?.states[id]?.attributes) !== JSON.stringify(this._hass.states[id]?.attributes)));
      trace("REST", `${why}: ${Date.now() - t0} ms, ${n}/${ids.length}${deepTrace() ? `, változott: ${changed.join(", ") || "semmi"}` : ""}`);
      if (this._hass !== before) this._render(); // ha még tart a beállás (.snap), animáció nélkül
      this._snapOff();
    });
  }
  // A HA-kapcsolat eseményei: amíg nincs kész, a parancsok REST-en mennek.
  _watchConnection(h) {
    const c = h?.connection;
    if (!c || c === this._conn || !c.addEventListener) return;
    this._unwatchConnection();
    const ready = () => { this._wsOk = true; trace("ws kész"); if (!document.hidden) traceFlush(3000); };
    const down = () => {
      this._wsOk = false; this._drops = (this._drops || 0) + 1; trace("ws bontva", document.hidden ? "rejtve" : "láthatóan");
      if (!document.hidden && Date.now() - (this._wokeAt || 0) < 6000) { clearTimeout(this._restTimer); this._refresh("a ws ébredés után szakadt meg"); } // az ébredéskor derült ki, hogy nem él
    };
    c.addEventListener("ready", ready); c.addEventListener("disconnected", down);
    this._conn = c;
    this._connOff = () => { c.removeEventListener?.("ready", ready); c.removeEventListener?.("disconnected", down); };
  }
  // a kapcsolat túléli a panelt: a végleg levett nézet figyelői különben a memóriában tartanák, és a háttérben tovább kérdezne
  _unwatchConnection() { this._connOff?.(); this._connOff = null; this._conn = null; }
  // Ébredés után: él-e még a websocket? (alvás közben a hálózat némán is megszakadhat – a böngésző ilyenkor percekig nyitottnak hiszi) Él (a
  // ping válaszol): nincs teendő – a valódi panelen mérve 15 perc alvás után is él, a közben érkezett változások ébredéskor az első képkocka
  // előtt feldolgozódnak. A ping válasza a panelen ébredés után 0,7–1 mp (lassú a gép és a wifi ébredése) – ezért a REST csak 1,5 mp néma
  // várakozás után indul (16 kérés a panelen 0,5–1,3 mp), illetve azonnal, ha a kapcsolat már ébredéskor sem él. 3,5 mp néma: kényszerített
  // újrakapcsolás.
  _checkSocket() {
    const c = this._raw?.connection;
    clearTimeout(this._pingTimer); clearTimeout(this._restTimer);
    if (!c?.ping || !c.connected) { this._refresh("ébredés, a ws nem él"); return; } // a HA már újrakapcsolódik
    const t0 = Date.now();
    let done = false;
    this._wsOk = false;
    this._restTimer = setTimeout(() => { if (!done) this._refresh("ébredés, a ws 1,5 mp óta néma"); }, 1500);
    this._pingTimer = setTimeout(() => { if (done) return; done = true; trace("ws néma", "3,5 mp alatt nem válaszolt: újrakapcsolás"); try { c.reconnect(true); } catch (e) { /* a HA magától is észreveszi */ } }, 3500);
    c.ping().then(() => { if (done) return; done = true; clearTimeout(this._pingTimer); clearTimeout(this._restTimer); this._wsOk = true; trace("ws él", `${Date.now() - t0} ms`); this._snapOff(); },
      () => { if (done) return; done = true; clearTimeout(this._pingTimer); trace("ws ping hiba"); });
  }
  _toast(msg) {
    const t = this.shadowRoot.querySelector(".toast");
    t.textContent = msg; t.classList.add("on");
    clearTimeout(this._toastTimer); this._toastTimer = setTimeout(() => t.classList.remove("on"), 2400);
  }

  // ---- Hang-életben-tartás (audio_keepalive, kísérleti): a WebView 131 a rejtett lapot 5 perc után befagyasztja (Blink stop-in-background), KIVÉVE ha
  // a lapból hang szól (PageSchedulerImpl::IsBackgrounded: !visible && !audio). Nem hallható jel: 30 Hz-es szinusz, amplitúdó 0,001 (≈ −60 dBFS) –
  // a panel kis hangszórója 30 Hz-et nem tud megszólaltatni, a Chromium hallhatósági küszöbe (−72 dBFS) viszont alatta van. Ha az AudioContext
  // felfüggesztve indul (autoplay-szabály), az első érintésre indul el.
  _audioKeepAlive() {
    if (window.__houseAudio) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { trace("hang", "nincs AudioContext"); return; }
    let ctx;
    try { ctx = new AC(); const osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.value = 30; g.gain.value = 0.001; osc.connect(g); g.connect(ctx.destination); osc.start(); }
    catch (e) { trace("hang", `hiba: ${e?.message}`); return; }
    window.__houseAudio = ctx;
    const st = () => trace("hang", `AudioContext ${ctx.state}${document.hidden ? " (rejtve)" : ""}`);
    ctx.onstatechange = st; st();
    const resume = () => { if (ctx.state !== "running") ctx.resume().then(st, (e) => trace("hang", `indítás hiba: ${e?.message}`)); };
    addEventListener("pointerdown", resume, { capture: true, passive: true });
    addEventListener("touchstart", resume, { capture: true, passive: true });
    resume();
  }
  // ---- Nyomkövetés: mit mutat a felület, és mi érkezik ébredés után (a működést nem befolyásolja) ----
  _since() { return this._watchUntil && Date.now() < this._watchUntil ? ` +${Math.round(performance.now() - this._watchT0)} ms` : ""; }
  _fp() {
    const sr = this.shadowRoot; if (!sr) return "?";
    const q = (s) => (sr.querySelector(s)?.textContent || "").replace(/\s+/g, " ").trim() || "–";
    const lt = [...sr.querySelectorAll("[data-lt]")].map((e) => (e.classList.contains("on") ? "be" : "ki")).join("/");
    return `${q(".hh")}:${q(".mi")} | ${q(".cl .big")} | ${q(".cl .st")} | cél ${q(".cl .tg b")} | redőny ${q(".cv2 .ln span")} | lámpa ${lt || "–"} | ég ${this._skyShown || "–"} | wx ${this._weatherIconKey || "–"}`;
  }
  _age() {
    const h = this._hass; if (!h?.states || !this._deps) return "kor ?";
    let mx = 0; for (const id of this._deps) { const t = Date.parse(h.states[id]?.last_updated || 0); if (t > mx) mx = t; }
    const sun = h.states[this._c.sun], st = Date.parse(sun?.last_updated || 0);
    return `legfrissebb adat ${mx ? Math.round((Date.now() - mx) / 1000) : "?"} mp, nap ${st ? Math.round((Date.now() - st) / 1000) : "?"} mp (el ${sun?.attributes?.elevation ?? "?"})`;
  }
  _traceFp(k) { const fp = this._fp(); if (fp === this._fpLast) return; this._fpLast = fp; trace(k, `${this._since()} ${fp}`); }
  _traceHass(old, now) {
    const ch = [];
    for (const id of this._deps) { const a = old.states[id], b = now.states[id]; if (a !== b && (a?.state !== b?.state || a?.last_updated !== b?.last_updated)) ch.push(`${id.split(".")[1]}${a?.state !== b?.state ? ` ${a?.state}→${b?.state}` : ""}`); }
    this._whass = (this._whass || 0) + 1;
    trace("hass", `${this._since()} #${this._whass}: ${ch.slice(0, 8).join(", ") || "függőség nem változott"}${ch.length > 8 ? ` …(+${ch.length - 8})` : ""}`);
  }
  _sockWatch(h) {
    const s = h?.connection?.socket;
    if (!s || s === this._sock || !s.addEventListener) return;
    this._sock = s;
    s.addEventListener("message", (e) => {
      const t = performance.now();
      if (document.hidden) { this._hm = (this._hm || 0) + 1; if (this._hmFirst == null) this._hmFirst = t; this._hmLast = t; }
      else if (this._watchUntil && Date.now() < this._watchUntil) { this._wm++; this._wmB += e.data?.length || 0; if (this._wmFirst == null) this._wmFirst = Math.round(t - this._watchT0); this._wmLast = Math.round(t - this._watchT0); }
    });
  }
}
