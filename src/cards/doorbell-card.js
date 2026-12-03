// =====================================================================================================================
// house-doorbell-card – a Kapucsengő: a telefon `kapucsengo` nézete és a tablet csengetés-ablaka (a „Kapucsengő” automatizmus browser_mod felugrója)
// ugyanezt a kártyát mutatja. A kamera-ablak dizájnja: fejléc (ikon, név, állapot; középen HD/4K), élőkép (house-camera: kép + hang WebRTC-n, a hang
// alapból BE, bal fent teljes képernyő, jobb lent Hang / Beszéd – a beszéd-csatorna megnyitáskor előre felépül), alatta a kapu: széles gomb, 1 mp-ig
// nyomva tartva nyit (mint a dokk kapugombja), a kapu állapota és állása rajta. Beállítás: { type: custom:house-doorbell-card, stream: kaputelefon,
// stream_4k: kaputelefon_4k, camera: camera.cam_3, instance: frigate,
//   name: Kaputelefon, sound: true, gate: { script: script.gate_open_script, state: input_select.gate_state, position: sensor.gate_position_camera,
//   model: sensor.gate_position (alapértelmezett: az állás élőben a kapumodellből – common/gate.js; a position csak tartalék) },
//   ring: binary_sensor.house_state_15, after_gate_off: input_boolean.house_flag_9 (a tablet ablakánál: nyitás után a jelző ki →
//   az automatizmus bezárja az ablakot), close: input_boolean.house_flag_9 (X a fejlécben: a jelzőt kikapcsolja – a browser_mod ablak
//   dismissable: false, csak így zárható), go2rtc_url (csak teszt) }
// =====================================================================================================================
import { HouseCard } from "../common/core/card.js";
import { escapeHtml, setCamViewOpen } from "../common/data.js";
import { loadFonts } from "../common/fonts.js";
import { camControlsHtml, bindCamControls, bindTapFx, TAP_FX_CSS, camHasFrame } from "../camera/camera-controls.js";
import { defineElement, navigate, callService } from "../common/ha-compat.js";
import { HOST_TOKENS_CSS, bindHold } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { closeButtonCss } from "../common/popup-chrome.js";
import { gatePos, noteHassClock } from "../common/gate.js";
import { E } from "../common/model/entities.js";
const TAP_FX_SELECTOR = ".ccb, .fsb, .hq span"; // koppintás-visszajelzés (nuTapFx); a bezáróé a közös keretből (common/popup-chrome.js)

