// A vegyes kazán jelölője a pincelejárónál. A hőfok a vízé, ezért nem része a szobák hőtérképének.
import { E } from "../common/model/entities.js";

// A modell pince_lepcso elemének közepe, az udvar szintje fölött (méterben).
const stairs = [-5.88, -0.5, 3.925];

export function boilerLabel(states) {
  if (states[E.heatingMixedActive]?.state !== "on") return null;
  const raw = states[E.mixedStoveTemp]?.state;
  if (states[E.heatingBoilerProbeValid]?.state !== "on" || !raw?.trim() || !Number.isFinite(Number(raw))) return "Nincs adat";
  return Math.round(Number(raw)) + " °C";
}

export class BoilerMarker {
  /** @param {{openHeating: () => void, register: (el: HTMLElement|null) => void}} host */
  constructor(host) { this._host = host; }

  build(overlay, pin, floor, markerY) {
    this._button = null;
    if (floor === "szuterin") return;
    const button = /** @type {any} */ (document.createElement("button"));
    button.type = "button";
    button.className = "mk boiler";
    button.innerHTML = '<ha-icon icon="mdi:pine-tree-fire"></ha-icon><span class="tmp"></span>';
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      this._host.openHeating();
    });
    const outside = floor === "kulso";
    // A lejáró gödre a hátsó fal mögött van. A szinteken a többi szoba magasságában jelöljük.
    const at = outside ? stairs : [stairs[0], markerY, stairs[2]];
    pin(button, outside ? { at, n: [-0.71, 0.71], fmin: 0.2 } : { at });
    this._button = button;
    this._overlay = overlay;
  }

  // A rejtett jelölő ne tolja el a többit. A visszatéréskor a már létező gombot tesszük vissza.
  render(states) {
    const button = this._button;
    if (!button) return false;
    const text = boilerLabel(states);
    if (text === null) {
      if (!button.parentNode) return false;
      this._host.register(null);
      button.remove();
      return true;
    }
    const label = button.querySelector(".tmp");
    if (button.parentNode && label.textContent === text) return false;
    label.textContent = text;
    button.setAttribute("aria-label", "Vegyes kazán · " + text + " · Fűtés megnyitása");
    if (!button.parentNode) {
      this._overlay.appendChild(button);
      this._host.register(button);
    }
    return true;
  }
}
