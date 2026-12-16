// house-loader – a main-dashboard (<house-dashboard>) kis betöltője. Lovelace-erőforrás: minden dashboardon betöltődik, de a dashboard
// kódját (house-dashboard.js: keret, 3D-s ház, three.js) csak akkor tölti le, amikor az elem először létrejön. Addig az elem üres; utána a
// valódi keretet (house-dashboard-impl) gyermekként hozza létre, és továbbadja neki a beállítást és a hass-t. A saját kártyák
// (house-cards.js) külön erőforrás; a keret megvárja őket. Build
(() => {
  const VERSION = "__VER__";
  const src = document.currentScript && /** @type {HTMLScriptElement} */ (document.currentScript).src;
  const base = src ? src.replace(/[^/]*(\?.*)?$/, "") : "/local/house/";
  const CARD = "house-weather-card"; // a saját kártyák csomagjának egyik eleme: ha ez megvan, a csomag betöltődött
  const CARDS_WAIT = 25000, RETRY_MIN = 3000, RETRY_MAX = 60000, RELOAD_GAP = 600000;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let bundle = null, failed = false;
  // a letöltés ígérete hibánál nem marad meg, különben egy pillanatnyi hálózati hiba után a lap frissítéséig üres maradna a dashboard. Az
  // ismétlés új címen megy: a böngésző a sikertelen modult a régi címén megjegyzi, és nem kérné le újra
  const loadBundle = () => (bundle ||= import(`${base}house-dashboard.js?v=${VERSION}${failed ? `&r=${Date.now()}` : ""}`)
    .catch((e) => { bundle = null; failed = true; throw e; }));
  // a kártyacsomag külön erőforrás, a HA tölti be; ha ott elakadt, innen kérjük le (a már regisztrált elemek nem íródnak felül)
  const loadCards = async () => {
    if (customElements.get(CARD)) return;
    if (await Promise.race([customElements.whenDefined(CARD).then(() => true), pause(CARDS_WAIT)])) return;
    await import(`${base}house-cards.js?r=${Date.now()}`);
    if (!customElements.get(CARD)) throw new Error("a kártyacsomag hiányos");
  };
  // várakozás a következő próbáig; ha közben visszajön a hálózat, azonnal
  const untilRetry = (ms) => new Promise((r) => {
    const go = () => { clearTimeout(t); removeEventListener("online", go); r(); };
    const t = setTimeout(go, ms);
    addEventListener("online", go);
  });
  // a kiszolgáló elérhető, a csomag mégsem indul: egy közös darabja (house-shared-*) ragadt be hibásként, azon csak a lap újratöltése segít.
  // Legfeljebb 10 percenként, hogy egy valódi hibánál ne töltődjön körbe-körbe
  const reloadIfStuck = async () => {
    try {
      const at = +(sessionStorage.getItem("house-loader-reload") || 0);
      if (Date.now() - at < RELOAD_GAP) return;
      const r = await fetch(`${base}house-dashboard.js?v=${VERSION}&r=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      sessionStorage.setItem("house-loader-reload", String(Date.now()));
      location.reload();
    } catch (e) { /* nincs hálózat vagy tárhely: marad az ismételt próbálkozás */ }
  };
  class HouseDashboardLoader extends HTMLElement {
    setConfig(c) { this._config = c; if (this._impl) this._impl.setConfig(c); else this._boot(); }
    set hass(h) { this._hass = h; if (this._impl) this._impl.hass = h; }
    get hass() { return this._hass; }
    set isPanel(v) { this._isPanel = v; if (this._impl) this._impl.isPanel = v; }
    get isPanel() { return this._isPanel; }
    getCardSize() { return 12; }
    connectedCallback() { this.style.display = "block"; this.style.height = "100%"; if (this._config && !this._impl) this._boot(); }
    async _boot() {
      if (this._booting || this._impl) return;
      this._booting = true;
      try {
        for (let wait = RETRY_MIN, n = 1; ; wait = Math.min(wait * 2, RETRY_MAX), n++) {
          try { await Promise.all([loadBundle(), loadCards()]); break; }
          catch (e) {
            console.error(`house-dashboard: a dashboard csomagja nem töltődött be (${n}. próba)`, e);
            this.textContent = "A dashboard még nem töltődött be – magától újrapróbálja.";
            if (this.isConnected && n >= 3) await reloadIfStuck();
            await untilRetry(wait);
            if (!this.isConnected) { return; } // a lapról lekerült elem ne próbálkozzon; visszakerüléskor a connectedCallback indítja
          }
        }
        if (!this.isConnected) return;
        // A csomag már megvan. Hibás inicializáláskor ne töltsük újra az egész lapot.
        for (let attempt = 1; this.isConnected; attempt++) {
          try {
            this.textContent = "";
            const impl = document.createElement("house-dashboard-impl");
            if (this._isPanel != null) impl.isPanel = this._isPanel;
            impl.setConfig(this._config);
            if (this._hass) impl.hass = this._hass;
            this.append(impl);
            this._impl = impl;
            return;
          } catch (error) {
            console.error("house-dashboard: inicializálási hiba", error);
            this.textContent = attempt < 3 ? "A dashboard indítása sikertelen, újrapróbálja." : "A dashboard nem indult el. Frissítsd az oldalt.";
            if (attempt >= 3) return;
            await untilRetry(RETRY_MIN * attempt);
          }
        }
      } finally {
        this._booting = false;
      }
    }
  }
  if (!customElements.get("house-dashboard")) customElements.define("house-dashboard", HouseDashboardLoader);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "house-dashboard"))
    window.customCards.push({ type: "house-dashboard", name: "Ház (main-dashboard)", description: "A ház teljes képernyős dashboardja valós idejű 3D-s házzal" });
})();