const DOORBELL_CSS = `
  ${TAP_FX_CSS}
  .hq span { position: relative; }
  :host { display: block; --c-accent: #e6c27a; --c-warn: #f0c674; --c-crit: #ef6b5e; --c-ok: #8cc59a; --glass-bg: rgba(16,20,28,.62);
    --line: rgba(255,255,255,.10); --line-2: rgba(255,255,255,.16); --txt-2: rgba(255,255,255,.72); --r-panel: 28px; --r-tile: 18px; --r-inner: 12px;
    --r-pill: 999px; --fs-xs: 12px; --fs-s: 14px; --fs-m: 17px; --fs-l: 22px; --press-scale: .96;
    font-family: "Inter", Roboto, system-ui, sans-serif; color: #eef1f5; }
  .card { position: relative; border-radius: var(--r-panel); padding: 12px; box-sizing: border-box; background: var(--glass-bg); border: 1px solid var(--line);
    backdrop-filter: blur(16px) saturate(160%); -webkit-backdrop-filter: blur(16px) saturate(160%); clip-path: inset(0 round var(--r-panel));
    box-shadow: inset 0 1px 0 rgba(255,255,255,.10); display: flex; flex-direction: column; gap: 10px;  border-color: var(--d-line); }
  /* keskeny (telefon, < 520 px – ResizeObserver): a HD/4K nem középen, hanem a fejléc jobb szélén, kisebb cím */
  .card.narrow .hmid { position: static; transform: none; margin-left: auto; }
  .card.narrow .hq { height: 30px; } .card.narrow .hq span { padding: 3px 8px; }
  .hd { position: relative; display: flex; align-items: center; gap: 10px; min-height: 44px; }
  .ri { flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 24px; color: #d9dee5;
    transition: background .3s, color .3s; position: relative;  background: rgba(var(--d-off), .16); }
  .ri.ring {  background: rgba(var(--d-accent), .22); color: rgb(var(--d-accent)); }
  .ri.ring::after { content: ""; position: absolute; inset: -2px; border-radius: 50%; border: 2px solid rgba(230,194,122,.9); animation: dbrp 1.4s ease-out infinite; }
  @keyframes dbrp { from { transform: scale(1); opacity: .9; } to { transform: scale(1.5); opacity: 0; } }
  .ht { display: flex; flex-direction: column; min-width: 0; margin-right: auto; }
  .ht b { font-weight: 600; letter-spacing: .2px; line-height: 1.2;  font-size: 16px; }
  .ht small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 13px; color: var(--d-t2); }
  .ht small.err { font-weight: 600; }
  .hmid { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; align-items: center; gap: 10px; }
  .hq { display: flex; padding: 2px; gap: 2px; height: 32px; box-sizing: border-box; align-items: center;
    user-select: none;  border: 0; background: var(--d-surface); border-radius: var(--d-r-pill); }
  .hq span { padding: 4px 10px; border-radius: var(--r-pill); cursor: pointer; font-size: var(--fs-xs); font-weight: 700; letter-spacing: .5px;
    transition: background .2s, color .2s; -webkit-tap-highlight-color: transparent;  color: var(--d-t2); }
  .hq span.on { cursor: default;  background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); color: #fff; }
  /* a bezáró a felugró ablakok közös gombja (common/popup-chrome.js); a fejléc többi része a kapuablak külön lépésében igazodik */
  ${closeButtonCss(".hd .x", { size: "44px" })}
  .view { position: relative; overflow: hidden; background: #0b1018; aspect-ratio: 4 / 3;
    /* fekvő képernyőn (PC) a kép ne legyen magasabb, mint ami a fejléc és a kapugomb mellett elfér (különben a gomb a képernyő alá kerül) */
    width: min(100%, calc((100vh - 210px) * 4 / 3)); width: min(100%, calc((100dvh - 210px) * 4 / 3)); margin: 0 auto;  border-radius: var(--d-r-block); }
  .view house-camera, .view .ph { position: absolute; inset: 0; width: 100%; height: 100%; }
  .view house-camera video { object-fit: contain; }
  .view .ph { display: grid; place-items: center; color: var(--txt-2); font-size: var(--fs-s); gap: 6px; --mdc-icon-size: 40px; }
  .view img.prev { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; transition: opacity .4s; }
  .view img.prev.gone { opacity: 0; }
  .fsb { position: absolute; top: 10px; left: 10px; z-index: 2; width: 36px; height: 36px; border-radius: var(--r-inner); display: grid; place-items: center; cursor: pointer;
    --mdc-icon-size: 20px; color: #eee; background: rgba(0,0,0,.45); border: 1px solid var(--line); backdrop-filter: blur(10px); -webkit-tap-highlight-color: transparent; }
  .fsb:active { transform: scale(.92); }
  .cctl { position: absolute; right: 8px; bottom: 8px; z-index: 3; display: flex; align-items: center; gap: 4px; padding: 4px; border-radius: var(--r-tile);
    background: rgba(0,0,0,.42); border: 1px solid var(--line); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .ccb { position: relative; width: 44px; height: 44px; padding: 0; border-radius: var(--r-inner); display: grid; place-items: center; color: #eee; font: inherit;
    background: rgba(255,255,255,.07); border: 1px solid transparent; cursor: pointer; --mdc-icon-size: 22px; -webkit-tap-highlight-color: transparent;
    transition: background .2s, border-color .2s, transform .1s, color .2s; }
  .ccb ha-icon { display: flex; line-height: 0; }
  .ccb:active { transform: scale(.94); }
  .ccb.on { color: #fff; }
  .ccb.tlk.on {  border-color: transparent; background: rgba(var(--d-crit), .25); box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .7); }
  .ccb.tlk.on::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; border: 2px solid rgba(239,107,94,.9); animation: dbrp 1.4s ease-out infinite; }
  .ccb[disabled] { opacity: .35; pointer-events: none; }
  /* kapu: széles gomb, tartásra nyit; a dokk kapugombjának nyelve; ikon + szöveg középen */
  .gate { position: relative; height: 72px; color: #fff; font: inherit;
    display: flex; align-items: center; justify-content: center; gap: 14px; padding: 0 18px; cursor: pointer; overflow: hidden; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent; transition: background .2s, transform .1s; --mdc-icon-size: 30px;  border: 0; background: var(--d-raised); border-radius: var(--d-r-block); }
  .gate:active { transform: scale(.985);  background: var(--d-pressed); }
  .gate .gi { flex: none; width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; position: relative; z-index: 1;  background: rgba(var(--d-off), .16); }
  .gate .gt { display: flex; flex-direction: column; align-items: center; text-align: center; min-width: 0; position: relative; z-index: 1; }
  .gate .gt b { font-weight: 600;  font-size: 16px; }
  .gate .rg { position: absolute; inset: 3px; border-radius: calc(var(--r-tile) - 3px); border: 2px solid var(--c-accent); clip-path: inset(0 100% 0 0); opacity: 0; pointer-events: none; }
  .gate.hold .rg { opacity: 1; clip-path: inset(0 0 0 0); transition: clip-path 1s linear; }
  .gate.moving.hold .rg { opacity: 0; transition: none; } /* mozgó kapunál a koppintás megállít – nincs nyomva tartás-gyűrű */
  .gate .gp { position: absolute; inset: 0; opacity: 0; transition: opacity .4s; pointer-events: none; }
  .gate .gp::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: var(--gp, 100%); background: rgba(var(--gc, 240,198,116), .22);
    border-right: 2px solid rgba(var(--gc, 240,198,116), .7); transition: width 1.2s linear, background .4s, border-color .4s; }
  .gate.live .gp::before { transition: width .2s linear, background .4s, border-color .4s; } /* élő kapumodellnél 5×/mp új érték; tartalék (kamera) módban az 1,2 mp-es siklás */
  .gate.open .gi { color: var(--c-warn);  background: rgba(var(--d-light), .22); }
  .gate.open .gt b { color: var(--c-warn); }
  .gate.moving .gp { opacity: 1; animation: dbgp 1.6s ease-in-out infinite; }
  @keyframes dbgp { 50% { opacity: .55; } }
  .gate.stopped { --gc: 239,107,94; }
  .gate.stopped .gp { opacity: 1; }
  .gate.stopped .gi, .gate.stopped .gt b { color: var(--c-crit); }
  .gate.sent .gi { color: var(--c-ok); }
  .toast { position: absolute; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 5; padding: 8px 14px; border-radius: var(--r-pill);
    color: #fff; font-size: var(--fs-s); white-space: nowrap; opacity: 0; transition: opacity .25s; pointer-events: none;  background: rgba(14,17,23,.86); }
  .toast.on { opacity: 1; }
  @media (prefers-reduced-motion: reduce) { .ri.ring::after, .ccb.tlk.on::before, .gate.moving .gp { animation: none; } }
  /* teljes képernyő */
  .fs { position: fixed; inset: 0; z-index: 10000; background: #000; /* teljesen fekete –.94-nél a dashboard (óra, ház) átütött a kép körül */ display: grid; place-items: center; }
  .fs .v { position: relative; width: min(100vw, calc(100vh * 4 / 3)); aspect-ratio: 4 / 3; overflow: hidden; }
  .fs .v house-camera { position: absolute; inset: 0; width: 100%; height: 100%; }
  .fs .top { position: absolute; left: calc(14px + env(safe-area-inset-left, 0px)); right: calc(14px + env(safe-area-inset-right, 0px)); top: calc(14px + env(safe-area-inset-top, 0px)); /* iPhone – az óra / akku sávja (safe area) alá ne lógjon */ z-index: 1; display: flex; align-items: center; justify-content: center; gap: 8px; pointer-events: none; }
  .fs .top > * { pointer-events: auto; }
  .fs .x { position: absolute; left: 0; top: 0; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; --mdc-icon-size: 24px;
    color: #eee; backdrop-filter: blur(10px); -webkit-tap-highlight-color: transparent; transition: background .12s, transform .2s; }
  .fs .x:active { transform: scale(.88); } /* a kilépő ikon nem X: csak összehúzódik (mint a ház kameráinál) */
  @media (prefers-reduced-motion: reduce) { .fs .x { transition: background .12s; } .fs .x:active { transform: none; } }
  .fs .hs2 { color: rgba(255,255,255,.8); font-size: var(--fs-s); padding: 6px 12px; border-radius: var(--r-pill); background: rgba(0,0,0,.35); pointer-events: none; }
  .fs .hs2:empty { display: none; } .fs .hs2.err { color: #f59a8f; font-weight: 600; }
  .fs .cctl { right: calc(18px + env(safe-area-inset-right, 0px)); bottom: calc(18px + env(safe-area-inset-bottom, 0px)); }
  /* teljes képernyőn nagyobb gombok: telefonon 52, tableten / PC-n 64 px – mint a ház kameráinál */
  /* ugyanaz a dizájn, mint a beágyazott képen: sötét üveglap, lekerekített négyzet gombok; az X és a HD / 4K üveg-lekerekített téglalap */
  .fs { --fb: clamp(52px, calc(4vmin + 26px), 64px); --fr: calc(var(--fb) * .28); }
  .fs .x { width: var(--fb); height: var(--fb); --mdc-icon-size: calc(var(--fb) * .5); border-radius: var(--fr); }
  .fs .cctl { gap: 6px; padding: 6px; border-radius: calc(var(--fr) + 6px); }
  .fs .ccb { width: var(--fb); height: var(--fb); --mdc-icon-size: calc(var(--fb) * .5); border-radius: var(--fr); }
  .fs .top { gap: 12px; }
  .fs .hq { height: var(--fb); padding: 4px; gap: 4px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .fs .hq span { display: grid; place-items: center; height: 100%; box-sizing: border-box; padding: 0 calc(var(--fb) * .32); font-size: calc(var(--fb) * .29); }
  .fs .hs2 { font-size: 16px; padding: 8px 14px; }
  /* kinézet Fejléc: ikonkör, a bezáró gomb a felugró ablakok emelt kör-gombja; a HD / 4K választó halvány mezőben, a kijelölt árnyalt arany + gyűrű. A képen ülő vezérlők sötét üveglapja keret nélküli; a bekapcsolt Hang / Beszéd árnyalt + belső gyűrű. A kapugomb emelt nagy csempe keret nélkül. A csengetés és a beszéd hulláma néhányszor fut le (nem végtelenül), utána álló gyűrű marad. A teljes képernyő ugyanezt kapja (a gazdaelemére a _fullscreen teszi a design attribútumot). */
  ${HOST_TOKENS_CSS}
  .ri.ring::after { animation-iteration-count: 4; border-color: rgba(var(--d-accent), .5); }
  .ht small.err { color: rgb(var(--d-crit)); }
  .fsb, .cctl { border-color: transparent; }
  .ccb.on { border-color: transparent; background: rgba(var(--d-accent), .22); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .6); }
  .ccb.tlk.on::before { animation-iteration-count: 3; }
  .gate .gt small { font-size: 13px; color: var(--d-t2); }
  .gate.open { background: rgba(var(--d-light), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-light), .38); }
  .gate.sent .gi { background: rgba(var(--d-ok), .22); }
  .fs .x, .fs .hq { border-color: transparent; }
`;

