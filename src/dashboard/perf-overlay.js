// A mérőcsík (?perf az URL-ben): képkocka / mp, leghosszabb feladat, hass-frissítés / perc, DOM-beli képek.

// Önálló diagnosztikai rész (?perf): a saját állapota a képkocka-hurok; a kerettel a host felületen át beszél (house-dashboard.js _perf).
// Nyilvános: start, stop.
/** @typedef {{ frame: () => any, floors: () => any, hassUpdateCount: () => number }} PerfOverlayHost */
export class PerfOverlay {
  /** @param {PerfOverlayHost} host */
  constructor(host) { this._host = host; this._raf = 0; this._longTasks = null; }
  stop() { cancelAnimationFrame(this._raf); this._longTasks?.disconnect(); this._longTasks = null; }

  // ---- mérőcsík (?perf az URL-ben): fps, hass-frissítés / perc, DOM-beli képek ----
  start() {
    this.stop(); // visszacsatolásnál ne fusson két mérés
    this._host.frame().querySelector(".perf")?.remove(); // visszacsatolásnál ne halmozódjon
    const el = document.createElement("div");
    el.className = "perf";
    this._host.frame().appendChild(el);
    let fr = 0, t0 = performance.now(), worst = 0, n0 = this._host.hassUpdateCount() || 0, tn = t0;
    try { (this._longTasks = new PerformanceObserver((l) => { for (const e of l.getEntries()) worst = Math.max(worst, e.duration); })).observe({ entryTypes: ["longtask"] }); } catch (e) { /* nincs */ }
    const loop = (t) => {
      fr++;
      if (t - t0 >= 1000) {
        const imgs = Object.values(this._host.floors()).reduce((a, x) => a + (x.el.imageCount || 0), 0);
        const upm = Math.round(((this._host.hassUpdateCount() || 0) - n0) / ((t - tn) / 60000));
        el.textContent = `fps ${Math.round((fr * 1000) / (t - t0))}  leghosszabb feladat ${Math.round(worst)} ms\nhass / perc ${upm}  képek ${imgs}  szintek ${Object.keys(this._host.floors()).length}`;
        fr = 0; t0 = t;
        if (t - tn > 60000) { tn = t; n0 = this._host.hassUpdateCount() || 0; worst = 0; }
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
}
