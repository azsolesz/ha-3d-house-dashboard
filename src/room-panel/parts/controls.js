// Szobapanel – szolgáltatáshívás, azonnali (optimista) visszajelzés és az elemek eseménykötése (_bind). A HouseRoomPanelView metódusai szó
// szerint ide kerültek; a room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import * as fx from "../../common/animations.js";
import { coverMotion, coverModuleForGlass } from "../../common/cover-motion.js";
import { trace } from "../trace.js";
import { isUnavailable as UN } from "../../common/core/state.js";
import { dom } from "../shared.js";
import { callService, callApi, hasRestApi, wsDown } from "../../common/ha-compat.js";
import { openMenu } from "../../common/menu.js";
import { moodHasEffects, moodMenu, moodCall, MOOD_OFF } from "../../common/domain/mood.js";

export class RoomPanelControlsMixin {
  _call(domain, service, data, el, optKey) {
    // Ha a websocket nem él (ébredés után még kapcsolódik, vagy a válasza még nem igazolta), a parancs REST-en megy – a panel felébresztése
    // utáni első koppintás is azonnal hat; utána a friss állapotot is REST-en kérjük le.
    const h = this._raw || this._hass, rest = hasRestApi(h) && (wsDown(h) || this._wsOk === false);
    const p = rest ? callApi(h, "POST", `services/${domain}/${service}`, data).then(() => true, () => false) : callService(h, domain, service, data);
    if (rest) { trace("parancs REST-en", `${domain}.${service}`); setTimeout(() => this._refresh("parancs"), 1200); }
    const failed = () => { if (optKey) { delete this._optimistic[optKey]; this._render(); }
      fx.shake(el?.isConnected ? el : this.shadowRoot.querySelector(".pages")); this._toast("Nem sikerült – próbáld újra"); return false; };
    return p.then((ok) => ok || failed());
  }
  // Azonnali visszajelzés: a koppintás pillanatában a kért állapotot mutatjuk (és ekkor indul az animáció), nem várjuk meg, míg a
  // parancs megjárja a Zigbee-hálót. A HA visszaigazolásáig, de legfeljebb ms ideig érvényes; utána a valódi állapot látszik.
  _setOptimistic(k, v, ms = 4000) { this._optimistic[k] = { v, until: Date.now() + ms }; setTimeout(() => this._render(), ms + 60); this._render(); }
  _getOptimistic(k, actual) {
    const o = this._optimistic[k];
    if (!o) return actual;
    if (o.v === actual || Date.now() > o.until) { delete this._optimistic[k]; return actual; }
    return o.v;
  }

  // az esti fény módja – a közös lenyíló lista (Ki + a módok, élő elmosás nélkül); a választott mód be is kapcsolja a fényt
  _pickMood(el, i) {
    const md = this._c.lights[i]?.mood, s = this._hass?.states[md];
    if (!moodHasEffects(s)) return;
    const { opts, cur } = moodMenu(s), k = `m${i}`;
    openMenu(el, opts, cur, (v) => {
      const [d, sv, data] = moodCall(md, v);
      this._call(d, sv, data, el, k);
      this._setOptimistic(k, v !== MOOD_OFF);
    }, { solid: true });
  }

  _bind() {
    const sr = this.shadowRoot, root = sr.querySelector(".root"), c = this._c, st = (e) => this._hass?.states[e];
    fx.bindTapFx(root, "[data-mdsel], button"); // a lámpasor módgombja a saját hullámát kapja, nem a soréét
    root.addEventListener("pointerdown", () => this._idle(), { passive: true });
    root.addEventListener("contextmenu", (e) => e.preventDefault());
    // Oldalra húzás az oldalak között; a húzás végi kattintást elnyeljük (ne kapcsoljon lámpát).
    const pages = sr.querySelector(".pages");
    let sw = null, swiped = 0;
    pages.addEventListener("pointerdown", (e) => { sw = e.target.closest(".win") ? null : { x: e.clientX, y: e.clientY }; });
    pages.addEventListener("pointerup", (e) => {
      if (!sw) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y, k = this.clientWidth / 480 || 1; sw = null;
      if (Math.abs(dx) < 70 * k || Math.abs(dy) > Math.abs(dx) * .6) return;
      const i = this._pages.indexOf(this._page) + (dx < 0 ? 1 : -1);
      if (i < 0 || i >= this._pages.length) return;
      swiped = Date.now(); this._show(this._pages[i]);
    });
    pages.addEventListener("pointercancel", () => { sw = null; });
    root.addEventListener("click", (e) => { if (Date.now() - swiped < 350) { e.stopPropagation(); e.preventDefault(); } }, true);

    sr.querySelector(".dock")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-pg]"); if (b) this._show(b.dataset.pg); });
    sr.querySelector(".wx")?.addEventListener("click", () => this._show("idojaras"));