export class HouseDoorbellCard extends HouseCard {
  setConfig(c) {
    if (!c.stream) throw new Error("house-doorbell-card: stream (a Frigate go2rtc stream neve) kell");
    this._c = { instance: "frigate", name: "Kaputelefon", sound: true, prepare_talk: true, ...c };
    this._c.gate = c.gate ? { script: E.gateOpenScript, state: E.gateState, position: E.gatePositionCamera, model: E.gatePosition, ...c.gate } : null;
    this._q = "hd"; // alapból HD, mint a kameraablak – a 4K a választóval kérhető (kevesebb adat, gyorsabb indulás)
    if (this.shadowRoot && this.isConnected) this._build();
  }

  getCardSize() { return 8; }

  set hass(h) {
    this._hass = h;
    noteHassClock(h); // a helyi óra eltérése a HA-tól (common/gate.js – a mozgó kapu állásához)
    if (!this.shadowRoot) return;
    if (this._cam) this._cam.hass = h;
    this._renderState();
  }
  get hass() { return this._hass; }

  connectedCallback() {
    super.connectedCallback();
    loadFonts();
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    if (this._c && !this.shadowRoot.childElementCount) this._build(); // a setConfig előtt (HTML-ből) még nincs mit rajzolni
    else { const ce = this.shadowRoot.querySelector(".card"); if (ce && this._ro) this._ro.observe(ce); if (this._cam && !this._cam.isConnected) this._mount(); } // ha az élőkép elveszett (teljes képernyőből lecsatolva), újra
    setCamViewOpen(this, true); // amíg ez látszik, a 3D kártya személyészlelés-értesítése nem ugrik fel
  }

