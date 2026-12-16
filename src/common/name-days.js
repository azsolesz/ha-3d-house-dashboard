// Magyar névnapok – másolat a dashboard forrásából (../dashboard/haz-nappali.js: NU_NEVNAP, nuNevnap), hogy a szobapanel önálló
// fájl maradjon (a fő bundle-től független). Forrás: github.com/davidfegyver/nevnapok-json – OSZK MEK. hónaponként egy sor, a
// napok „|”-lal elválasztva. Szökőévben febr. 24. a szökőnap, a 24–28-i nevek egy nappal később vannak.
export const NAME_DAYS = [
  "Fruzsina|Ábel|Benjámin, Genovéva|Leona, Titusz|Simon|Boldizsár|Attila, Ramóna|Gyöngyvér|Marcell|Melánia|Ágota|Ernő|Veronika|Bódog|Loránd, Lóránt|Gusztáv|Antal, Antónia|Piroska|Márió, Sára|Fábián, Sebestyén|Ágnes|Artúr, Vince|Rajmund, Zelma|Timót|Pál|Paula, Vanda|Angelika|Karola, Károly|Adél|Gerda, Martina|Marcella",
  "Ignác|Aida, Karolina|Balázs|Csenge, Ráhel|Ágota, Ingrid|Dóra, Dorottya|Rómeó, Tódor|Aranka|Abigél, Alex|Elvira|Bertold, Marietta|Lídia, Lívia|Ella, Linda|Bálint, Valentin|Georgina, Kolos|Julianna, Lilla|Donát|Bernadett|Zsuzsanna|Aladár, Álmos|Eleonóra|Gerzson|Alfréd|Mátyás|Géza|Edina|Ákos, Bátor|Elemér",
  "Albin|Lujza|Kornélia|Kázmér|Adorján, Adrián|Inez, Leonóra|Tamás|Zoltán|Fanni, Franciska|Ildikó|Szilárd|Gergely|Ajtony, Krisztián|Matild|Kristóf|Henrietta|Gertrúd, Patrik|Ede, Sándor|Bánk, József|Klaudia|Benedek|Beáta, Izolda|Emőke|Gábor, Karina|Irén, Írisz|Emánuel|Hajnalka|Gedeon, Johanna|Auguszta|Zalán|Árpád",
  "Hugó|Áron|Buda, Richárd|Izidor|Vince|Bíborka, Vilmos|Herman|Dénes|Erhard|Zsolt|Leó, Szaniszló|Gyula|Ida|Tibor|Anasztázia, Tas|Csongor|Rudolf|Andrea, Ilma|Emma|Tivadar|Konrád|Csilla, Noémi|Béla|György|Márk|Ervin|Zita|Valéria|Péter|Katalin, Kitti",
  "Fülöp, Jakab|Zsigmond|Irma, Tímea|Flórián, Mónika|Györgyi|Frida, Ivett|Gizella|Mihály|Gergely|Ármin, Pálma|Ferenc|Pongrác|Imola, Szervác|Bonifác|Szonja, Zsófia|Botond, Mózes|Paszkál|Alexandra, Erik|Ivó, Milán|Bernát, Felícia|Konstantin|Júlia, Rita|Dezső|Eliza, Eszter|Orbán|Evelin, Fülöp|Hella|Csanád, Emil|Magdolna|Janka, Zsanett|Angéla, Petronella",
  "Tünde|Anita, Kármen|Klotild|Bulcsú|Fatime|Cintia, Norbert|Róbert|Medárd|Félix|Gréta, Margit|Barnabás|Villő|Anett, Antal|Vazul|Jolán, Vid|Jusztin|Alida, Laura|Arnold, Levente|Gyárfás|Rafael|Alajos, Leila|Paulina|Zoltán|Iván|Vilmos|János, Pál|László|Irén, Levente|Pál, Péter|Pál",
  "Annamária, Tihamér|Ottó|Kornél, Soma|Ulrik|Emese, Sarolta|Csaba|Apollónia|Ellák|Lukrécia|Amália|Lili, Nóra|Dalma, Izabella|Jenő|Örs, Stella|Henrik, Roland|Valter|Elek, Endre|Frigyes|Emília|Illés|Dániel, Daniella|Magdolna|Lenke|Kincső, Kinga|Jakab, Kristóf|Anikó, Anna|Liliána, Olga|Szabolcs|Flóra, Márta|Judit, Xénia|Oszkár",
  "Boglárka|Lehel|Hermina|Dominika, Domonkos|Krisztina|Berta, Bettina|Ibolya|László|Emőd|Lőrinc|Tiborc, Zsuzsanna|Klára|Ipoly|Marcell|Mária|Ábrahám|Jácint|Ilona|Huba|István|Hajna, Sámuel|Menyhért, Mirjam|Bence|Bertalan|Lajos, Patrícia|Izsó|Gáspár|Ágoston|Beatrix, Erna|Rózsa|Bella, Erika",
  "Egon, Egyed|Dorina, Rebeka|Hilda|Rozália|Lőrinc, Viktor|Zakariás|Regina|Adrienn, Mária|Ádám|Hunor, Nikolett|Teodóra|Mária|Kornél|Roxána, Szeréna|Enikő, Melitta|Edit|Zsófia|Diána|Vilhelmina|Friderika|Máté, Mirella|Móric|Tekla|Gellért, Mercédesz|Eufrozina, Kende|Jusztina|Adalbert|Vencel|Mihály|Jeromos",
  "Malvin|Petra|Helga|Ferenc|Aurél|Brúnó, Renáta|Amália|Koppány|Dénes|Gedeon|Brigitta|Miksa|Ede, Kálmán|Helén|Teréz|Gál|Hedvig|Lukács|Nándor|Vendel|Orsolya|Előd|Gyöngyi|Salamon|Bianka, Blanka|Dömötör|Szabina|Simon, Szimonetta|Nárcisz|Alfonz|Farkas",
  "Marianna|Achilles|Győző|Károly|Imre|Lénárd|Rezső|Zsombor|Tivadar|Réka|Márton|Jónás, Renátó|Szilvia|Aliz|Adalbert, Lipót|Ödön|Gergő, Hortenzia|Jenő|Erzsébet|Jolán|Olivér|Cecília|Kelemen|Emma|Katalin|Virág|Virgil|Stefánia|Taksony|Andor, András",
  "Elza|Melinda, Vivien|Ferenc, Olívia|Barbara, Borbála|Vilma|Miklós|Ambrus|Mária|Natália|Judit|Árpád|Gabriella|Luca, Otília|Szilárda|Valér|Aletta, Etelka|Lázár, Olimpia|Auguszta|Viola|Teofil|Tamás|Zénó|Viktória|Ádám, Éva|Eugénia|István|János|Kamilla|Tamara, Tamás|Dávid|Szilveszter",
].map((s) => s.split("|"));
/** @param {Date} d @returns {string} */
export const nameDayOf = (d) => {
  let m = d.getMonth(), n = d.getDate();
  const y = d.getFullYear(), leapYear = m === 1 && (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
  if (leapYear && n === 24) return "";
  if (leapYear && n > 24) n -= 1;
  return NAME_DAYS[m][n - 1] || "";
};
