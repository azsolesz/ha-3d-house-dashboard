// common/domain/shopping.js – a bevásárlólista tiszta felismerése:
// a termék kulcsa, a mennyiség a névben („Kenyér ×2”, „2 kenyér”), a bolti csoport (kulcsszavak, javítás). DOM és HA nélkül.
// Fogyasztói: cards/shopping-card.js (megjelenítés), common/shopping-list.js (a lista állapota).

/** a termék kulcsa: kisbetű, ékezet és fölös szóköz nélkül (az egyezés és a gyakoriság ezen gyűlik) @param {unknown} s */
export const itemKey = (s) => String(s || "").trim().toLocaleLowerCase("hu").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
/** @param {unknown} s */
export const capitalizeItem = (s) => { const t = String(s || "").trim().replace(/\s+/g, " "); return t.charAt(0).toLocaleUpperCase("hu") + t.slice(1); };

// mennyiség a névben. „Kenyér ×2” / „Kenyér x 2” / „2× kenyér” / „2x kenyér” / „2 db kenyér” / „2 kenyér” → { name: "Kenyér", qty: 2 }.
// Mértékegység után nem mennyiség (a „100 g sajt” neve marad); a „Pelenka 4-es” sem az (kötőjel). qty: 1–99.
const UNIT = /^(g|dkg|dag|kg|l|dl|cl|ml|cm|m|csomag|doboz|üveg|zacskó)\b/i;
/** @param {unknown} s @returns {{ name: string, qty: number }} */
export function parseItem(s) {
  let t = String(s || "").trim().replace(/\s+/g, " "), q = 1;
  /** @type {RegExpMatchArray|null} */
  let m;
  if ((m = t.match(/^(.*\S)(?:\s*×|\s+x)\s*(\d{1,2})$/i))) { t = m[1]; q = +m[2]; }
  else if ((m = t.match(/^(\d{1,2})\s*(?:×|x|db\.?)?\s+(\S.*)$/i)) && !UNIT.test(m[2])) { q = +m[1]; t = m[2]; }
  else if ((m = t.match(/^(.*\D)\s+(\d{1,2})\s*(?:×|x|db\.?)$/i))) { t = m[1]; q = +m[2]; }
  return { name: capitalizeItem(t), qty: Math.min(99, Math.max(1, q || 1)) };
}
/** @param {string} name @param {number} qty */
export const formatItem = (name, qty) => (qty > 1 ? `${name} ×${qty}` : name);
/** a tétel kulcsa a mennyiség nélküli névből @param {unknown} s */
export const baseKey = (s) => itemKey(parseItem(s).name);

