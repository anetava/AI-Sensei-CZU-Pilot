# Stav vývoje · 14. prosince 2026

Samostatné demo na chráněném náhledu Cloud, port 3000. Samostatná historie, žádný deploy workflow, produkční klíče, školní účty ani dotazy do původního systému. Vývoj pokračuje na větvi `codex/ante-independent`. Nezačleňovat tuto samostatnou větev do původní aplikace.

## Co funguje

- React, Vite, Node a SQLite. Oddělené ukázkové místnosti, serverové ověřování přechodů mezi stavy, kontrola verze, protokol akcí, souběžná práce dvou relací.
- Český kabinet, pět hlavních sekcí na roli, hledání, upozornění a šest upravitelných vzorů. Pět typů přípravy, kombinovatelné textové a úkolové bloky, import TXT, koncept, náhled studenta, zveřejnění pro jednu ukázkovou třídu. Publikované zadání lze kopírovat.
- BOZP, kontrolní otázka, souhlas učitele, volitelný nácvik prostírání ve Three.js s 2D režimem. Přepočet bodů nácviku vychází z odevzdaného rozmístění. Nepotvrzuje skutečné provedení výkonu.
- Odevzdání a opravy včetně fotografie s odstraněním původních metadat, označení detailu, dvě kritéria, potvrzení výkonu, reflexe, deník s tiskem a soukromé portfolio.
- První mikrolekce ADAPTIO s vlastním záznamem. Kariérní náměty a další kroky vycházejí z jednoduchých pravidel. AI audit je ruční práce s modelovým tvrzením.

## Meze a ověření

Demo umožňuje přepínat všechny role. Ověření skutečné identity, více škol, přístup skutečných nezletilých a napojení na školní systémy nejsou součástí tohoto nasazení. Obsah vyžaduje schválení školou. Podporována je pouze fotografie, bez videa a zvuku. Angličtina pokrývá navigaci a část domovské obrazovky. AI služby nejsou připojené. Před pilotem je nutné posoudit soukromí, oprávnění, bezpečnost, přístupnost a právní režim.

Sestavení prošlo. Čtyři testy API a pět scénářů Playwright prošlo v Chromiu. Zahrnují publikování, náhled, zákaz neoprávněného čtení snímku, povinný souhlas, dvě verze odevzdání, deník, portfolio, základ ADAPTIO, 3D i 2D a synchronizaci dvou prohlížečů. Kontrola kabinetu při šířkách 390, 820, 1150 a 1440 px. Jde o simulované rozměry, fyzická zařízení a Safari zůstávají k ověření.

## Prioritní fronta

1. P0–P2 doplnit oddělené testovací identity s vazbou na členství ve škole a třídě. Vynutit izolaci i při znalosti odkazu, přidat testy odebraných oprávnění a revokace. Ponechat demo a případné školní přihlášení oddělené.
2. P1–P2 obnovitelné rozpracované odpovědi, více druhů médií, schvalování školních postupů a úplná lokalizace.
3. P3 projektové týmy, milníky a strukturovaná argumentace k auditovaným zdrojům, následně hodnocení člověkem a vhodně omezená AI.
4. P4–P6 rozšířit ADAPTIO, plánování, wellbeing a další simulace, doplnit akademické prostředí.
5. P7–P9 oboustranné souhlasy pro kariéru, institucionální správa a licence, bezpečnostní a právní audit, stabilizace před pilotem.