  disconnectedCallback() { super.disconnectedCallback(); this._fs?.close(); clearTimeout(this._toastTimer); clearTimeout(this._gateTimer); this._gateTimer = null; this._ro?.disconnect(); setCamViewOpen(this, false); }

  _build() {
    const c = this._c, r = this.shadowRoot;
    bindTapFx(r, TAP_FX_SELECTOR);
    r.innerHTML = `<style>${DOORBELL_CSS}</style><div class="card">
      <div class="hd"><div class="ri"><ha-icon icon="mdi:doorbell"></ha-icon></div><div class="ht"><b>${escapeHtml(c.name)}</b><small class="hs">kapcsolódás…</small></div>
        <div class="hmid">${c.stream_4k ? `<div class="hq" title="Képminőség"><span data-q="hd"${this._q === "hd" ? ' class="on"' : ""}>HD</span><span data-q="4k"${this._q === "4k" ? ' class="on"' : ""}>4K</span></div>` : ""}</div>
        ${c.close ? `<div class="x" data-close title="Bezárás"><ha-icon icon="mdi:close"></ha-icon></div>` : ""}</div>
      <div class="view"><div class="slot"></div><div class="fsb" data-fs title="Teljes képernyő"><ha-icon icon="mdi:fullscreen"></ha-icon></div>
        <div class="cctl">${camControlsHtml({ frigate: c.stream }, "ccb", false)}</div></div>
      ${c.gate ? `<button class="gate" title="Tartsd nyomva 1 mp-ig a nyitáshoz"><span class="gp"></span><span class="rg"></span><span class="gi"><ha-icon icon="mdi:gate"></ha-icon></span>
        <span class="gt"><b>Kapu nyitása</b><small>tartsd nyomva 1 másodpercig</small></span></button>` : ""}
      <div class="toast"></div></div>`;
    const cardEl = r.querySelector(".card");
    this._ro?.disconnect();
    this._ro = new ResizeObserver(() => cardEl.classList.toggle("narrow", cardEl.clientWidth < 520));
    this._ro.observe(cardEl);
    const hs = r.querySelector(".hs");
    this._setStatus = (t, err) => { hs.textContent = t; hs.classList.toggle("err", !!err); };
    this._sync = bindCamControls(r.querySelector(".cctl"), () => this._cam, this._setStatus, r.querySelector(".card"), "haz-render-card:bellsound");
    r.querySelector(".hq")?.addEventListener("click", (ev) => {
      const q = ev.target.closest("[data-q]");
      if (!q || q.dataset.q === this._q) return;
      this._q = q.dataset.q;
      r.querySelectorAll(".hq span").forEach((x) => x.classList.toggle("on", x.dataset.q === this._q));
      this._mount();
    });
    r.querySelector("[data-fs]").addEventListener("click", () => this._fullscreen());
    // X: a tablet ablakánál a jelző kikapcsolása – az automatizmus erre zárja az ablakot (az ablak maga nem zárható mással)
    // Ha a close egy útvonal („/…”), az X oda navigál (a kapucsengő nézetből vissza a főoldalra)
    r.querySelector("[data-close]")?.addEventListener("click", () => {
      if (String(c.close).startsWith("/")) { navigate(c.close); return; }
      // a hívások a közös hívón át (common/ha-compat: callService) – a HA hibáját a kártya buborékja jelzi
      callService(this._hass, "input_boolean", "turn_off", { entity_id: c.close }, undefined, () => this._toast("A bezárás nem sikerült")); this._toast("Bezárás…");
    });
    if (c.gate) this._bindGate(r.querySelector(".gate"));
    this._mount();
    if (this._hass) this._renderState();
  }

