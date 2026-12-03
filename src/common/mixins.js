// Egy osztály metódusai több fájlban: minden rész egy „mixin” osztály a hozzá tartozó metódusokkal, a fő osztály ezeket fűzi a saját
// prototípusára (getterekkel, setterekkel együtt). A mixin metódusai nem hívhatnak super-t.
export function applyMixins(target, ...mixins) {
  for (const m of mixins) for (const key of Object.getOwnPropertyNames(m.prototype)) {
    if (key === "constructor") continue;
    Object.defineProperty(target.prototype, key, Object.getOwnPropertyDescriptor(m.prototype, key));
  }
  return target;
}
