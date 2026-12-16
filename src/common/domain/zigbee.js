// Közös eszközlista a hálózati nézet és az állapotjelentés számára.
/** @typedef {{id:string, name_by_user?:string, name?:string, via_device_id?:string, identifiers?:string[][]}} Device */
/** @typedef {{entities?:Record<string,{device_id?:string, entity_id:string}>, devices?:Record<string,Device>}} Registry */
/** @param {import("../core/state.js").Hass & Registry} h @param {string} bridge */
export function zigbeeDevices(h, bridge) {
  const ents = Object.values(h.entities || {}), bridgeDev = h.entities?.[bridge]?.device_id;
  /** @type {Record<string, string[]>} */
  const byDev = {};
  for (const e of ents) if (e.device_id) (byDev[e.device_id] ||= []).push(e.entity_id);
  return Object.values(h.devices || {})
    .filter((d) => d.id !== bridgeDev && ((bridgeDev && d.via_device_id === bridgeDev) || (d.identifiers || []).some((i) => String(i[1]).startsWith("zigbee2mqtt_0x"))))
    .map((d) => {
      const es = byDev[d.id] || [];
      // av: az elérhetőség jelzője – a Z2M elérhetőségnél az eszköz minden entitása egyszerre lesz unavailable, egy elég
      const lqi = es.find((e) => e.endsWith("_linkquality"));
      return { name: d.name_by_user || d.name || d.id, av: lqi && h.states[lqi] ? lqi : es.find((e) => h.states[e]), lqi, seen: es.find((e) => e.endsWith("_last_seen")) };
    }).filter((d) => d.av !== undefined);
}