  _soundOn() {
    try { const v = localStorage.getItem("haz-render-card:bellsound"); if (v != null) return v === "1"; } catch (e) { /* nem baj */ }
    return !!this._c.sound;
  }

  // élőkép: house-camera (a kamera-ablakkal azonos), hang alapból be, beszéd-csatorna előre felépítve
  _mount() {
    const slot = this.shadowRoot.querySelector(".slot");
    const old = this._cam;
    if (!customElements.get("house-camera")) { slot.innerHTML = `<div class="ph"><ha-icon icon="mdi:cctv"></ha-icon><span>nincs élőkép</span></div>`; return; }
    const el = document.createElement("house-camera");
    el.instance = this._c.instance;
    el.stream = this._q === "4k" && this._c.stream_4k ? this._c.stream_4k : this._c.stream;
    el.sound = this._soundOn();
    if (this._c.go2rtc_url) el.url = `${this._c.go2rtc_url}/api/ws?src=${el.stream}`;
    if (this._hass) el.hass = this._hass;
    slot.replaceChildren(el);
    this._cam = el;
    this._setStatus("kapcsolódás…");
    // pillanatkép, amíg az élőkép elindul (a HA kamera-entitás képe)
    const pic = this._hass?.states[this._c.camera]?.attributes.entity_picture;
    if (pic) {
      const ph = Object.assign(document.createElement("img"), { className: "prev", alt: "", src: `${pic}${pic.includes("?") ? "&" : "?"}t=${Date.now()}` });
      slot.appendChild(ph);
      // Csak az első valódi képkockánál tűnik el (nem az első adatnál, mert abban nem biztos, hogy van kép; és nem 15 mp után, mert akkor üres keret maradna)
      const gone = () => { if (!ph.isConnected || this._cam !== el) return; if (camHasFrame(el)) { ph.classList.add("gone"); setTimeout(() => ph.remove(), 450); } else setTimeout(gone, 300); };
      setTimeout(gone, 300);
    }
    el.addEventListener("house-camera-ready", (ev) => { if (ev.detail.w && ev.detail.h) { const ar = `${ev.detail.w} / ${ev.detail.h}`; this.shadowRoot.querySelector(".view").style.aspectRatio = ar; if (this._fs) this._fs.v.style.aspectRatio = ar; } });
    if (this._c.prepare_talk !== false && el.prepareTalk) el.prepareTalk();
    if (this._fs) this._fs.v.replaceChildren(el); // minőségváltás teljes képernyőn
    if (old && old !== el) old.remove();
    this._sync?.();
  }

