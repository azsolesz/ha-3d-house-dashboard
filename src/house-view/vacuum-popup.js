// Poros a felugró ablakokban (house-3d-view): a saját ablaka (vezérlés, mód, karbantartás) és a szoba ablakának takarítás-része.
// Önálló rész: a robotot (vacuum.js) csak a nyilvános felületén át látja (state, stats, batteryPercent); a házzal a host
// felületen beszél (house-view.js _vacPop). Nyilvános: segment, roomHtml, action, render.
import { escapeHtml, vacMode, VAC_COL, VAC_TXT, VAC_ORIGIN, applyHomography, ROOMS, VAC_OPT, vacuumFaultText } from "../common/data.js";
import { enter } from "../common/animations.js";
import { fitMarquee } from "../common/marquee.js";

/** @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, vacuum: () => import("./vacuum.js").Vacuum, push: (id: string, sel: string) => void }} VacuumPopupHost */
export class VacuumPopup {
  /** @param {VacuumPopupHost} host */
  constructor(host) {
    this._host = host;
    this._preselect = null; // a szobaablakból nyitva az előre kijelölt szoba (a „Több szoba” gombról)
  }

  // ---- Poros a felugró ablakokban ----
  // A szoba robotszobája (ha van, és Poros ezen a szinten dolgozik).
  segment(r) {
    const V = this._host.vacuum().state();
    return V && V.c.segments?.[r.id] && this._host.hass()?.states[V.c.entity] ? V.c.segments[r.id] : null;
  }

