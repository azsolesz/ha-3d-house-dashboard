// Tétlenség: 1 perc érintés nélkül a nézet visszavált az alapnézetre. A tablet képernyővédője alatti „alvás” nem fut, minden fut tovább.

// Önálló rész: a saját állapota a két időzítő (visszaváltás, kamerakép); a kerettel a host felületen át beszél (house-dashboard.js _idle).
// Nyilvános: armReturn, armCameraTimeout, dispose.
/** @typedef {{ config: () => any, view: () => string, floors: () => any, setView: (v: string) => void, isConnected: () => boolean }} IdleHost */
export class Idle {
  /** @param {IdleHost} host */
  constructor(host) { this._host = host; this._timer = null; this._held = false; this._camTimer = null; }
  dispose() { clearTimeout(this._timer); clearTimeout(this._camTimer); }

  // return_default mp (alap: 60) érintés nélkül (a lap bármely részén) a nézet visszavált az alapnézetre (Földszint); a forgatást a motor állítja
  // vissza. Nyitott kamera- vagy naplóablak, illetve teljes képernyős kamera alatt nem vált vissza: a váltás minden ablakot bezárt volna, a kameráét
  // is, pedig az szándékosan nem zárul magától (a teljes képernyő a document.body-ban van, az érintései ide nem jutnak el). Addig 5 mp-enként újranéz
  // (poll), a bezárás után még egy teljes return_default időt vár. poll nélkül (érintés, nézetváltás): új, teljes idő.
  armReturn(poll) {
    clearTimeout(this._timer);
    if (!poll) this._held = false;
    const s = +(this._host.config()?.return_default ?? 60);
    if (this._host.view() === "f3" || !(s > 0) || !this._host.isConnected()) return;
    this._timer = setTimeout(() => {
      if (!this._host.isConnected() || this._host.view() === "f3") return;
      if (this._cameraViewOpen()) { this._held = true; this.armReturn(5000); return; }
      if (this._held) { this.armReturn(); return; }
      this._host.setView("f3");
    }, poll || s * 1000);
  }

  // A kamera- / naplóablak és a teljes képernyős kamerakép camera_timeout mp (alap 600 = 10 perc) érintés nélkül bezárul, és a nézet visszavált az
  // alapnézetre (különben az alapnézetben örökre nyitva maradhatna, más nézetben a visszaváltás is várna rá). Az időt a lap bármely érintése
  // újraindítja – a document figyelője (_camPoke, connectedCallback), mert a teljes képernyős kamera a document.body-ban van. Ha lejártakor nincs
  // nyitott kamerakép, újraindul (a nem érintéssel nyílt ablakot is elkapja). 0: ki.
  armCameraTimeout() {
    clearTimeout(this._camTimer);
    const s = +(this._host.config()?.camera_timeout ?? 600);
    if (!(s > 0) || !this._host.isConnected()) return;
    this._camTimer = setTimeout(() => {
      if (!this._host.isConnected()) return;
      if (!this._cameraViewOpen()) { this.armCameraTimeout(); return; }
      for (const x of Object.values(this._host.floors() || {})) x.el.closeCameraViews?.();
      if (this._host.view() !== "f3") this._host.setView("f3"); else this.armReturn();
      this.armCameraTimeout();
    }, s * 1000);
  }

  // van-e nyitott kamera- / naplóablak vagy teljes képernyős kamerakép valamelyik szinten
  _cameraViewOpen() { return Object.values(this._host.floors() || {}).some((x) => /^(cam|log):/.test(x.el.openPopupId || "") || x.el.fullscreen); }
}