  // kapu: 1 mp-ig nyomva tartva nyit (rövid koppintásra csak tájékoztat) – mint a dokk kapugombja Mozgó kapunál (Nyílik / Záródik) egy rövid
  // koppintás is megállítja; megállt / nyugvó kapunál 1 mp-es nyomás
  _bindGate(g) {
    const moving = () => ["Nyílik", "Záródik"].includes(this._hass?.states[this._c.gate.state]?.state);
    const go = (stop) => {
      navigator.vibrate?.(30);
      const [d, s] = this._c.gate.script.split(".");
      callService(this._hass, d, s, {}, undefined, () => { g.classList.remove("sent"); this._toast("Kapu: a parancs nem sikerült"); });
      g.classList.add("sent"); setTimeout(() => g.classList.remove("sent"), 2500);
      this._toast(stop ? "Kapu: megállítás elküldve" : "Kapu: parancs elküldve");
      if (!stop && this._c.after_gate_off) { const dom = this._c.after_gate_off.split(".")[0]; setTimeout(() => callService(this._hass, dom, "turn_off", { entity_id: this._c.after_gate_off }), 1500); }
    };
    bindHold(g, 1000, () => go(moving()), () => { if (moving()) go(true); else this._toast("A kapu nyitásához tartsd nyomva 1 mp-ig"); }, true);
  }

