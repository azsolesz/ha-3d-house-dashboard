// house-dashboard-impl – felugró ablakok: kinövés a gombból / visszahúzódás, a PIN-kérő, az alsó értesítő buborék (visszavonással) és a
// „Poros végzett” buborék.
// Önálló rész: a saját állapota az értesítő és a „Poros végzett” buborék időzítője, a visszavonó művelet és a PIN-kérők hibaszámlálója /
// zárolása (riasztó és oldal külön); a kerettel a host felületen beszél (house-dashboard.js _popups).
// Nyilvános: showToast, takeUndo, showVacuumDone, placeVacuumDone, reducedMotion, popIn, popOut, askPin, dispose.
import { calm, animate } from "../common/animations.js";
import { escapeHtml } from "../common/data.js";

const VERIFY_MAX = 10000; // a kód ellenőrzésének leghosszabb ideje (ms)

/**
 * @typedef {{ frame: () => any, icon: (name: string) => string, pages: () => any }} FramePopupsHost
 */
export class FramePopups {
  /** @param {FramePopupsHost} host */
  constructor(host) {
    this._host = host; this._toastTimer = null; this._undo = null; this._vacuumDoneTimer = null;
    /** @type {Record<string, number>} a PIN-kérők hibaszámlálója és zárolása (_alarmPinFails / _alarmPinLock, _pagePinFails / _pagePinLock) */
    this._pin = {};
  }
  // a keret leválásakor a buborékok időzítői leállnak
  dispose() { clearTimeout(this._toastTimer); clearTimeout(this._vacuumDoneTimer); this._toastTimer = this._vacuumDoneTimer = null; }
  // a buborék visszavonó művelete (a Visszavonás gomb: interaction.js) – egyszer adható ki
  takeUndo() { const u = this._undo; this._undo = null; return u; }

  // az alsó értesítő buborék (snack): a szöveg, undo esetén a Visszavonás gomb; 3 mp (visszavonással 8 mp) után eltűnik, üres szövegre azonnal
  showToast(text, undo, label = "Visszavonás") {
    const sn = this._host.frame().querySelector(".snack");
    clearTimeout(this._toastTimer);
    if (!text) { sn.classList.remove("on"); this.placeVacuumDone(); return; }
    sn.firstElementChild.textContent = text;
    const b = sn.querySelector("button");
    b.hidden = !undo;
    b.textContent = label;
    sn.classList.toggle("act", !!undo);
    this._undo = undo || null;
    sn.classList.add("on");
    this.placeVacuumDone(); // a látszó „Poros végzett” buborék az üzenet fölé
    this._toastTimer = setTimeout(() => { sn.classList.remove("on"); this._undo = null; this.placeVacuumDone(); }, undo ? 8000 : 3000);
  }

  // a „Poros végzett” buborék (vacuum.js _showDone → house-vacuum-done esemény, floors.js) a keret rétegében
  // (a 3D-s nézet alján eltakarná a dokkot és a gombjait). A dokk (telefonon a szintsáv, hőtérképnél a színskála, látható .snack-nél az) fölött 12 px-re, takarás
  // nélkül; 20 mp, koppintásra eltűnik. m: { icon, title, sub }
  showVacuumDone(m) {
    const fr = this._host.frame();
    if (!fr || !m) return;
    let t = fr.querySelector(":scope > .vdone");
    if (!t) {
      t = document.createElement("div");
      t.className = "vdone";
      t.addEventListener("click", () => t.classList.remove("on"));
      fr.appendChild(t);
    }
    t.innerHTML = `<ha-icon icon="${escapeHtml(m.icon || "mdi:check-circle")}"></ha-icon><div><b>${escapeHtml(m.title || "")}</b><small>${escapeHtml(m.sub || "")}</small></div>`;
    this.placeVacuumDone(t);
    requestAnimationFrame(() => t.classList.add("on"));
    clearTimeout(this._vacuumDoneTimer);
    this._vacuumDoneTimer = setTimeout(() => t.classList.remove("on"), 20000);
  }