// ---- kategóriák -----------------------------------------------------------------------------------------
// CATEGORIES: a megjelenés sorrendje (a bolti útvonal). KEYWORDS: a felismerés sorrendje – az első találat dönt, ezért a konkrétabb előbb
// (fagyasztott borsó → fagyasztott, nem zöldség; Domestos törlőkendő → háztartás, nem baba; Lay's sajtos → nasi, nem tejtermék).
// Kulcsszó: ékezet nélkül, kisbetűvel; a név valamelyik szavának eleje (≥ 5 betűnél a név bármely része); „=szó”: csak a teljes szó.
/** @typedef {{ id: string, n: string, i: string }} Category  csoport: azonosító, név, ikon */
/** @typedef {Category & { o: number }} OrderedCategory  a csoport a bolti sorrendjével (o) */
/** @type {Category[]} */
export const CATEGORIES = [
  { id: "zoldseg", n: "Zöldség, gyümölcs", i: "leaf" }, { id: "pek", n: "Pékáru", i: "chef-hat-minimalistic" },
  { id: "hus", n: "Hús, felvágott", i: "bone" }, { id: "tej", n: "Tejtermék, tojás", i: "fridge" },
  { id: "fagy", n: "Fagyasztott", i: "snowflake" }, { id: "kamra", n: "Kamra, konzerv", i: "box" },
  { id: "nasi", n: "Nasi, édesség", i: "cookie" }, { id: "ital", n: "Italok", i: "bottle" },
  { id: "baba", n: "Baba", i: "hand-heart" }, { id: "haztartas", n: "Háztartás, drogéria", i: "broom" },
  { id: "egyeb", n: "Egyéb", i: "bag" },
];
/** @type {[string, string[]][]} */
const KEYWORDS = /** @type {[string, string][]} */ ([
  ["fagy", "fagyasztott fagyi jegkrem mirelit =jeg jegkocka"],
  ["tej", "joghurt oikos kefir tejberizs puding skyr"], // a tejtermék biztos jelei előre: „Oikos joghurt (kekszes)” ne a nasihoz kerüljön
  ["haztartas", "domestos kukas kukazsak szemetes szemeteszsak ruhaillat illatosito mosogat portalanito =elem elemek mosopor mososzer mosogel oblito =wc toalettpapir papirtorlo zsebkendo szalveta folia " +
    "sutopapir fogkrem fogkefe fogselyem sampon balzsam tusfurdo szappan dezodor spray tisztito szivacs ivopohar pohar izzo gyertya zacsko uzsonnas felmos " +
    "ablaktorlo hypo sidolux =cif =jar vanish ariel lenor persil calgon fertotlenito legfrissito borotva betet tampon"],
  ["baba", "pelenka cumi popsi torlokendo neogranormon tapszer tejital bebi hipp babapiskota babakeksz babaetel pampers huggies fultisztito vattakorong vattapalcika baba pelanka"],
  ["nasi", "chips =lay pringles nasi keksz csoki csokolade kinder dormi gumicukor cukorka nyaloka popcorn nachos perec ropi milka muzliszelet sutemeny torta bonbon haribo oreo 7days"],
  ["ital", "=viz asvanyviz szodaviz icetea jegestea =cola kola pepsi fanta sprite udito =sor =bor pezsgo juice dzsusz szorp =tea teafilter kave itoka innivalo =ital energiaital " +
    "narancsle almale gyumolcsle multivitamin limonade tonic"],
  ["kamra", "konzerv liszt cukor =so olaj ecet teszta spagetti makaroni penne tarhonya rizs majonez ketchup mustar szosz fuszer =bors fokhagymapor paprikapor orolt " +
    "baberlevel oregano bazsalikom kakukkfu fahej nutella lekvar =mez kakao muzli zabpehely pehely leveskocka alaple puree morzsa eleszto sutopor vanilia " +
    "olajbogyo csicseriborso lencse =bab tonhal szardinia pesto passata kuszkusz bulgur gries buzadara =dara mogyorovaj"],
  ["pek", "kenyer kifli zsemle bagett kalacs pogacsa kakaoscsiga croissant tortilla pita toast bukta brios"],
  ["tej", "=tej tejes tejfol tejszin joghurt oikos kefir sajt trapista mozzarella parmezan feta cheddar gouda turo =vaj vajkrem margarin =rama tojas mascarpone gorog"],
  ["hus", "=hus husos daralt csirke pulyka sertes diszno marha borju comb mell karaj tarja oldalas kolbasz virsli szalami sonka felvagott bacon szalonna majkrem pastetom " +
    "=hal halrud lazac cordon rantott fasirt debreceni parizsi hamburger gyros kebab csevap"],
  ["zoldseg", "zoldseg gyumolcs alma banan narancs mandarin citrom =lime szolo korte barack eper malna afonya kivi ananasz dinnye avokado mango grapefruit paprika " +
    "paradicsom uborka krumpli burgonya hagyma fokhagyma repa salata kaposzta brokkoli karfiol cukkini padlizsan gomba csiperke borso retek petrezselyem kapor " +
    "spenot =tok sutotok kukorica zeller gyomber"],
]).map(([id, s]) => /** @type {[string, string[]]} */ ([id, s.split(/\s+/).filter(Boolean)]));
/** @type {Record<string, OrderedCategory>} */
export const CAT_BY_ID = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, { ...c, o: i }]));
/** a termék csoportja: a javítás (overrides: kulcs → azonosító) előbb, utána a kulcsszavak; különben Egyéb
 * @param {unknown} name @param {Record<string, string>} [overrides] @returns {OrderedCategory} */
export function categoryOf(name, overrides = {}) {
  const k = itemKey(name), ov = overrides[k];
  if (ov && CAT_BY_ID[ov]) return CAT_BY_ID[ov];
  const flat = k.replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(), words = flat.split(" ");
  for (const [id, kws] of KEYWORDS) {
    for (const kw of kws) {
      const hit = kw[0] === "=" ? words.includes(kw.slice(1)) : words.some((w) => w.startsWith(kw)) || (kw.length >= 5 && flat.includes(kw));
      if (hit) return CAT_BY_ID[id];
    }
  }
  return CAT_BY_ID.egyeb;
}
