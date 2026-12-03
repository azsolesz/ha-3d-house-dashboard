// A színezett üveg segédfüggvénye (a fejléc, a chipek és a buborékok használják). színezett üveg: a jelzés színe
// halványan az üveg fölött (a sötétség továbbra is a nap állásából jön: --glass-bg)
const tint = (rgb, a, base = "var(--glass-bg)") => `linear-gradient(rgba(${rgb}, ${a}), rgba(${rgb}, ${a})), ${base}`;
export { tint };
