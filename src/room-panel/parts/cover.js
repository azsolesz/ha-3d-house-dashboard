// Szobapanel – redőny: mozgásirány, élő állapot, a cél jelzése és a rajz. A HouseRoomPanelView metódusai szó szerint ide kerültek; a
// room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import { coverMotion, coverGlassOpen } from "../../common/cover-motion.js";

export class RoomPanelCoverMixin {
  // A redőny mozgásiránya ("up" | "dn" | "") – a Nappali szobaablakának logikája (haz-render-card _cvMv): a cover állapota; koppintás
  // után 4 mp-ig a kért irány; különben a sensor.<név>_moving váltása után 30 mp-ig, hacsak nincs végállásban, vagy azóta meg nem
  // állították az Állj gombbal. (A Zigbee-redőny mozgás közben is „open” állapotú, ezért kell a moving szenzor.) Lejáratkor újrarajzol.
  _coverDirection(s, pos, st) {
    if (s.state === "opening") return "up";
    if (s.state === "closing") return "dn";
    const now = Date.now(), end = (d) => (d === "up" && pos >= 100) || (d === "dn" && pos <= 0);
    const re = (at) => { clearTimeout(this._coverTimer); this._coverTimer = setTimeout(() => this._render(), Math.max(50, Math.min(at - now + 50, 3000))); };
    const t = this._coverTap;
    if (t && now - t.at < 4000 && !end(t.d)) { re(t.at + 4000); return t.d; }
    const ms = st(this._c.cover_moving), d = ms?.state === "forward" ? "up" : ms?.state === "reverse" ? "dn" : "";
    if (!d) return "";
    const lc = Date.parse(ms.last_changed);
    if (!(now - lc < 30000) || (this._coverStoppedAt || 0) > lc || end(d)) return "";
    re(lc + 30000);
    return d;
  }

  // ---- redőny kijelzése: p = 0 (lent) … 100 (fent); a redőny a nyitottsággal arányosan csúszik fel a tokjába ----
  // Menet közben képkockánként a redőny-rajz és a felirat százaléka a modell szerint változik (húzás közben, és amíg a húzással kért cél vár
  // – _coverPending –, nem nyúl hozzá; a .6 mp-es átmenet ilyenkor ki van kapcsolva: .cv2.mov).
  _coverLive() {
    if (this._cmOff) return;
    const cm = coverMotion();
    this._cmOff = cm.onFrame(() => {
      const sr = this.shadowRoot, e = this._c?.cover, cv = sr?.querySelector(".cv2");
      if (!cv || !e || this._dragging?.()) return;
      // Megálláskor teljes rajz – különben a felirat, az aria és a gombok a következő hass-frissítésig (akár 20 mp) a menet közbeniek maradnának.
      if (!cm.moving(e)) { if (this._cmMoving) { this._cmMoving = false; this._render(); } return; }
      const p = Math.round(cm.pos(e));
      if (p === this._coverPos) return;
      this._drawCover(p);
      const ln = cv.querySelector(".ln span"), d = cm.dir(e), t = ln?.textContent || "", goal = this._coverGoal(p), was = /^Megy (fel|le)…/.exec(t)?.[0];
      this._showCoverGoal(goal);
      // üres irány (a menet végén): a felirat a régi szót tartja (különben felfelé menet végén „Megy le…” lenne)
      if (was) ln.textContent = `${d === "up" ? "Megy fel…" : d ? "Megy le…" : was} ${p} %${goal != null ? ` → ${goal} %` : ""}`;
    });
  }

  // A cél szaggatott vonala (p: modul %; null: nincs cél).
  _showCoverGoal(p) {
    const win = this.shadowRoot?.querySelector(".win");
    if (!win) return;
    win.classList.toggle("goal", p != null); // ne „tg” legyen: az a célhőfok osztálya
    if (p != null) win.style.setProperty("--tg", coverGlassOpen(p).toFixed(1));
  }
  // A cél (modul %), ha eltér a valódi helytől: a húzással kért (amíg a redőny el nem indul felé), vagy amíg mozog, a modellé.
  _coverGoal(pos) {
    const e = this._c?.cover, cm = coverMotion();
    let g = this._coverPending;
    if (e && cm.moving(e)) g = Math.round(cm.target(e));
    return g != null && pos != null && Math.abs(g - pos) > 1 ? g : null;
  }

  _drawCover(p) {
    const sr = this.shadowRoot, win = sr.querySelector(".win");
    win.querySelector(".shd").style.transform = `translateY(${-coverGlassOpen(p ?? 0) * .94}%)`; // a páncél valódi helye (tekercs-modell; a szám a modulé)
    win.setAttribute("aria-valuenow", p ?? 0);
    this._coverPos = p;
  }
}
