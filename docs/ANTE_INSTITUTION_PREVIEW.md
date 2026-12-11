# Testovací ukázka pro Linharta

Samostatný vstup `public/institution/index.html` používá syntetické výukové podklady. Pro ukázku v prohlížeči lze zvolit roli učitele nebo studenta. Data této verze zůstávají v prohlížeči. Přepnutí role slouží k prezentaci obou pracovních postupů a nenahrazuje přihlášení.

## Sestavení a kontrola

Spusťte z kořenového adresáře repozitáře s Node.js.

```sh
node --test tests/ante-preview.test.mjs
node tools/build-institution-preview.mjs /tmp/ante-linhart-preview
python3 -m http.server 8070 --bind 127.0.0.1 --directory /tmp/ante-linhart-preview
```

Otevřete `http://127.0.0.1:8070/`. Opakované sestavení téže verze do stejného adresáře je možné. Pro změněnou verzi zvolte nový výstupní adresář.

## Oddělené nasazení

Na samostatném testovacím hostu publikujte pouze obsah výstupního adresáře. Sestavení vybírá předem určené soubory včetně lokálního výukového videa a do HTML vkládá zásadu `connect-src 'none'`. Ukázka ke svému provozu nepotřebuje Firebase, analytiku ani přístupové údaje. Hostitel musí obsluhovat soubory `.mjs` jako JavaScript. Přístup k neveřejné ukázce řídí hostitel.

Pro ověření školních účtů a sdílení dat mezi různými zařízeními je nutné testovat serverovou variantu v samostatném datovém prostředí. Tato statická ukázka ověřuje pouze práci s předpřipravenou institucí v jednom prohlížeči.
