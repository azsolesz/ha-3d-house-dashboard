// A jelölők (szobajelölő, kamerapötty, kuka) helye a képen: a translate a teljes hely – a 3D-ből vetített alaphely (_bx, _by),
// a széthúzás eltolása (markers.js _spreadMarkers: _spreadOffset) és a keret szélre igazítása (dashboard/floors.js: _edgeOffsetX) együtt.
// Saját állapot nélküli segédek (a kameraértesítés és a keret is ezt használja).

// a jelölő helye a képen (px): [x, y]
export const markerXY = (e) => [(e._bx || 0) + (e._spreadOffset?.[0] || 0) + (e._edgeOffsetX || 0), (e._by || 0) + (e._spreadOffset?.[1] || 0)];

// a translate írása (csak változáskor)
export function applyMarkerTranslate(e) {
  const [x, y] = markerXY(e), s = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  if (e._tr !== s) { e._tr = s; e.style.translate = s; }
}
