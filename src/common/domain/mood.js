// common/domain/mood.js – a fali kapcsolók esti fényének módjai. Függés nélkül. Használja: a ház szobaablakának lámpacsempéje
// (house-view/lights.js) és a szobapanel lámpasora (room-panel). Mindkettő a közös lenyíló listát nyitja (common/menu.js: openMenu) ezekkel
// a sorokkal, és a választást a saját, hibakezelő szolgáltatáshívásával küldi el. A Sonoff-integráció a módot a light.turn_on effect
// mezőjével kapja, és a mód elküldése után MINDIG be is kapcsolja a fényt – kikapcsolt fénynek előre módot adni nem lehet. A mostani módot
// (effect) a fény csak égve mutatja, és csak azután, hogy egyszer a HA-ból kapott módot.

// a módjainak magyar neve; ami nincs benne (más eszköz, új firmware), az eredeti néven jelenik meg
export const MOOD_EFFECT_LABELS = {
  "Night Light": "Éjszakai fény", Party: "Buli", Leisure: "Pihenés", Color: "Színes", Childhood: "Gyerekkor",
  Wiper: "Söprés", Fairy: "Tündér", Starburst: "Csillagszóró", "DIY 1": "Saját 1", "DIY 2": "Saját 2",
};
export const MOOD_OFF = "off"; // a lista első sora: „Ki”

export const moodEffectLabel = (effect) => MOOD_EFFECT_LABELS[effect] || String(effect);

// választható-e a módja: van módlistája, és elérhető
export const moodHasEffects = (s) => !!s && s.state !== "unavailable" && Array.isArray(s.attributes?.effect_list) && s.attributes.effect_list.length > 0;

// a mostani mód (az effect_list egyik eleme) – csak égő fénynél, és csak ha a fény tudja; különben null
export const moodEffect = (s) => {
  const e = s?.state === "on" ? s.attributes?.effect : null;
  return e && s.attributes.effect_list?.includes(e) ? e : null;
};

// a lenyíló lista sorai ([érték, felirat]) és a kijelölt érték: kikapcsolt fénynél a „Ki”, égőnél a mostani mód (ha ismert)
export const moodMenu = (s) => ({
  opts: [[MOOD_OFF, "Ki"], ...(s?.attributes?.effect_list || []).map((e) => [e, moodEffectLabel(e)])],
  cur: s?.state === "on" ? moodEffect(s) : MOOD_OFF,
});

// a választás szolgáltatáshívása: [tartomány, szolgáltatás, adat]
/** @param {string} entity @param {string} value @returns {[string, string, object]} */
export const moodCall = (entity, value) => value === MOOD_OFF
  ? ["light", "turn_off", { entity_id: entity }]
  : ["light", "turn_on", { entity_id: entity, effect: value }];
