// env-globals.d.ts – a futási környezet ablakmezői, amelyeket szigorúan ellenőrzött fájl is olvas. A strict.json
// is beveszi, ezért itt nincs „any”. (A HA és a browser_mod mezői: ha-globals.d.ts; a többi, lazább mező: globals.d.ts.)
interface Window {
  // Fully Kiosk (a falitablet böngészője) – a felületéből ennyit használunk; a jelenléte jelzi a falitabletet
  fully?: { stopScreensaver?: () => void; turnScreenOn?: () => void };
  houseNoErrorReport?: boolean; // a tesztoldal: nincs hibajelzés a HA-ba (common/error-report.js)
}
