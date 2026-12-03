// common/core/card.js – a saját kártyák közös alapja. Függés nélkül. Amit ad: időzítő, képkocka és méretfigyelő, amit a kártya leválása
// magától töröl (a méretfigyelő újracsatoláskor újra figyel – a HA a kártyákat ablaknyitáskor / nézetváltáskor leveszi és visszateszi),
// és egy olcsó „változott-e” vizsgálat a figyelt entitásokra. Ha a kártya saját connectedCallback / disconnectedCallback-et ír, hívja a
// super-t is.
export class HouseCard extends HTMLElement {
  // késleltetett hívás; a leválás törli (ami a leválás után is kell – pl. egy elküldendő beállítás –, az sima setTimeout maradjon)
  later(fn, ms) {
    const t = setTimeout(() => { this._hcTimers.delete(t); fn(); }, ms);
    (this._hcTimers ||= new Set()).add(t);
    return t;
  }
  cancel(t) { clearTimeout(t); this._hcTimers?.delete(t); }

  // a következő képkockán; a leválás törli
  frame(fn) {
    const r = requestAnimationFrame(() => { this._hcFrames.delete(r); fn(); });
    (this._hcFrames ||= new Set()).add(r);
    return r;
  }

  // méretfigyelő egy elemre (kulcsonként egy: új elemnél a régit elengedi); leváláskor szünetel, visszacsatoláskor újra figyel
  observeResize(key, el, fn) {
    const m = (this._hcRO ||= new Map()), old = m.get(key);
    old?.ro.disconnect();
    const ro = new ResizeObserver(fn);
    if (this.isConnected) ro.observe(el);
    m.set(key, { ro, el });
    return ro;
  }

  // változott-e a felsorolt entitások állapot-objektuma (a HA csak változáskor ad újat) vagy az extra kulcs (pl. a perc) az előző hívás óta
  statesChanged(h, ids, extra = "") {
    const sig = ids.map((e) => h?.states?.[e]), prev = this._hcSig;
    this._hcSig = sig;
    const ex = this._hcExtra;
    this._hcExtra = extra;
    return !prev || ex !== extra || prev.length !== sig.length || sig.some((s, i) => s !== prev[i]);
  }

  // újrarajzolás kívülről (pl. a keret elrendezés-váltásakor: dashboard/layout.js) – a kártya saját _render-e, ha van
  refresh() { /** @type {any} */ (this)._render?.(); }

  connectedCallback() { for (const { ro, el } of this._hcRO?.values() || []) if (el.isConnected) ro.observe(el); }

  disconnectedCallback() {
    for (const t of this._hcTimers || []) clearTimeout(t);
    this._hcTimers?.clear();
    for (const r of this._hcFrames || []) cancelAnimationFrame(r);
    this._hcFrames?.clear();
    for (const { ro } of this._hcRO?.values() || []) ro.disconnect();
  }
}
