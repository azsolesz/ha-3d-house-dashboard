// TV-ablak, mozgó redőny, csempe-magasság, koppintás-hullám pozíciók.
export const SHELL_TV_POPUP_CSS = `
        /* TV-ablak: alkalmazás logója, hangerősáv, távirányító, alkalmazásgombok (az állapotszín: --vr / --vc) */
        .pop .rp-ico.tvl { cursor: default; }
        .pop .rp-ico.tvl img { width: 74%; height: 74%; object-fit: contain; }
        .pop .tvvol { overflow: hidden; }
        .pop .tvvol i { display: block; height: 100%; background: var(--vc); transition: width .3s; }
        .pop .tvrc { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--btn-gap); }
        /* mozgó redőny – a menetirány gombja kiemelt, a nyila az irányába úszik */
        .pop .rp-btn.mvu ha-icon { animation: nuArU 1.1s ease-in-out infinite; }
        .pop .rp-btn.mvd ha-icon { animation: nuArD 1.1s ease-in-out infinite; }
        @keyframes nuArU { 0%, 100% { transform: translateY(3px); opacity: .45; } 50% { transform: translateY(-3px); opacity: 1; } }
        @keyframes nuArD { 0%, 100% { transform: translateY(-3px); opacity: .45; } 50% { transform: translateY(3px); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .pop .rp-btn.mvu ha-icon, .pop .rp-btn.mvd ha-icon { animation: none; } }
        .pop .tvap { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));  gap: 12px 10px; }
        .pop .tvap button { display: flex; flex-direction: column; align-items: center; min-width: 0; padding: 0; border: 0; background: none;
          color: var(--txt-2); font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform var(--press-t) ease-out; }
        .pop .tvap button:active { transform: scale(var(--press-scale)); }
        .pop .tvap button:disabled { opacity: .35; pointer-events: none; }
        .pop .tvap .lgo { width: 100%; aspect-ratio: 16 / 10; box-sizing: border-box; border-radius: var(--r-inner); background: #fff; display: grid; place-items: center;
          border: 2px solid transparent; --mdc-icon-size: 22px; color: #555; }
        .pop .tvap img { width: 80%; height: 64%; object-fit: contain; }
        /* a csempék nem voltak egyforma magasak (Magenta, Netflix … ~108 px, Disney+, Prime ~85 px): az aspect-ratio csak „ajánlott” arány, a min-height: auto miatt a logó-SVG saját mérete megnyújtotta a cellát. A logó kikerül a méretezésből (abszolút a doboz közepén, ugyanakkora: 80 % × 64 %), így a doboz mindig 16:10 */
        .pop .tvap .lgo { position: relative; min-height: 0; overflow: hidden; }
        .pop .tvap .lgo img { position: absolute; inset: 0; margin: auto; }
        /* a koppintás-hullámhoz (TAP_FX_SELECTOR) pozicionált gombok; a hullám a gomb sarkát követi */
        .pop .tvap button, .pop .tvmz, .pop .lgbar button { position: relative; }
        .pop .tvap button { border-radius: var(--r-inner); }
        .pop .tvap button > span:last-child { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pop .tvap button.house_button_25 { color: #fff; }
        .pop .tvap button.house_button_25 .lgo {  border-color: rgb(var(--vr)); box-shadow: 0 0 0 2px rgba(var(--vr), .35); }
        .pop .tvmz { width: 100%; margin-top: 12px; display: flex; align-items: center; box-sizing: border-box;
          color: #fff; font: inherit; text-align: left;
          cursor: pointer; --mdc-icon-size: 22px; -webkit-tap-highlight-color: transparent; transition: transform var(--press-t) ease-out, background .2s;  padding: 12px 14px; gap: 12px; border: 0; border-radius: var(--d-r-block); background: var(--d-surface); }
        .pop .tvmz ha-icon { flex: none; }
        .pop .tvmz span { display: flex; flex-direction: column; min-width: 0; }
        .pop .tvmz small { color: var(--txt-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pop .tvmz:active { transform: scale(var(--press-scale)); }`;