  // Szoba ablaka: „Takarítás” – Poros állapota ebből a szoba szemszögéből, és egy gomb, ami csak ezt a szobát takarítja.
  roomHtml(r, p) {
    const seg = this.segment(r);
    if (!seg) return "";
    const vac = this._host.vacuum(), V = vac.state(), vs = this._host.hass().states[V.c.entity], mode = vacMode(vs?.state), bat = vac.batteryPercent();
    const vr = V.room === "Lépcsőház" ? "Folyosó" : V.room;
    const here = (mode === "run" || mode === "pause") && vr === r.name;
    const col = VAC_COL[mode || "dock"];
    const sent = p?._vacuumSent?.seg === seg && Date.now() - p._vacuumSent.at < 5000;
    const dis = (on) => (on ? "" : "disabled");
    // indítás mellett Szünet és Haza is (a Poros-ablak gombjai szerint)
    const go = here && mode === "pause" ? `<button class="rp-btn go" data-vcmd="start"><ha-icon icon="mdi:play"></ha-icon>Folytatás</button>`
      : sent ? `<button class="rp-btn ok" disabled><ha-icon icon="mdi:check"></ha-icon>Elindítva</button>`
      : `<button class="rp-btn go" data-vseg="${seg}" ${dis(mode && !(here && mode === "run"))} title="Csak ezt a szobát takarítja"><ha-icon icon="mdi:play"></ha-icon>Takarítás</button>`;
    {
      // egy sor, két gomb – töltőn Takarítás + Több szoba; ha itt takarít: Szünet + Haza; ha máshol takarít vagy
      // hazafelé tart: Takarítás (ez a szoba) + Szünet; szünetben Folytatás / Takarítás + Haza; hibánál Takarítás + Haza. A szoba saját gombja
      // (csak ezt a szobát) így mindig megmarad, amikor nyomható; ami a sorból kimarad (Haza / Szünet / Több szoba), az a
      // Poros-ablakban van, amely az ikonról mindig nyílik. Az akku ikonnal a sor végén. A gombok adatai (data-vseg / data-vcmd / data-vpop)
      // és a tiltások a régiek
      const B = {
        pause: `<button class="rp-btn" data-vcmd="pause" title="Szünet"><ha-icon icon="mdi:pause"></ha-icon>Szünet</button>`,
        home: `<button class="rp-btn" data-vcmd="return_to_base" title="Haza a töltőre" ${dis(mode && mode !== "dock" && mode !== "ret")}><ha-icon icon="mdi:home-import-outline"></ha-icon>Haza</button>`,
        more: `<button class="rp-btn" data-vpop data-vpre="${seg}" title="Több szoba kijelölése a Poros-ablakban"><ha-icon icon="mdi:checkbox-multiple-marked-outline"></ha-icon>Több szoba</button>`,
      };
      const btns = here && mode === "run" ? B.pause + B.home : mode === "run" || mode === "ret" ? go + B.pause : go + (!mode || mode === "dock" ? B.more : B.home);
      const st = vac.stats(vs), err = mode === "err" ? vacuumFaultText(vs.attributes) : "";
      const title = !mode ? `${V.c.name} nem elérhető` : mode === "run" ? `${V.c.name} takarít` : mode === "pause" ? `${V.c.name} szünetel` : mode === "ret" ? `${V.c.name} hazatér`
        : mode === "dock" ? `${V.c.name} a töltőn` : mode === "err" ? `${V.c.name} hibát jelez` : `${V.c.name} ${VAC_TXT[mode].toLowerCase()}`;
      const sub = !mode ? "" : mode === "dock" ? (bat != null && bat < 100 ? "töltődik" : "készen áll") : mode === "ret" ? "úton a töltőre" : mode === "err" ? err
        : [here ? "itt" : vr, st.mins ? `${st.mins}e` : ""].filter(Boolean).join(" · ");
      const bi = bat == null ? "" : `<span class="rp-bat${bat <= 20 ? " low" : ""}"><ha-icon icon="${mode === "dock" && bat < 100 ? "mdi:battery-charging" : bat <= 20 ? "mdi:battery-alert" : bat <= 60 ? "mdi:battery-50" : "mdi:battery"}"></ha-icon>${bat}%</span>`;
      return `<div class="rs-t">Takarítás</div><div class="rp-blk rp-cv" style="--vr:${col};--vc:rgb(${col})"><div class="rp-cv-row">` +
        `<div class="rp-ico vc${here && mode === "run" ? " run" : ""}" data-vpop title="${escapeHtml(V.c.name)} vezérlése"><ha-icon icon="mdi:robot-vacuum"></ha-icon></div>` +
        `<div class="rp-cv-mid"><div class="t mqb">${title}</div><div class="s mqb">${sub}</div></div>${bi}</div><div class="rp-ctl vct c2">${btns}</div></div>`;
    }
  }

  // Gombok: data-vpop = Poros-ablak, data-vseg = szobatakarítás (script), data-vcmd = vacuum.<parancs>. true, ha az
  // ablak lecserélődött (a hívó ne töltse újra).
  action(ds, p) {
    const H = this._host, V = H.vacuum().state();
    if (!V) return false;
    // a szobaablakból (csak onnan jön vpop) lapozva nyílik, a robot ikonja repül a fejlécbe (popups.js push)
    if ("vpop" in ds) { this._preselect = ds.vpre ? [+ds.vpre] : []; H.push("vac", ".rp-ico.vc"); return true; }
    if (ds.vseg) {
      const [dom, svc] = V.c.segment_script.split(".");
      H.callService(dom, svc, { segments: [+ds.vseg] }, V.c.name || "Poros"); // hibakezeléssel
      p._vacuumSent = { seg: +ds.vseg, at: Date.now() }; // 5 mp-ig „Elindítva”
      H.later(() => H.update(), 5100);
    } else if (ds.vcmd) H.callService("vacuum", ds.vcmd, { entity_id: V.c.entity }, V.c.name || "Poros");
    return false;
  }

  // A Poros-ablak horgonya: a robot (dokkolva a dokkoló) képe, %-ban.
  _robotAnchor() {
    const V = this._host.vacuum().state(), d = V.c.dock;
    const [u, v] = V.u != null && V.mode ? [V.u, V.v] : [(d[0] - VAC_ORIGIN[0]) / 10, (d[1] - VAC_ORIGIN[1]) / 10];
    const [x, y] = applyHomography(V.G[V.G.length - 1], u, v);
    return { id: "vac", x: x / 19.2, y: y / 12 };
  }

