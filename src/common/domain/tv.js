// common/domain/tv.js – a TV-k: alkalmazások, indítás, a képernyő vetítése.
import { E } from "../model/entities.js";

// ---- TV-k: a futó alkalmazás a renderkép TV-képernyőjén ----
// A TV-k (samsungtv) csak be/ki és hangerő adatot adnak; a TV boxok (androidtv_remote) az éppen futó alkalmazást (app_id) is.
// q: a képernyő négy sarka a képen (%; bal felső, jobb felső, jobb alsó, bal alsó) – a ház-JSON „<tv>_kepernyo” eleméből a
// földszinti kamerával vetítve (a renderelt képernyőfényre pixelpontosan illeszkedik). room: a szoba maszkja (ebben dereng a márkaszín).
// uni: a TV + box közös entitása (universal, be = a TV ébresztése – a boxot a TV CEC-en kelti –, ki = csak a TV); remote: a box távirányítója (TV-ablak).
// mozi / mozi_script: a mozi mód állapota és be/ki váltó szkriptje (a TV-ablakban gomb; csak a nappaliban).
// mask: a képernyő ténylegesen látszó része (a fényrétegből, ≥ 225 fényesség) – ami előtte van (pl. a hálószobai szekrény sarka),
// azt nem takarja el. on: a TV be van-e kapcsolva (ugyanaz, mint a képernyő fényrétegéé). Beállítás: tvs: [...] felülírja, tvs: false = ki.
export const TV_DEF = [
  { tv: E.tvLiving, box: "media_player.nappali_tv_4", uni: "media_player.nappali_tv_3", remote: "remote.nappali_remote",
    mozi: "input_boolean.house_flag_3", mozi_script: "script.house_script", on: E.tvLivingOn, floor: "foldszint", room: "tv_nappali_feny", mask: "mask.tv_nappali",
    q: [[45, 45], [55, 45], [55, 52], [45, 52]] },
  { tv: E.tvHall, box: "media_player.haloszoba_tv_3", uni: "media_player.haloszoba_tv_2", remote: "remote.haloszoba_remote", on: E.tvHallOn, floor: "foldszint", room: "foldszint_33", mask: "mask.tv_haloszoba",
    q: [[45, 45], [55, 45], [55, 52], [45, 52]] },
];
// alkalmazások: név, logó (l: www/render/logos/<l>.svg – eredeti márkalogók) vagy MDI-ikon (i), márkaszín (r,g,b). Ismeretlen alkalmazás: a csomagnév utolsó tagja, semleges színnel.
export const TV_APPS = {
  "com.netflix.ninja": { n: "Netflix", l: "netflix", c: "229,9,20" },
  "com.google.android.youtube.tv": { n: "YouTube", l: "youtube", c: "255,0,0" },
  "com.google.android.youtube.tvkids": { n: "YouTube Kids", l: "youtube", c: "255,0,0" },
  "com.telekom.onetv.tv": { n: "Magenta TV", l: "magentatv", c: "226,0,116" },
  "com.wbd.stream": { n: "HBO Max", l: "hbomax", c: "0,43,231" },
  "com.hbo.hbonow": { n: "HBO Max", l: "hbomax", c: "0,43,231" },
  "com.disney.disneyplus": { n: "Disney+", l: "disneyplus", c: "17,60,207" },
  "com.amazon.amazonvideo.livingroom": { n: "Prime Video", l: "primevideo", c: "0,168,225" },
  "com.amazon.amazonvideo.livingroom.firetv": { n: "Prime Video", l: "primevideo", c: "0,168,225" },
  "com.skyshowtime.skyshowtime.google": { n: "SkyShowtime", l: "skyshowtime", c: "90,60,240" },
  "com.spotify.tv.android": { n: "Spotify", l: "spotify", c: "30,215,96" },
  "com.google.android.katniss": { n: "Google Asszisztens", l: "googleassistant", c: "66,133,244" },
  "com.google.android.backdrop": { n: "Képernyővédő", i: "mdi:image-filter-hdr", c: "120,150,255", calm: true },
  "com.google.android.tvlauncher": { n: "Kezdőképernyő", i: "mdi:home-outline", c: "180,190,210" },
  "com.google.android.apps.tv.launcherx": { n: "Kezdőképernyő", i: "mdi:home-outline", c: "180,190,210" },
  "com.android.tv.settings": { n: "Beállítások", i: "mdi:cog-outline", c: "180,190,210" },
};
// ha a pontos azonosító nem ismert: névrészlet alapján (más változat / régió, pl. com.skyshowtime.*.androidtv)
/** @type {[RegExp, string][]} */
export const TV_APP_LIKE = [[/netflix/, "com.netflix.ninja"], [/youtube/, "com.google.android.youtube.tv"], [/amazon|primevideo/, "com.amazon.amazonvideo.livingroom"],
  [/skyshowtime/, "com.skyshowtime.skyshowtime.google"], [/hbo|wbd|\.max\b/, "com.wbd.stream"], [/disney/, "com.disney.disneyplus"],
  [/onetv|magenta|telekom/, "com.telekom.onetv.tv"], [/spotify/, "com.spotify.tv.android"], [/launcher/, "com.google.android.tvlauncher"]];
export const tvApp = (id) => !id ? null : TV_APPS[id] || TV_APPS[TV_APP_LIKE.find(([re]) => re.test(id))?.[1]]
  || { n: id.split(".").pop().replace(/^\w/, (m) => m.toUpperCase()), i: "mdi:television-play", c: "170,180,200" };
// a TV-ablak alkalmazásgombjai: csomagnév → indító link (ebben a sorrendben). A Telekom box a market://launch linket elutasítja,
// a https / saját sémájú deep link működik; a Magenta TV a box kezdőképernyője (HOME gomb). A SkyShowtime-nak
// csak a /deeplink címe indul, a főoldaláé nem. (élesben kipróbálva, SkyShowtime is)
export const TV_LAUNCH = [["com.telekom.onetv.tv", "HOME"], ["com.netflix.ninja", "https://www.netflix.com/title"],
  ["com.google.android.youtube.tv", "https://www.youtube.com"], ["com.wbd.stream", "https://play.hbomax.com"],
  ["com.disney.disneyplus", "https://www.disneyplus.com"], ["com.amazon.amazonvideo.livingroom", "https://app.primevideo.com"],
  ["com.spotify.tv.android", "spotify:home"], ["com.skyshowtime.skyshowtime.google", "https://www.skyshowtime.com/deeplink"]];
// téglalap (w × h) → négyszög (a kép képpontjaiban) CSS matrix3d-je (Heckbert: egységnégyzet → négyszög)
export const quadMatrix3d = (w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) => {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].map((v) => +v.toFixed(8)).join(",")})`;
};
