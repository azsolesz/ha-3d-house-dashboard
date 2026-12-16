// common/data.js – gyűjtő. A tartalom a témája szerinti modulban van; ez a fájl mindent továbbad, így a régi importok
// változatlanul működnek. Új kód közvetlenül a témamodulból importáljon:
//   core/format.js      escapeHtml, ymd, ymdDate, mmdd, hhmm (+ agoText, hm, hmPad)
//   model/house.js      FLOORS, ROOMS, CAMS, rétegek (lightLayer …), CENTRAL, CLIMATE_HEATING_STATES, kuka, légáram
//   domain/vacuum.js    a robotporszívó vetítése, szobái, állapotszövegei
//   domain/tv.js        TV-k, alkalmazások, a képernyő vetítése
//   domain/camera-log.js a kameranapló logikája
//   domain/plate.js     a leolvasott rendszám szövege, a saját autó
//   domain/cameras.js   kameranevek, élőkép, PTZ, méretarány, „mit lát”
export * from "./core/format.js";
export * from "./model/house.js";
export * from "./domain/vacuum.js";
export * from "./domain/tv.js";
export * from "./domain/camera-log.js";
export * from "./domain/plate.js";
export * from "./domain/cameras.js";
