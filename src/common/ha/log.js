// =====================================================================================================================
// common/ha/log.js – a dashboard konzolüzenetei. Egy üzenet kulcsonként csak egyszer kerül
// a konzolra: a hass percenként 100+ alkalommal érkezik, egy ismétlődő hiba különben elárasztaná.
// =====================================================================================================================

const TAG = "[nappali]";
/** a már kiírt kulcsok (a figyelmeztetéseké és a tájékoztatásoké közös) */
const said = new Set();

/** @param {string} key @param {...unknown} msg */
export const warnOnce = (key, ...msg) => { if (said.has(key)) return; said.add(key); console.warn(TAG, ...msg); };

/** tájékoztató sor, szintén kulcsonként egyszer (pl. az elem-regisztráció névütközése – nem hiba) */
/** @param {string} key @param {...unknown} msg */
export const infoOnce = (key, ...msg) => { if (said.has(key)) return; said.add(key); console.info(TAG, ...msg); };
