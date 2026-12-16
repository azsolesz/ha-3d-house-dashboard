// =====================================================================================================================
// common/ha/actions.js – a kártyaműveletek (a HA tap_action formátuma) végrehajtása
// =====================================================================================================================
import { moreInfo, navigate, fireDomAction } from "./events.js";
import { callService, serviceFailText } from "./calls.js";

/** @typedef {import("./types.js").HassApi} HassApi */
/** @typedef {import("./types.js").CardAction} CardAction */

// Támogatott: none, more-info, toggle, navigate, url, perform-action (és a régi call-service / service / service_data),
// fire-dom-event (browser_mod). Ismeretlen művelet (pl. assist): more-info, ha van entitás. Visszatérés: történt-e valami.
// onError(szöveg) – a sikertelen szolgáltatáshívás visszajelzése (pl. a keret buborékja); a hívás a közös callService-en át megy
/**
 * @param {EventTarget} node @param {HassApi | null | undefined} hass @param {CardAction | null | undefined} a @param {string} [entity]
 * @param {(text: string) => void} [onError]
 * @returns {boolean}
 */
export function handleAction(node, hass, a, entity, onError) {
  if (!a || !a.action || a.action === "none") return false;
  if (a.confirmation && !window.confirm(a.confirmation.text || "Biztosan?")) return false;
  const ent = a.entity || entity;
  /** @param {{ entity_id?: unknown }} data @param {string} [what] */
  const failed = (data, what) => (onError ? () => onError(serviceFailText(hass, data, what)) : undefined);
  switch (a.action) {
    case "fire-dom-event": fireDomAction(node, a); return true;
    case "navigate": navigate(a.navigation_path, !!a.navigation_replace); return true;
    case "url": if (a.url_path) window.open(a.url_path, "_blank", "noopener"); return true;
    case "toggle": if (ent) callService(hass, "homeassistant", "toggle", { entity_id: ent }, undefined, failed({ entity_id: ent })); return !!ent;
    case "more-info": moreInfo(node, ent); return !!ent;
    case "perform-action":
    case "call-service": {
      const [d, s] = String(a.perform_action || a.service || "").split(".");
      if (!d || !s || !hass) return false;
      // a target a 4. paraméter (a régi kód a data-ba olvasztotta – az is működik, de a HA ezt a formát tekinti mérvadónak)
      const data = { ...(a.data || a.service_data || {}) };
      callService(hass, d, s, data, a.target, failed(a.target?.entity_id ? a.target : data));
      return true;
    }
    default: moreInfo(node, ent); return !!ent;
  }
}
