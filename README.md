# ANTE Academy · samostatné výukové demo

Větev `codex/ante-independent` má vlastní kořen historie a samostatnou databázi. Spouští se přímo z této větve. Nemá žádnou závislost na ANTE Studiu, produkčním přihlášení ani na nasazení školy.

## Vyzkoušení

1. V sekci **Dnes** otevřete **Slavnostní prostírání**. Adam už požádal o souhlas. Po ověření připravenosti v ukázce potvrďte dohled a povolte výcvik.
2. Vpravo nahoře otevřete **Demo** a zvolte Adama. V zadání si vyzkoušejte 3D nácvik, doplňte odpověď, použijte ukázkovou fotografii a odešlete práci.
3. Přepněte zpět na Terezu. V části **K vyřízení** otevřete práci, označte detail snímku, vyhodnoťte dvě kritéria a přidejte komentář. Práci můžete vrátit k opravě nebo po potvrzení výkonu schválit.
4. V roli Adama doplňte reflexi a potvrďte správnost záznamu. Výsledek najdete v portfoliu i v deníku odborného výcviku.
5. Pro vlastní přípravu použijte **Připravit novou výuku** nebo **Z knihovny**. Náhled studenta funguje před zveřejněním a neukládá odpovědi.

Pro souběžné vyzkoušení na druhém zařízení použijte **Nastavení → Propojení zařízení**. Oba prohlížeče potřebují přístup k náhledu. Každý profil je simulovaný. Kód umožní ovládat všechny role v dané ukázce. Používejte pouze syntetické údaje a ukázkové snímky.

## Lokální spuštění

Vyžaduje Node.js 24 a npm. Příkazy spouštějte z kořene této větve.

```sh
npm ci
npm run build
npm start
```

Aplikace standardně naslouchá na portu 3000 na všech rozhraních. Spouštějte v neveřejném prostředí. Nastavení `PORT` mění port a `DB_FILE` cestu k SQLite. Výchozí soubor `demo.sqlite` se nezapisuje do Gitu. Server zakládá místnosti při prvním otevření, ukládá změny transakčně a každou hodinu odstraňuje místnosti bez změn starší než 14 dnů. Relace trvá nejvýše 14 dnů.

## Ověření

Po sestavení spusťte `npm test` a `npm run e2e`. Testy používají vlastní server s databází v paměti. Playwright očekává Chromium v `/usr/bin/chromium`, cestu lze změnit přes `CHROMIUM`. Příkaz `node tests/look.mjs` pořídí snímky spuštěné aplikace na portu 3000. Použijte `APP_URL` pouze pro vlastní testovací server.

Původ fotografií je v [seznamu zdrojů](art/sources.md). Fotografické portréty jsou ilustrační a nesouvisejí s fiktivními jmény. Motiv vrstev papíru vznikl v Blenderu podle [vlastního modelu](art/paper.py).
