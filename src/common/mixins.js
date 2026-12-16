// Egy osztály metódusai több fájlban: minden rész egy „mixin” osztály a hozzá tartozó metódusokkal,
// a fő osztály ezeket fűzi a saját prototípusára (getterekkel, setterekkel együtt). A mixin metódusai nem hívhatnak super-t.
/** @template {{ prototype: object }} T @param {T} target @param {...{ prototype: object }} mixins @returns {T} */
export function applyMixins(target, ...mixins) {
  for (const m of mixins) for (const key of Object.getOwnPropertyNames(m.prototype)) {
    if (key === "constructor") continue;
    const d = Object.getOwnPropertyDescriptor(m.prototype, key); // saját névhez mindig van leíró
    if (d) Object.defineProperty(target.prototype, key, d);
  }
  return target;
}