    pages.addEventListener("click", (e) => {
      const ms = e.target.closest("[data-mdsel]"); // az esti fény módgombja a lámpasoron belül: a lista nyílik, a lámpa nem kapcsol
      if (ms) { if (Date.now() - (this._longPressAt || 0) >= 900) this._pickMood(ms, +ms.dataset.mdsel); return; }
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.lt != null) {
        if (Date.now() - (this._longPressAt || 0) < 900) return; // ez a koppintás egy hosszú nyomás vége volt (az esti fényt kapcsolta)
        const en = c.lights[+d.lt].entity, k = `l${d.lt}`, on = this._getOptimistic(k, st(en)?.state === "on");
        this._call(dom(en) === "switch" || dom(en) === "light" ? dom(en) : "homeassistant", on ? "turn_off" : "turn_on", { entity_id: en }, b, k);
        this._setOptimistic(k, !on);
      }
      else if (d.td) { const r = this._thermostatRange(); if (r) this._setThermostat((this._pend ?? r.cur) + r.step * +d.td, r); }
      else if (d.cv) { // a kért irány azonnal látszik (4 mp-ig, vagy amíg a redőny maga jelzi a mozgást) – _cvDir
        const dir = { open_cover: "up", close_cover: "dn" }[d.cv];
        if (dir) this._coverTap = { d: dir, at: Date.now() }; else { this._coverTap = null; this._coverStoppedAt = Date.now(); }
        if (d.cv === "stop_cover") coverMotion().stop(c.cover); // a rajz azonnal megáll, nem fut túl
        this._call("cover", d.cv, { entity_id: c.cover }, b);
        this._render();
      }
      else if (d.fan) { this._call("vacuum", "set_fan_speed", { entity_id: c.vacuum.entity, fan_speed: d.fan }, b, "fan"); this._setOptimistic("fan", d.fan, 6000); }
      else if (d.va) this._vac(d.va, b);
    });

    // Hosszú nyomás (0,55 mp) a lámpán: az esti fénye be / ki – mint a Nappali szobaablakában; elmozdulásra megszakad.
    pages.addEventListener("pointerdown", (ev) => {
      const t = ev.target.closest(".lt.md");
      if (!t || t.disabled || ev.target.closest("[data-mdsel]")) return; // a módgombon nincs hosszú nyomás
      const i = t.dataset.lt, md = c.lights[+i].mood, x0 = ev.clientX, y0 = ev.clientY;
      const stop = () => { clearTimeout(this._longPressTimer); pages.removeEventListener("pointerup", stop); pages.removeEventListener("pointercancel", stop); pages.removeEventListener("pointermove", mv); };
      const mv = (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10 * (this.clientWidth / 480 || 1)) stop(); };
      pages.addEventListener("pointerup", stop); pages.addEventListener("pointercancel", stop); pages.addEventListener("pointermove", mv);
      clearTimeout(this._longPressTimer);
      this._longPressTimer = setTimeout(() => {
        stop();
        if (UN(st(md))) return;
        this._longPressAt = Date.now(); sw = null;
        navigator.vibrate?.(20);
        const k = `m${i}`, on = this._getOptimistic(k, st(md).state === "on");
        this._call("light", on ? "turn_off" : "turn_on", { entity_id: md }, t, k);
        this._setOptimistic(k, !on); // a gyűrű és a felirat azonnal jelzi (felugró üzenet nem kell: a sort takarná)
      }, 550);
    });
    // Az „ablak”: a redőny alját az ujj viszi (5 %-os lépések); húzás közben csak a kijelzés változik, elengedéskor megy a parancs.
    const win = sr.querySelector(".win");
    if (win) {
      let drag = false, val = 0;
      // Az ujj helye az üveg-rajzon (5 %-os lépés) → a modul %-a a mért görbe szerint; húzás közben a célvonal megy, a rajz nem.
      const at = (e) => { const r = win.getBoundingClientRect(), g = 100 - Math.round(Math.max(0, Math.min(1, (e.clientY - r.top - r.height * .05) / (r.height * .9))) * 20) * 5;
        val = coverModuleForGlass(g); this._showCoverGoal(val); sr.querySelector(".cv2 .ln span").textContent = val === 0 ? "Lent" : val === 100 ? "Fent" : `${val} %`; };
      win.addEventListener("pointerdown", (e) => { if (UN(st(c.cover))) return; drag = true; win.classList.add("drag"); try { win.setPointerCapture(e.pointerId); } catch (err) { /* nem baj: a húzás az ablakon belül így is követhető */ } at(e); });
      win.addEventListener("pointermove", (e) => { if (drag) at(e); });
      const end = (send) => () => { if (!drag) return; drag = false; win.classList.remove("drag");
        if (send) { this._coverPending = val; this._coverSentAt = Date.now(); this._call("cover", "set_cover_position", { entity_id: c.cover, position: val }, win); } this._render(); };
      win.addEventListener("pointerup", end(true)); win.addEventListener("pointercancel", end(false));
      this._dragging = () => drag;
      this._dragEnd = end(false); // levett panelnél az elengedés eseménye nem jön meg (room-panel.js disconnectedCallback)
    }
  }
}
