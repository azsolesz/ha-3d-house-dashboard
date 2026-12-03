// house-loader – a main-dashboard (<house-dashboard>) kis betöltője. Lovelace-erőforrás: minden dashboardon betöltődik, de a dashboard
// kódját (house-dashboard.js: keret, 3D-s ház, three.js) csak akkor tölti le, amikor az elem először létrejön. Addig az elem üres; utána a
// valódi keretet (house-dashboard-impl) gyermekként hozza létre, és továbbadja neki a beállítást és a hass-t. A saját kártyák
// (house-cards.js) külön erőforrás; a keret megvárja őket.
(() => {
  const VERSION = "__VER__";
  const src = document.currentScript && /** @type {HTMLScriptElement} */ (document.currentScript).src;
  const base = src ? src.replace(/[^/]*(\?.*)?$/, "") : "/local/house/";
  let loading = null;
  const load = () => (loading ||= import(`${base}house-dashboard.js?v=${VERSION}`));
  class HouseDashboardLoader extends HTMLElement {
    setConfig(c) { this._config = c; if (this._impl) this._impl.setConfig(c); else this._boot(); }
    set hass(h) { this._hass = h; if (this._impl) this._impl.hass = h; }
    get hass() { return this._hass; }
    set isPanel(v) { this._isPanel = v; if (this._impl) this._impl.isPanel = v; }
    get isPanel() { return this._isPanel; }
    getCardSize() { return 12; }
    connectedCallback() { this.style.display = "block"; this.style.height = "100%"; }
    async _boot() {
      if (this._booting) return;
      this._booting = true;
      try { await Promise.all([load(), customElements.whenDefined("house-weather-card")]); }
      catch (e) { console.error("house-dashboard: a dashboard csomagja nem töltődött be", e); this.textContent = "A dashboard nem töltődött be (részletek a böngésző konzolján)."; return; }
      const impl = document.createElement("house-dashboard-impl");
      if (this._isPanel != null) impl.isPanel = this._isPanel;
      impl.setConfig(this._config);
      if (this._hass) impl.hass = this._hass;
      this.append(impl);
      this._impl = impl;
    }
  }
  if (!customElements.get("house-dashboard")) customElements.define("house-dashboard", HouseDashboardLoader);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "house-dashboard"))
    window.customCards.push({ type: "house-dashboard", name: "Ház (main-dashboard)", description: "A ház teljes képernyős dashboardja valós idejű 3D-s házzal" });
})();
