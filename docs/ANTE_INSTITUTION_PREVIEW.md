# Testovací ukázka pro Linharta

Samostatný vstup `public/institution/index.html` používá syntetické výukové podklady. Přepínání rolí slouží k předvedení práce správce, učitele a studenta. Data ukázky zůstávají v prohlížeči.

1. V roli správce zkontrolujte zařazení ukázkového studenta do třídy.
2. V učitelském kabinetu upravte pokyny a zadejte lekci třídě.
3. Přepněte na studenta, projděte lekci a odešlete výsledek. Po návratu do učitelského kabinetu uvidíte odevzdanou práci.

## Sestavení a kontrola

Spusťte z kořenového adresáře repozitáře s Node.js a nainstalovanými závislostmi. Pro test v prohlížeči použijte Chromium pro Playwright nebo nastavte `CHROMIUM_EXECUTABLE` na cestu k místnímu Chromiu.

```sh
node --test tests/ante-preview.test.mjs
node --test tests/institution-demo.browser.mjs
node tools/build-institution-preview.mjs /tmp/ante-linhart-preview
python3 -m http.server 8070 --bind 127.0.0.1 --directory /tmp/ante-linhart-preview
```

Otevřete `http://127.0.0.1:8070/`. Opakované sestavení téže verze do stejného adresáře je možné. Pro změněnou verzi zvolte nový výstupní adresář.

## Oddělené nasazení

Na samostatném testovacím hostu publikujte pouze obsah výstupního adresáře. Sestavení vybírá předem určené soubory včetně lokálního výukového videa a do HTML vkládá zásadu `connect-src 'none'`. Ukázka ke svému provozu nepotřebuje Firebase, analytiku ani přístupové údaje. Hostitel musí obsluhovat soubory `.mjs` jako JavaScript. Přístup k neveřejné ukázce řídí hostitel.

Pro ověření školních účtů a sdílení dat mezi různými zařízeními je nutné testovat serverovou variantu v samostatném datovém prostředí. Tato statická ukázka ověřuje pouze práci s předpřipravenou institucí v jednom prohlížeči.
