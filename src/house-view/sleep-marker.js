// Csak a szobajelölő változik. A gyerekszoba nevét és entitását a helyi konfiguráció adja.
const roomSleep = new Map([
  ["haloszoba", "binary_sensor.house_state"],
  ["vendegszoba_1", "binary_sensor.vendegszoba_1_state"],
  ["vendegszoba_2", "binary_sensor.vendegszoba_2_state"],
  ["dolgozoszoba", "binary_sensor.dolgozoszoba_state"],
]);

export function sleepMarker(room, child, states) {
  const kid = room.id === "gyerekszoba";
  const entity = kid ? child?.entity : roomSleep.get(room.id);
  if (!entity) return null;
  const state = states[entity]?.state;
  const asleep = state === "on";
  const label = kid && child.name ? child.name + " alszik" : room.name + " · feltételezett alvás";
  // alváskor minden szobán ugyanaz a hold; ébren a gyerekszoba a babaarcot mutatja
  let icon = room.icon;
  if (asleep) icon = "mdi:power-sleep";
  else if (kid && state === "off") icon = "mdi:baby-face";
  return { asleep, icon, label: asleep ? label : room.name };
}