  // a „Poros végzett” buborék helye a mostani elrendezésből – a keret alján lévő sávok (dokk, telefonon a szintsáv), a
  // színskála és a látható üzenetbuborék teteje fölött 12 px-re. Az üzenetbuborék megjelenésekor és eltűnésekor is fut (_showToast), mert a 20 mp alatt később jött üzenet
  // (pl. „3 lámpa lekapcsolva · Visszavonás”) ugyanabba a sávba kerülne, és a később beszúrt buborék eltakarná a szövegét és a Visszavonás gombját. A mérés az elrendezésből (offsetTop), nem a képernyőből: a beúszó üzenet
  // (translateY) a végleges helyén számít. t: a buborék (alapból a meglévő – a rejtett is, a megjelenése egy képkockával később jön; ha nincs, nincs teendő)
  placeVacuumDone(t) {
    const fr = this._host.frame();
    t ||= fr?.querySelector(":scope > .vdone");
    if (!fr || !t) return;
    const H = fr.clientHeight;
    let edge = H;
    for (const el of fr.querySelectorAll(":scope > .dock, :scope > .nseg, :scope > .legend.on, :scope > .snack.on")) {
      const h = el.offsetHeight, top = el.offsetTop;
      if (h > 0 && top + h > H / 2) edge = Math.min(edge, top);
    }
    t.style.bottom = `${Math.round(H - edge + 12)}px`;
  }

  // csökkentett mozgás: a keretnek nincs animációs felülete (Web Animations), vagy a közös animációs modul nem animál (calm())
  reducedMotion() { return !this._host.frame()?.animate || calm(); }

  // felugró ablak (élesítő / PIN) a Riasztó gombból nő ki, és oda húzódik vissza; gomb nélkül középről nagyít
  popIn(el, from) {
    const box = el.querySelector(".pin-b");
    if (this.reducedMotion() || !box) return;
    let t0 = "scale(.86)";
    if (from?.offsetWidth) {
      const r = from.getBoundingClientRect(), p = box.getBoundingClientRect();
      t0 = `translate(${(r.left + r.width / 2 - p.left - p.width / 2).toFixed(0)}px, ${(r.top + r.height / 2 - p.top - p.height / 2).toFixed(0)}px) scale(.16)`;
    }
    animate(box, [{ opacity: 0, transform: t0, borderRadius: "40px" }, { opacity: 1, offset: .35 }, { opacity: 1, transform: "none" }], { duration: 560, easing: "cubic-bezier(.22,.9,.3,1.06)" });
    // a tartalom lépcsőzetesen úszik be (mint a Több panel gombjai)
    [...box.querySelectorAll(".pin-h, .al-m button, .pin-d, .pin-k button")].forEach((x, i) =>
      animate(x, [{ opacity: 0, transform: "translateY(10px) scale(.94)" }, { opacity: 1, transform: "none" }],
        { duration: 380, delay: 140 + Math.min(i, 12) * 28, easing: "cubic-bezier(.22,.61,.36,1)", fill: "backwards" }));
  }