  _toast(t) {
    const el = this.shadowRoot.querySelector(".toast");
    el.textContent = t; el.classList.add("on");
    clearTimeout(this._toastTimer); this._toastTimer = setTimeout(() => el.classList.remove("on"), 2200);
  }

  _renderState() {
    const h = this._hass, c = this._c, r = this.shadowRoot;
    if (!h || !r) return;
    const st = (e) => h.states[e]?.state;
    // csengetés
    const ring = c.ring && st(c.ring) === "on";
    const ri = r.querySelector(".ri");
    ri.classList.toggle("ring", !!ring);
    ri.querySelector("ha-icon").setAttribute("icon", ring ? "mdi:bell-ring" : "mdi:doorbell");
    // kamera elérhetősége
    const cs = c.camera ? st(c.camera) : "ok";
    if ((!cs || cs === "unavailable" || cs === "unknown") && !this._cam?.liveMode) this._setStatus("a kamera nem elérhető", true); // ha a stream megy, ne írja felül az élő feliratot
    // kapu
    const g = r.querySelector(".gate");
    if (g && c.gate) {
      // az állás a kapumodellből élőben (common/gate.js – a kamera-osztályozó mozgás közben 3–7 mp-et késne)
      const gs = st(c.gate.state), gp = gatePos(h, c.gate), pos = gp.pos;
      const mv = gs === "Nyílik" || gs === "Záródik", stp = !!gs?.startsWith("Megállt");
      let sub = "tartsd nyomva 1 másodpercig", title = "Kapu nyitása";
      if (mv || stp) { title = stp ? "Megállt" : gs; sub = this._gateSub(pos, stp); }
      else if (gs === "Nyitva") { const m = Math.floor((Date.now() - new Date(h.states[c.gate.state]?.last_changed || Date.now())) / 60000); title = "Kapu nyitva"; sub = `${m < 1 ? "most nyílt" : m < 60 ? `${m} perce` : `${Math.floor(m / 60)} órája`} · tartsd nyomva a záráshoz`; }
      g.querySelector(".gt b").textContent = title;
      g.querySelector(".gt small").textContent = sub;
      g.querySelector(".gi ha-icon").setAttribute("icon", gs === "Nyílik" ? "mdi:gate-arrow-right" : gs === "Záródik" ? "mdi:gate-arrow-left" : stp ? "mdi:pause-circle-outline" : gs === "Nyitva" ? "mdi:gate-open" : "mdi:gate");
      g.classList.toggle("open", !!gs && !["Zárva", "unknown", "unavailable"].includes(gs)); // az ismeretlen / elérhetetlen állapot nem nyitott kapu
      g.classList.toggle("moving", mv);
      g.classList.toggle("stopped", stp);
      g.classList.toggle("live", !!gp.live);
      if (mv || stp) g.style.setProperty("--gp", isFinite(pos) ? `${pos.toFixed(1)}%` : "100%");
      this._gateLive(gp.moving || !!gp.settle);
    }
  }

  _gateSub(pos, stp) { return isFinite(pos) ? `${Math.round(pos)} % · ${stp ? "tartsd nyomva a folytatáshoz" : "koppints a megállításhoz"}` : stp ? "tartsd nyomva 1 másodpercig" : "koppints a megállításhoz"; }

