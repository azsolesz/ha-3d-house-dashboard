// PIN-kérő.
import { closeButtonCss } from "../../common/popup-chrome.js";
export const PIN_CSS = `
      /* PIN-kérő: a pin-es oldal (Beállítások) előtt; üveg panel, 3×4-es számbillentyűzet */
      .pin { position: absolute; inset: 0; z-index: 9; display: grid; place-items: center; }
      /* a háttér ugyanaz, mint a browser_mod ablakoké (popup_style: blur(4px) brightness(68%), szín nélkül); külön rétegen (:before), hogy az üveglap a már elmosott képet kapja */
      .pin::before { content: ""; position: absolute; inset: 0; -webkit-backdrop-filter: blur(4px) brightness(68%); backdrop-filter: blur(4px) brightness(68%); animation: pinin .2s ease-out; }
      .pin-b { position: relative; }
      @keyframes pinin { from { opacity: 0; } to { opacity: 1; } }
      .pin-b { width: 320px; box-sizing: border-box; text-align: center;
        -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--line); }
      .pin-h { display: flex; flex-direction: column; align-items: center; gap: 4px;  --mdc-icon-size: 30px; }
      .pin-h ha-icon { color: var(--c-accent); margin-bottom: 4px; }
      .pin-h small { min-height: 18px; }
      .pin-d { display: flex; justify-content: center; gap: 14px; margin: 18px 0 20px; }
      .pin-d i { width: 14px; height: 14px; border-radius: 50%; transition: background .15s, border-color .15s; }
      .pin-d i.f {  background: var(--c-accent); }
      .pin.err .pin-d { animation: pinsh .4s; } .pin.err .pin-d i.f { border-color: var(--c-crit);  background: rgb(var(--d-crit)); }
      @keyframes pinsh { 20%, 60% { transform: translateX(-8px); } 40%, 80% { transform: translateX(8px); } }
      .pin-k { display: grid; grid-template-columns: repeat(3, 72px); justify-content: center; gap: 12px; }
      .pin-k button { width: 72px; height: 72px; border-radius: 50%; font-size: 26px; font-weight: 300;
        --mdc-icon-size: 24px; transition: background .12s, transform .12s; }
      .pin-k button:active { transform: scale(.94); }
      .pin-k button.house_button_6 { font-weight: 500; }
      /* bezáró X jobb fent minden PIN-ablakon (eddig csak a riasztóén) – a felugró ablakok közös gombja (common/popup-chrome.js), 44 px */
      .pin .pin-x { position: absolute; z-index: 1; top: 14px; right: 14px; }
      ${closeButtonCss(".pin .pin-x", { size: "44px" })}
      .pin-k button:disabled { opacity: .3; }
      @media (prefers-reduced-motion: reduce) { .pin::before, .pin.err .pin-d { animation: none; } }`;