  // Poros-ablak: vezérlés (indítás / szünet / haza / keresés), mód (szívás, felmosás, víz), karbantartás (szűrő, kefék).
  render() {
    const H = this._host, P = H.popups, V = H.vacuum().state(), layer = P.layer();
    let p = /** @type {any} */ (layer.querySelector(".pop:not(.out)"));
    if (!V || !H.hass().states[V.c.entity]) { P.setOpen(null); P.close(p); return; }
    let par = null;
    if (!p || p.dataset.r !== "vac") {
      par = P.park(p); // a szobaablakból nyitva az parkol (lapozó ablak), különben a régi ablak bezárul
      p = /** @type {any} */ (document.createElement("div"));
      p.className = "pop rp";
      p.dataset.r = "vac";
      p._anchor = par ? P.inherit(p, par) : this._robotAnchor(); // megnyitáskor rögzítve: mozgó robotnál se ugráljon az ablak; a szobaablakból nyitva a szoba helyén
      // a kijelölt szobák, a koppintás sorrendjében (a szobaablakból nyitva az a szoba már ki van jelölve)
      p._vacuumSelection = this._preselect || []; this._preselect = null;
      p.style.width = "min(460px, calc(100% - 12px))";
      // a négy szakasz egy szinten, ebben a sorrendben: Vezérlés, Szobák, Mód,
      // Karbantartás. Egy oszlopban egymás alatt; szélesen (.vw) a Vezérlés és a Karbantartás teljes szélességű, a Szobák és a Mód egymás
      // mellett, egyforma magasan (styles.js .vcols.v26)
      const cols = `<div class="vcols v26"><section class="rs" data-k="ctl" style="--i:0"></section><section class="rs" data-k="seg" style="--i:1"></section>` +
        `<section class="rs" data-k="md" style="--i:2"></section><section class="rs" data-k="wr" style="--i:3"></section></div>`;
      p.innerHTML = `<div class="hd">${par ? P.BACK_BTN : ""}<div class="ri"><ha-icon icon="mdi:robot-vacuum"></ha-icon></div>` +
        `<div class="ht"><b>${escapeHtml(V.c.name)}</b><small class="hs"></small></div>` +
        `<div class="x" data-close title="Bezár"><ha-icon icon="mdi:close"></ha-icon></div></div>` + cols;
      p.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.target.closest("[data-close]")) { P.open(null); return; }
        if (ev.target.closest("[data-back]")) { P.back(); return; }
        const b = ev.target.closest("[data-vcmd],[data-vsel],[data-vroom],[data-vgo],[data-vpress]");
        if (!b) return;
        if (b.dataset.vpress) { // felmosó indítógomb (button.press); 5 mp-ig „Elindítva”
          H.callService("button", "press", { entity_id: b.dataset.vpress }, V.c.name || "Poros");
          p._vacuumPressed = { e: b.dataset.vpress, at: Date.now() };
          H.later(() => H.update(), 5100);
        } else if (b.dataset.vroom) { const id = +b.dataset.vroom, i = p._vacuumSelection.indexOf(id); if (i < 0) p._vacuumSelection.push(id); else p._vacuumSelection.splice(i, 1); }
        else if ("vgo" in b.dataset) {
          const [dom, svc] = V.c.segment_script.split(".");
          H.callService(dom, svc, { segments: [...p._vacuumSelection] }, V.c.name || "Poros"); // hibakezeléssel
          p._vacuumSelection = [];
          p._vacuumSent = { at: Date.now() }; // 5 mp-ig „Elindítva”
          H.later(() => H.update(), 5100);
        } else if (b.dataset.vsel) {
          H.callService("select", "select_option", { entity_id: b.dataset.vsel, option: b.dataset.o }, V.c.name || "Poros");
          p._selected = { e: b.dataset.vsel, o: b.dataset.o, at: Date.now() }; // azonnal átvált, amíg a valódi állapot megjön
        } else this.action(b.dataset, p);
        this._fill(p);
      });
      layer.appendChild(p);
      P.armIdleClose(p);
      // Ha egy oszlopban nem fér ki: széles (fent a Vezérlés, alatta a Szobák és a Mód egymás mellett, lent a Karbantartás – lásd fent).
      this._fill(p);
      // (a széles szobaablakból nyitva is széles: az üveg mérete a lapozáskor ne ugorjon)
      if ((par?.classList.contains("wide") || p.scrollHeight > layer.clientHeight - 12) && layer.clientWidth >= 600) {
        p.classList.add("vw");
        // a szobaablak széles méretével (--pop-w-wide, 900 px), hogy a szobák neve és ikonja kiférjen
        p.style.width = "min(var(--pop-w-wide), calc(100% - 12px))";
      }
    }
    this._fill(p);
    P.place(p, p._anchor);
    if (par) P.enter(p);
  }

  _fill(p) {
    const H = this._host, vac = H.vacuum(), V = vac.state(), h = H.hass(), c = V.c, vs = h.states[c.entity], mode = vacMode(vs?.state), bat = vac.batteryPercent();
    const put = (k, html) => { const el = /** @type {any} */ (p.querySelector(`[data-k="${k}"]`)); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } };
    const col = VAC_COL[mode || "dock"];
    p.style.setProperty("--vr", col);
    p.style.setProperty("--vc", `rgb(${col})`);
    const ri = /** @type {HTMLElement} */ (p.querySelector(".ri"));
    ri.style.background = `rgba(${col}, var(--ico-alpha))`;
    ri.style.color = `rgb(${col})`;
    const err = mode === "err" ? vacuumFaultText(vs.attributes) : ""; // a hibakód magyarul
    const vr = V.room === "Lépcsőház" ? "Folyosó" : V.room, where = mode === "run" || mode === "pause" ? vr : "";
    const sum = [mode ? VAC_TXT[mode] + (err ? `: ${err}` : "") : "Nem elérhető", where, bat != null ? `${bat}%` : ""].filter(Boolean).join(" · ");
    const hs = p.querySelector(".hs");
    if (hs.textContent !== sum) hs.textContent = sum;
    // vezérlés
    const big = !mode ? "Nem elérhető" : mode === "dock" ? (bat != null && bat < 100 ? "Töltődik" : "A töltőn, készen áll")
      : mode === "err" ? `Hiba${err ? `: ${err}` : ""}` : `${VAC_TXT[mode]}${where ? ` · ${where}` : ""}`;
    const st = vac.stats(vs), stat = [st.area, st.mins].filter(Boolean).join(" · ");
    const sub = [bat != null ? `Akku ${bat}%` : "", stat ? `${["run", "pause", "ret"].includes(mode) ? "eddig" : "legutóbb"} ${stat}` : ""].filter(Boolean).join(" · ");
    const dis = (on) => (on ? "" : "disabled");
    {
      // egy sor gomb, felirattal, mint a szobaablak takarítás-sora – csak ami az adott
      // állapotban nyomható (nem 2 × 2 gomb: keskeny oszlopban a „Teljes takarítás” levágódna). A gombok,
      // a parancsok és a tiltási feltételek a régiek; a Keresés mindig a sor végén. Töltőn: Teljes takarítás + Keresés; takarítás közben:
      // Szünet + Haza + Keresés; szünetben: Folytatás + Haza + Keresés; hazafelé: Teljes takarítás + Szünet + Keresés; hibánál és egyéb
      // állapotban: Teljes takarítás + Haza + Keresés; nem elérhető: Teljes takarítás + Keresés tiltva. A gombok egyforma szélesek, ha
      // nem férnek ki egy sorba (keskeny telefon), a felirat nem vágódik le, a gomb új sorba tördelődik (styles.js .vfl)
      const bl = (t) => `<span class="bl">${t}</span>`;
      const B = {
        start: `<button class="rp-btn go" data-vcmd="start" title="${mode === "pause" ? "Folytatás" : "Indítás (az egész lakás)"}" ${dis(mode && mode !== "run")}><ha-icon icon="mdi:play"></ha-icon>${bl(mode === "pause" ? "Folytatás" : "Teljes takarítás")}</button>`,
        pause: `<button class="rp-btn" data-vcmd="pause" title="Szünet"><ha-icon icon="mdi:pause"></ha-icon>${bl("Szünet")}</button>`,
        home: `<button class="rp-btn" data-vcmd="return_to_base" title="Haza a töltőre"><ha-icon icon="mdi:home-import-outline"></ha-icon>${bl("Haza")}</button>`,
        locate: `<button class="rp-btn" data-vcmd="locate" title="Hol vagy? (megszólal)" ${dis(!!mode)}><ha-icon icon="mdi:map-marker-question-outline"></ha-icon>${bl("Keresés")}</button>`,
      };
      const set = !mode || mode === "dock" ? ["start", "locate"] : mode === "run" ? ["pause", "home", "locate"] : mode === "ret" ? ["start", "pause", "locate"] : ["start", "home", "locate"];
      put("ctl", `<div class="rs-t">Vezérlés</div><div class="rp-blk"><div class="rp-cv-row">` +
        `<div class="rp-ico vc${mode === "run" ? " run" : ""}"><ha-icon icon="${mode === "dock" ? "mdi:battery-charging" : mode === "err" ? "mdi:alert-circle-outline" : "mdi:robot-vacuum"}"></ha-icon></div>` +
        `<div class="rp-cv-mid"><div class="t mqb">${big}</div><div class="s mqb">${sub}</div></div></div>` +
        `<div class="rp-ctl vct vfl">${set.map((k) => B[k]).join("")}</div></div>`);
      // ami nem fér ki (pl. hosszú hibaszöveg), az fut – mint a szobaablak takarítás-blokkjában
      for (const el of p.querySelectorAll('[data-k="ctl"] .mqb')) fitMarquee(el, el.textContent);
      // Állapotváltáskor az újonnan megjelenő gomb beúszik (common/animations: enter); megnyitáskor a szakasz belépője elég.
      const keys = set.join(), was = p._vacuumCtlKeys;
      p._vacuumCtlKeys = keys;
      if (was && was !== keys) {
        [...p.querySelectorAll('[data-k="ctl"] .vfl > .rp-btn')].forEach((b, i) => { if (!was.split(",").includes(set[i])) enter(b, i, 0); });
      }
    }
    // szobák kijelölése: csak a kijelölteket takarítja (a meglévő script, több szobaazonosítóval)
    const srs = (ROOMS[c.floor] || []).filter((r) => c.segments?.[r.id]), n = p._vacuumSelection.length, sent = p._vacuumSent && Date.now() - p._vacuumSent.at < 5000;
    // a gombban a szoba ikonja, neve és – ha ki van jelölve – a sorszáma
    // (a script a koppintás sorrendjében takarít)
    const room = (r) => {
      const id = c.segments[r.id], k = p._vacuumSelection.indexOf(id);
      return `<button class="${k >= 0 ? "on" : ""}" data-vroom="${id}"><ha-icon icon="${r.icon}"></ha-icon><span class="nm">${escapeHtml(r.name)}</span><i class="ord">${k >= 0 ? k + 1 : ""}</i></button>`;
    };
    put("seg", srs.length ? `<div class="rs-t">Csak a kijelölt szobák</div><div class="rp-blk"><div class="vrooms">${srs.map(room).join("")}</div>` +
      `<div class="rp-ctl vct vrgo">${sent ? `<button class="rp-btn ok" disabled><ha-icon icon="mdi:check"></ha-icon>Elindítva</button>`
        : `<button class="rp-btn go" data-vgo title="Csak a kijelölt szobákat takarítja" ${dis(n && mode && mode !== "run")}><ha-icon icon="mdi:play"></ha-icon>${n ? `Takarítás · ${n} szoba` : "Válassz szobákat"}</button>`}</div></div>` : "");
    // mód
    const seg = (e, label) => {
      const s = h.states[e];
      if (!s) return "";
      const cur = p._selected?.e === e && Date.now() - p._selected.at < 4000 ? p._selected.o : s.state;
      const opts = (s.attributes.options || []).filter((o) => o !== "Custom" || o === cur); // az „Egyéni” csak az appból állítható
      const btns = opts.map((o) => `<button class="${o === cur ? "on" : ""}" data-vsel="${e}" data-o="${o}">${VAC_OPT[o] || o}</button>`).join("");
      // csúszó lencsés választó (.seg + .ind + .sh, a mozgás: segLens → lens)
      return `<span>${label}</span><div class="vseg seg" data-seg="${e}" style="--n:${opts.length};--i:${Math.max(0, opts.indexOf(cur))}">${btns}${H.popups.SEG_LENS}</div>`;
    };
    // a felmosó indítógombok (c.mop_buttons) a választók alatt, egy sorban, felirattal – mint a Vezérlés gombjai; takarítás közben és
    // nem elérhető robotnál tiltva (mint a Teljes takarítás). Koppintás után 5 mp-ig pipa és „Elindítva”
    const pr = p._vacuumPressed && Date.now() - p._vacuumPressed.at < 5000 ? p._vacuumPressed.e : null;
    const mb = (c.mop_buttons || []).filter(([e]) => h.states[e]).map(([e, n, ic]) => e === pr
      ? `<button class="rp-btn ok" disabled><ha-icon icon="mdi:check"></ha-icon><span class="bl">Elindítva</span></button>`
      : `<button class="rp-btn" data-vpress="${e}" title="${n}" ${dis(mode && mode !== "run" && h.states[e].state !== "unavailable")}><ha-icon icon="${ic}"></ha-icon><span class="bl">${n}</span></button>`).join("");
    const md = seg(c.fan, "Szívás") + seg(c.mop, "Felmosás") + seg(c.water, "Víz") + (mb ? `<div class="rp-ctl vct vfl vmb">${mb}</div>` : "");
    put("md", md ? `<div class="rs-t">Mód</div><div class="rp-blk vmd">${md}</div>` : "");
    // Karbantartás: kopóalkatrészek (25 % alatt sárga, 10 % alatt piros).
    const rows = (c.wear || []).map(([e, n, ic]) => {
      const v = parseFloat(h.states[e]?.state);
      if (isNaN(v)) return "";
      // alkatrészenként egy elem (ikon, név, %, alatta a sáv) – szélesen egymás mellett, keskenyen soronként (styles.js .vwr.v26 .wi)
      return `<div class="wi"><ha-icon icon="${ic}"></ha-icon><span>${n}</span><b>${Math.round(v)}%</b><div class="bar"><i class="${v <= 10 ? "c" : v <= 25 ? "w" : ""}" ` +
        `style="width:${Math.max(0, Math.min(100, v))}%"></i></div></div>`;
    }).join("");
    put("wr", rows ? `<div class="rs-t">Karbantartás</div><div class="rp-blk"><div class="vwr v26">${rows}</div></div>` : "");
    // az újonnan kiválasztott szoba felpattan; a módválasztón a lencse úszik át (segLens, nem felpattanás)
    H.popups.segLens(p.querySelector('[data-k="md"]'));
    H.popups.newlyOn(p.querySelector('[data-k="seg"]'), ".vrooms button");
  }
}
