// Égbolt, csapadék, villám, képernyővédő, teljes képernyős rétegek.
export const WEATHER_BG_CSS = `
      /* dinamikus égbolt (<house-sky>, külön modul): a keret alján, minden más mögött */
      .sky { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
      /* csapadék a teljes háttéren: az égbolt fölött, a szintek (a ház nem átlátszó képe) és minden panel alatt */
      .wxbg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; opacity: 0; transition: opacity 1.5s; }
      .wxbg.on { opacity: 1; }
      /* (animációk): csapadék rétegekből (common/precip-layers.js) – egyszer megrajzolt vásznak, csak eltolással mozognak (a videokártyán) fall: egy kör alatt (--tx, --ty)-t csúszik, a tartalma ebben az irányban ismétlődik;.sw: a hó lassú kilengése;.still: csökkentett mozgás */
      .wxl { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity 1.5s; }
      .wxl.on { opacity: 1; }
      .wxl canvas { position: absolute; will-change: transform; }
      .wxl .sw { position: absolute; inset: 0; will-change: transform; animation: wxsway var(--sd) ease-in-out var(--sdl) infinite alternate; }
      .wxl .fall { animation: wxfall var(--d) linear var(--dl) infinite; }
      .wxl.still .fall, .wxl.still .sw { animation: none; }
      @keyframes wxfall { to { transform: translate3d(var(--tx), var(--ty), 0); } }
      @keyframes wxsway { from { transform: translate3d(calc(var(--sa) * -1), 0, 0); } to { transform: translate3d(var(--sa), 0, 0); } }
      @media (prefers-reduced-motion: reduce) { .wxl .fall, .wxl .sw { animation: none; } }
      /* villám a teljes képernyőn: a ház fölött (a.floors után a sorrendben), a panelek alatt – az üvegen át így azok is felvillannak, a szöveg olvasható marad */
      /* a villanás átlátszósága animálódik (a grafikus processzoron), nem a háttérszíne (a teljes képernyő újrafestése képkockánként); a kép azonos */
      .flashbg { position: absolute; inset: 0; z-index: 1; pointer-events: none; background: rgb(220,230,255); opacity: 0; }
      .flashbg.go { animation: nuflash 0.9s ease-out; }
      @keyframes nuflash { 0% { opacity: .28; } 10% { opacity: .04; } 18% { opacity: .22; } 100% { opacity: 0; } }
      /* a tablet képernyővédője alatt (Fully Kiosk, _setSleep) minden animáció áll */
      /* telefonon (keskeny, fit_height) a keret a képernyőhöz rögzül: a kiosk-mode a nézet tetején a rendszersáv (safe-area) magasságát üresen hagyja, alul a nézet margója lógott túl – a háttér fent-lent csonka volt (iPhone 17 Pro Max) */
      /* a teljes képernyőn a kezelőelemek a rendszersávokon kívül maradnak (Dynamic Island, home-sáv; viewport-fit=cover). A méret a.sap-ból is olvasható (_safeArea) */
      .fr.fs { position: fixed; --safe-area-top: env(safe-area-inset-top, 0px); --safe-area-bottom: env(safe-area-inset-bottom, 0px); }
      .sap { position: absolute; left: 0; top: 0; width: env(safe-area-inset-bottom, 0px); height: env(safe-area-inset-top, 0px); visibility: hidden; pointer-events: none; }
      .fr { position: absolute; inset: 0; overflow: hidden; background: radial-gradient(120% 80% at 50% 35%, #172231 0%, #0b1018 60%, #06090d 100%); }
      .floors { position: absolute; inset: 0; z-index: 1; }
      .floors.top { z-index: 6; } /* nyitott 3D-ablak / kameraértesítés: a fejléc és a dokk fölé */
      /* csak kameraértesítésnél (nincs nyitott ablak) a teljes képernyős réteg átengedi a koppintást – a dokk (kapu) és a fejléc gombjai kattinthatók maradnak; nyitott ablaknál marad (üres helyre koppintva bezárja) */
      .floors.top:not(.modal) { pointer-events: none; }
      /* csak személyészlelés-élőképnél (nincs nyitott ablak) a szintek rétege nem emelkedik: a ház az időjárás, a naptár, a chipek, a fejléc és a dokk mögött marad, csak a kamerakép (.camt, --camera-toast-z) kerül eléjük. A kártyák z-indexe azért auto, hogy a kamerakép ne ragadjon a kártya rétegében */
      .floors.top.alert { z-index: auto; }
      .floors.top.alert > house-3d-view { z-index: auto !important; --camera-toast-z: 6; --popup-z: 6; } /* a kézzel nyitott kamera-ablak is elöl (lásd floors.js camOnly); név szerint, mert a „minden gyerek” választó minden váltáskor a teljes ház stílusát újraszámoltatja */
      .floors > * { position: absolute; inset: 0; pointer-events: none; }
      .floors > [hidden] { display: none; }
      /* kijelölt szoba az egyik szinten: a másik szint is sötétedjen, mint a kártyán belüli .dim (45 % fekete ≈ fényerő .55) */
      .floors > * { transition: filter .35s; }
      .floors > .dimmed { filter: brightness(.55); }
      button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }`;