  // Mozgó kapunál az állás (felirat + sáv) 5×/mp frissül a kapumodellből – a dokk Kapu-csempéjével azonos (dashboard/state-render.js _gateLive)
  _gateLive(on) {
    if (!on) { clearTimeout(this._gateTimer); this._gateTimer = null; return; }
    if (this._gateTimer) return;
    const tick = () => {
      this._gateTimer = null;
      const h = this._hass, c = this._c, g = this.shadowRoot?.querySelector(".gate");
      if (!h || !c?.gate || !g || !this.isConnected) return;
      const p = gatePos(h, c.gate), stp = !!h.states[c.gate.state]?.state?.startsWith("Megállt");
      if (isFinite(p.pos) && (p.moving || stp)) {
        const sm = g.querySelector(".gt small"), t = this._gateSub(p.pos, stp);
        if (sm && sm.textContent !== t) sm.textContent = t;
        g.style.setProperty("--gp", `${p.pos.toFixed(1)}%`);
      }
      if (p.moving || p.settle) this._gateTimer = setTimeout(tick, 200);
    };
    this._gateTimer = setTimeout(tick, 200);
  }

  // teljes képernyő: az élőkép átkerül egy rögzített rétegbe (a kapcsolat marad), Hang / Beszéd jobbra lent, HD/4K és állapot fent középen
  _fullscreen() {
    if (this._fs || !this._cam) return;
    const host = document.createElement("div"), sr = host.attachShadow({ mode: "open" }), c = this._c;
    adoptSharedStyles(sr); // a teljes képernyő a kártyán kívül él (saját shadowRoot): az ikonbőr ide is kell
    sr.innerHTML = `<style>${DOORBELL_CSS}</style><div class="fs"><div class="v"></div><div class="cctl">${camControlsHtml({ frigate: c.stream }, "ccb", false)}</div>
      <div class="top">${c.stream_4k ? `<div class="hq"><span data-q="hd"${this._q === "hd" ? ' class="on"' : ""}>HD</span><span data-q="4k"${this._q === "4k" ? ' class="on"' : ""}>4K</span></div>` : ""}<div class="hs2"></div><div class="x" title="Bezárás"><ha-icon icon="mdi:fullscreen-exit"></ha-icon></div></div></div>`;
    const v = sr.querySelector(".v"), view = this.shadowRoot.querySelector(".view");
    bindTapFx(sr, TAP_FX_SELECTOR);
    v.style.aspectRatio = view.style.aspectRatio || "4 / 3";
    const pic = c.camera && this._hass?.states[c.camera]?.attributes.entity_picture; // pillanatkép, amíg az élőkép elindul
    if (pic) v.style.background = `url("${pic}") center / contain no-repeat`;
    v.appendChild(this._cam);
    const hs2 = sr.querySelector(".hs2");
    bindCamControls(sr.querySelector(".cctl"), () => this._cam, (t, err) => { hs2.textContent = t; hs2.classList.toggle("err", !!err); }, sr.querySelector(".fs"), "haz-render-card:bellsound");
    const key = (ev) => ev.key === "Escape" && fs.close();
    const fs = { v, close: () => {
      document.removeEventListener("keydown", key);
      if (this._cam) this.shadowRoot.querySelector(".slot").prepend(this._cam); // lecsatolt kártyán is vissza a slotba, különben a host.remove() eldobná
      host.remove();
      this._fs = null;
      this._sync?.();
      if (this._cam?.liveMode) this._cam.dispatchEvent(new CustomEvent("house-camera-mode", { bubbles: true, composed: true, detail: { mode: this._cam.liveMode } })); // a teljes képernyő alatt a kártya nem kapta meg
    } };
    sr.querySelector(".fs").addEventListener("click", (ev) => {
      const q = ev.target.closest("[data-q]");
      if (q) { if (q.dataset.q !== this._q) { this._q = q.dataset.q; sr.querySelectorAll(".hq span").forEach((x) => x.classList.toggle("on", x.dataset.q === this._q)); this.shadowRoot.querySelectorAll(".hq span").forEach((x) => x.classList.toggle("on", x.dataset.q === this._q)); this._mount(); } return; }
      if (ev.target.closest(".x")) fs.close(); // csak a bezáró ikon zár be (mint a kamerák teljes képernyőjén) – a képre koppintás nem
    });
    document.addEventListener("keydown", key);
    document.body.appendChild(host);
    this._fs = fs;
  }
}

defineElement("house-doorbell-card", HouseDoorbellCard, { name: "Kapucsengő (Nappali)", description: "Élőkép hanggal és beszéddel, alatta a kapu nyitása (tartásra)" });