  popOut(el, from, done) {
    if (el._out) return; // már húzódik vissza: a done egyszer fut (a második hívás különben azonnal futtatná, pl. egy másik élesítési móddal)
    const box = el.querySelector(".pin-b");
    if (this.reducedMotion() || !box) { el._out = true; el.remove(); done?.(); return; }
    el._out = true;
    el.style.pointerEvents = "none";
    let t1 = "scale(.9)";
    if (from?.offsetWidth) {
      const r = from.getBoundingClientRect(), p = box.getBoundingClientRect();
      t1 = `translate(${(r.left + r.width / 2 - p.left - p.width / 2).toFixed(0)}px, ${(r.top + r.height / 2 - p.top - p.height / 2).toFixed(0)}px) scale(.16)`;
    }
    animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease-in", fill: "forwards" });
    animate(box, [{ transform: "none", opacity: 1 }, { opacity: 1, offset: .6 }, { transform: t1, opacity: 0, borderRadius: "40px" }], { duration: 320, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" })
      .onfinish = () => { el.remove(); done?.(); };
  }

  // PIN-kérő: 4 számjegy; hibás kódnál megrázza a pöttyöket, 5 hibás próbálkozás után 30 mp-ig zárolva (riasztás közben nem); 30 mp tétlenség után bezárul
  // o (opcionális) – más célra (riasztó kikapcsolása): { title, sub, icon, okIcon, cls, len, from (ebből a gombból nő ki), live() → felirat|null,
  // verify(kód) → Promise<true | false | null>, ok() }; a kódot ekkor a verify ellenőrzi (null: nem sikerült ellenőrizni – nem számít hibás kódnak). Animációk: kinövés / visszahúzódás, a pöttyök pattannak, ellenőrzéskor hullámzanak,
  // jó kódnál zöldre váltanak (az ikon pipás pajzsra), hibásnál a pöttyök megrázkódnak
  // page (csak oldal-PIN-nél, "pin": true): { len, verify(kód) → Promise<true | false | null> } – a hosszt és az ellenőrzést a HA adja; nélküle a kód a p.pin szövege
  askPin(p, o = null, page = null) {
    const PK = o ? "_alarmPin" : "_pagePin"; // külön hibaszámláló / zárolás a riasztó és az oldal PIN-jéhez (a saját tárolóban: this._pin)
    this._host.frame().querySelector(".pin")?._close?.(true);
    this._host.frame().querySelector(".pin")?.remove();
    const len = o ? o.len : page ? page.len : String(p.pin).length, el = document.createElement("div"), hint = o?.sub || "Add meg a PIN-kódot";
    el.className = `pin${o?.cls ? ` ${o.cls}` : ""}`;
    el.innerHTML = `<div class="pin-b"><button class="pin-x" data-k="x" title="Bezárás">${this._host.icon("mdi:close")}</button><div class="pin-h">${this._host.icon(o?.icon || "mdi:lock-outline")}<b>${escapeHtml(o ? o.title : this._host.pages().title(p)[0])}</b><small>${escapeHtml(hint)}</small></div>` +
      `<div class="pin-d">${"<i></i>".repeat(len)}</div><div class="pin-k">` +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join("") +
      `<button class="fn" data-k="x">Mégse</button><button data-k="0">0</button><button class="fn" data-k="b" title="Törlés">${this._host.icon("mdi:backspace-outline")}</button></div></div>`;
    let code = "", idle, busy = false, closed = false, noteUntil = 0;
    const msg = el.querySelector("small"), dots = [...el.querySelectorAll(".pin-d i")], keys = [...el.querySelectorAll(".pin-k button:not(.fn)")];
    const hIc = el.querySelector(".pin-h > ha-icon"), hB = el.querySelector(".pin-h b");
    const close = (instant) => { closed = true; clearTimeout(idle); clearInterval(el._lockTimer); clearInterval(el._liveTimer); if (instant) el.remove(); else this.popOut(el, o?.from); };
    /** @type {any} */ (el)._close = close;
    el._title = (t, ic) => { hB.textContent = t; if (ic) hIc.setAttribute("icon", ic); };
    // 30 mp érintés nélkül bezárul – kivéve, ha o.sticky() igaz (belépési késleltetés / riasztás alatt a PIN-ablak nyitva marad)
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => (o?.sticky?.() ? arm() : close()), 30000); };
    const show = () => dots.forEach((d, i) => {
      const f = i < code.length, was = d.classList.contains("f");
      d.classList.toggle("f", f);
      if (f && !was && !this.reducedMotion()) animate(d, [{ transform: "scale(.3)" }, { transform: "scale(1.35)", offset: .6 }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.3,1.5,.5,1)" });
    });
    const lock = () => {
      const until = this._pin[PK + "Lock"] || 0, left = Math.ceil((until - Date.now()) / 1000);
      keys.forEach((k) => (k.disabled = left > 0));
      msg.textContent = left > 0 ? `Túl sok próbálkozás – várj ${left} mp-et` : hint;
      if (left <= 0) clearInterval(el._lockTimer);
    };
    // 5 hibás próbálkozás után 30 mp zárolás – kivéve a belépési késleltetés / riasztás alatt (o.sticky()): akkor a gazda bármeddig próbálkozhat,
    // a kódot úgyis az Alarmo ellenőrzi (a zárolás különben a sziréna előtti utolsó másodperceket is elvehetné). Visszatérés: zárolt-e
    const failed = () => {
      const n = (this._pin[PK + "Fails"] = (this._pin[PK + "Fails"] || 0) + 1);
      if (n < 5 || o?.sticky?.()) return false;
      this._pin[PK + "Fails"] = 0; this._pin[PK + "Lock"] = Date.now() + 30000;
      return true;
    };
    if (o?.live) {
      const lv = () => { if (!busy && Date.now() > noteUntil && !el.classList.contains("err") && !el.classList.contains("ok") && !((this._pin[PK + "Lock"] || 0) > Date.now())) msg.textContent = o.live() || hint; };
      el._liveTimer = setInterval(lv, 500);
      lv();
    }
    el.addEventListener("click", async (ev) => {
      arm();
      if (el._out) return;
      if (ev.target === el) { close(); return; }
      const k = ev.target.closest("[data-k]")?.dataset.k;
      if (k === "x") { close(); return; } // ellenőrzés közben is bezárható (elakadt kérésnél se maradjon a képernyőn)
      if (busy || !k) return;
      if (k === "b") { code = code.slice(0, -1); show(); return; }
      if (code.length >= len || (this._pin[PK + "Lock"] || 0) > Date.now()) return;
      code += k;
      show();
      if (code.length < len) return;
      let good;
      const check = o ? o.verify : page?.verify;
      if (check) {
        busy = true; msg.textContent = "Ellenőrzés…";
        dots.forEach((d, i) => (d.style.animationDelay = `${i * .1}s`));
        el.classList.add("busy");
        // legfeljebb VERIFY_MAX ms: megszakadt kapcsolatnál a kérés válasz nélkül maradhat
        let late = 0;
        good = await Promise.race([check(code).catch(() => null), new Promise((r) => { late = setTimeout(() => r(null), VERIFY_MAX); })]);
        clearTimeout(late);
        el.classList.remove("busy"); busy = false;
      } else good = code === String(p.pin);
      if (closed) { // közben bezárták: az oldal már nem nyílik meg, de a riasztó sikere és a hibás próbálkozás számít
        if (good && o) { this._pin[PK + "Fails"] = 0; o.ok?.(); }
        else if (good === false) failed();
        return;
      }
      if (good == null) { // nem derült ki, jó-e a kód: nem számít hibás próbálkozásnak
        noteUntil = Date.now() + 4000;
        msg.textContent = "Nem sikerült ellenőrizni – nincs kapcsolat, próbáld újra";
        code = ""; show();
        setTimeout(() => { if (!closed && !busy && Date.now() >= noteUntil) msg.textContent = o?.live?.() || hint; }, 4050);
        return;
      }
      if (good) {
        this._pin[PK + "Fails"] = 0;
        if (!o) { close(true); this._host.pages().showUnlocked(p.id); return; }
        // siker: a pöttyök egymás után zöldre váltanak, az ikon pipás pajzsra cserélődik és felpattan, aztán a panel visszahúzódik
        clearInterval(el._liveTimer);
        dots.forEach((d, i) => (d.style.transitionDelay = `${i * 60}ms`));
        el.classList.add("ok");
        el.classList.remove("urg");
        msg.textContent = "Kikapcsolva";
        navigator.vibrate?.(30);
        if (!this.reducedMotion()) {
          animate(hIc, [{ transform: "none" }, { transform: "scale(.5) rotate(-20deg)", opacity: .4, offset: .35 }, { transform: "scale(1.3) rotate(6deg)", opacity: 1, offset: .7 }, { transform: "none" }], { duration: 640, easing: "cubic-bezier(.45,0,.35,1)" });
          setTimeout(() => o.okIcon && hIc.setAttribute("icon", o.okIcon), 220);
          await new Promise((r) => setTimeout(r, 720));
        }
        close(); o.ok?.();
        return;
      }
      const locked = failed();
      navigator.vibrate?.([40, 60, 40]);
      el.classList.add("err");
      msg.textContent = "Hibás PIN-kód";
      setTimeout(() => {
        el.classList.remove("err"); code = ""; show();
        if (locked) { clearInterval(el._lockTimer); el._lockTimer = setInterval(lock, 1000); lock(); }
        else msg.textContent = (o?.live && o.live()) || hint;
      }, 450);
    });
    this._host.frame().appendChild(el);
    this.popIn(el, o?.from);
    if ((this._pin[PK + "Lock"] || 0) > Date.now()) { el._lockTimer = setInterval(lock, 1000); lock(); }
    arm();
  }
}
