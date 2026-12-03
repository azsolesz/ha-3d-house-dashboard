// A Poros-ablak és a TV-ablak.
export const VIEW3D_VACUUM_TV_CSS = `
        /* =========================== Poros-ablak, TV-ablak =========================== */
        /* választó: halvány sín, kapszula gombok; a kiválasztott színes kitöltést és gyűrűt kap */
        .pop .vseg button { height: 34px; border-radius: var(--d-r-pill); font-size: 13px; font-weight: 500; color: var(--d-t2); }
        .pop .vseg button.house_button_25 { background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); color: #fff; }
        .pop .vseg button:active { background: var(--d-pressed); }
        .pop .vmd > span { font-size: 13px; }
        /* csúszó lencsés választó (.seg +.ind +.sh, mint a szintválasztó / person-detail-card): a Poros módjai, a napló Egész nap | Éjszaka, a kameraablak HD | 4K. A gombok egyforma szélesek (a lencse helye: --n gomb, --i kijelölt; a mozgás: lens()) a kiválasztott gombnak nincs saját kitöltése – a semleges fehér lencse alatta van. A szikrák színe fehér (--fx) */
        .pop .seg { position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; --fx: rgba(255,255,255,.9); }
        .pop .seg > button { position: relative; z-index: 1; transition: color .25s; }
        .pop .vseg.seg > button { padding: 0 2px; }
        .pop .seg > button.house_button_25, .pop .seg > button.house_button_25:active { background: none; box-shadow: none; color: #fff; }
        .pop .seg > .ind { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px - (var(--n) - 1) * 3px) / var(--n));
          transform: translateX(calc(var(--i) * (100% + 3px))); border-radius: var(--d-r-pill); overflow: hidden; pointer-events: none; z-index: 0;
          background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
        .pop .seg > .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
        .pop .seg.nosel > .ind { opacity: 0; }
        /* a Poros módjainál a sor címe a lehető legkeskenyebb (auto), hogy az egyforma széles gombokba a leghosszabb felirat („Csendes”) is kiférjen */
        @container (max-width: 380px) { .pop .vmd { grid-template-columns: minmax(0, 1fr); } } /* keskenyen a cím a gombsor fölött */
        /* szobaválasztó lapkák */
        .pop .vrooms button { height: 44px; padding: 0 10px; border: 0; border-radius: var(--d-r-pill); background: var(--d-raised); font-size: 15px; font-weight: 500; color: rgba(255,255,255,.9); }
        .pop .vrooms button.house_button_25 { background: rgba(var(--vr, var(--d-hum)), .22); box-shadow: inset 0 0 0 1px rgba(var(--vr, var(--d-hum)), .5); color: #fff; }
        .pop .vrooms button:active { background: var(--d-pressed); }
        /* kopóalkatrészek */
        .pop .vwr .bar { height: 5px; border-radius: 3px; background: var(--d-track); }
        .pop .vwr .bar i { border-radius: 3px; background: rgb(var(--d-ok)); }
        .pop .vwr .bar i.c { background: rgb(var(--d-crit)); }
        .pop .vwr b { font-weight: 600; font-variant-numeric: tabular-nums; }
        /* a Poros-ablak rendje (vacuum-popup.js.vcols.v26). Egy oszlopban Vezérlés, Szobák, Mód, Karbantartás egymás alatt, a szobaablak szakaszközével; szélesen (.vw, a szobaablak széles méretével) fent a Vezérlés teljes szélességben, alatta balra a Szobák, jobbra a Mód és alatta a Karbantartás; a két oszlop alja egy vonalban */
        .pop .vcols.v26 { gap: var(--pop-gap); }
        .pop.vw .vcols.v26 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: auto auto 1fr;
          grid-template-areas: "ctl ctl" "seg md" "seg wr"; gap: var(--pop-gap) 20px; align-items: stretch; }
        .pop.vw .vcols.v26 > [data-k="ctl"] { grid-area: ctl; } .pop.vw .vcols.v26 > [data-k="seg"] { grid-area: seg; }
        .pop.vw .vcols.v26 > [data-k="md"] { grid-area: md; } .pop.vw .vcols.v26 > [data-k="wr"] { grid-area: wr; }
        .pop.vw .vcols.v26 > :is([data-k="seg"], [data-k="wr"]) { display: flex; flex-direction: column; }
        .pop.vw .vcols.v26 > :is([data-k="seg"], [data-k="wr"]) > .rp-blk { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: center; }
        .pop.vw .vcols.v26 > [data-k="seg"] > .rp-blk { justify-content: flex-start; }
        .pop.vw .vcols.v26 > [data-k="seg"] .vrgo { margin-top: auto; padding-top: 12px; } /* az indítógomb a blokk alján */
        /* vezérlősor: egy sor, csak a nyomható gombok (vacuum-popup.js), egyforma szélesek; a felirat nem vágódik le – ha nem fér ki, a gomb
           új sorba tördelődik (keskeny telefon) */
        .pop .rp-ctl.vfl { display: flex; flex-wrap: wrap; gap: var(--btn-gap); }
        .pop .rp-ctl.vfl > .rp-btn { flex: 1 1 0; min-width: max-content; padding: 0 16px; }
        .pop .rp-ctl.vfl > .rp-btn:disabled .bl { opacity: .7; }
        /* szobaválasztó: két oszlopos rács, kapszula alakú gomb a szoba ikonjával és nevével, kijelölve a sorszámával (.ord – a script a koppintás sorrendjében takarít) */
        .pop .vcols.v26 .vrooms { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .pop .vcols.v26 .vrooms button { display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 13px 0 18px; border-radius: var(--d-r-pill); text-align: left; }
        .pop .vcols.v26 .vrooms button > ha-icon { flex: none; --mdc-icon-size: 22px; color: var(--d-t2); }
        .pop .vcols.v26 .vrooms button > .nm { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
        .pop .vcols.v26 .vrooms button > .ord { flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-style: normal;
          font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; color: #11161b; background: rgb(var(--vr, var(--d-hum))); }
        .pop .vcols.v26 .vrooms button > .ord:empty { display: none; }
        .pop .vcols.v26 .vrooms button.house_button_25 { background: rgba(var(--vr, var(--d-hum)), .16); box-shadow: inset 0 0 0 1px rgba(var(--vr, var(--d-hum)), .5); }
        .pop .vcols.v26 .vrooms button.house_button_25 > ha-icon { color: rgb(var(--vr, var(--d-hum))); }
        /* keskeny helyen (telefon, keskeny széles ablak) az ikon nélkül, a név középen, a sorszám a gomb jobb szélén – a név így nem vágódik le */
        .pop .rs[data-k="seg"] { container-type: inline-size; }
        @container (max-width: 399px) {
          .pop .vcols.v26 .vrooms button { position: relative; justify-content: center; padding: 0 30px; }
          .pop .vcols.v26 .vrooms button > ha-icon { display: none; }
          .pop .vcols.v26 .vrooms button > .nm { flex: 0 1 auto; }
          .pop .vcols.v26 .vrooms button > .ord { position: absolute; right: 13px; top: calc(50% - 11px); }
        }
        /* karbantartás: alkatrészenként ikon, név, % és alatta a sáv – szélesen hárman egymás mellett, keskenyen soronként */
        .pop .rs[data-k="wr"] { container-type: inline-size; }
        .pop .vwr.v26 { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 24px; }
        .pop .vwr.v26 .wi { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; grid-template-areas: "ic nm pc" "br br br"; align-items: center; gap: 8px; }
        .pop .vwr.v26 .wi > ha-icon { grid-area: ic; } .pop .vwr.v26 .wi > b { grid-area: pc; }
        .pop .vwr.v26 .wi > span { grid-area: nm; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pop .vwr.v26 .wi > .bar { grid-area: br; }
        @container (max-width: 440px) {
          .pop .vwr.v26 { grid-template-columns: minmax(0, 1fr); gap: 9px; }
          .pop .vwr.v26 .wi { grid-template-columns: 18px 64px minmax(0, 1fr) 38px; grid-template-areas: "ic nm br pc"; gap: 10px; }
        }
        /* TV */
        .pop .rp-ico.tvl.lg { background: #fff; }
        .pop .tvvol { height: 5px; border-radius: 3px; margin-top: 12px; background: var(--d-track); }
        .pop .tvvol i { border-radius: 3px; }
        .pop .rp-btn.tx { font-size: 15px; font-weight: 500; }
        .pop .rp-btn.ok.tx { font-weight: 600; }
        .pop .tvap button { gap: 6px; font-size: 12px; }
        .pop .tvmz ha-icon { color: rgb(var(--d-light)); }
        .pop .tvmz b { font-size: 15px; font-weight: 600; }
        .pop .tvmz small { font-size: 13px; }
        .pop .tvmz.on { background: rgba(var(--d-light), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-light), .38); }
`;
