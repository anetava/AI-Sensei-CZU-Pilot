# Nový pracovní prostor ANTE Academy

ANTE Academy používá vlastní vstup `/academy/`, vodorovnou navigaci a české učitelské a studentské obrazovky. Úvod rozeznává rozpracovanou výuku, data rozvrhu a projektové práce k posouzení. Rozhraní používá světlý papírový podklad, zelenou paletu, serifovou typografii a autorskou ilustrativní fotografii vytvořenou pro tento návrh.

[Počítač](../screenshots/academy/academy-desktop.jpg) · [Tablet](../screenshots/academy/academy-tablet.jpg) · [Telefon](../screenshots/academy/academy-mobile.jpg)

## Co funguje přímo v Academy

- Učitel připraví materiál s cílem, studijním textem a bloky. Zkontroluje studentský pohled, uloží koncept a zveřejní jej ve vlastní třídě.
- Učitelská knihovna otevře editovatelné projekty včetně plzeňského pilotu. Student si zvolí roli, řeší úkoly, odevzdá obhajobu a po posouzení má doklad v portfoliu.
- Student může přečíst studijní text, označit jej jako prostudovaný a pracovat s existujícími testy a výukovými scénáři. Učitel může uložit vlastní cíl v ADAPTIU a otevřít výukového spolupracovníka. Dostupnost cloudového modelu se řídí stávajícím oprávněním.
- Specializované postupy včetně odborného výcviku, kazuistik, kariéry, mentorování a vysokoškolského prostředí jsou dostupné kontextovými odkazy. Jejich vlastní obrazovky v tomto vydání využívají dosavadní rozhraní.

Academy pracuje se stejnými lekcemi, třídami a záznamy o pokroku. Autentizovaný průchod používá původní Firebase pravidla. Uložení konfrontuje verzi výuky s aktuálním záznamem a zveřejnění kontroluje vlastnictví třídy. Výchozí testovací náhled používá fiktivní účty a úložiště prohlížeče.

## Sestavení

```sh
npm ci
npm ci --prefix staging/original --ignore-scripts
node tools/build-academy-preview.mjs /tmp/ante-academy
python -m http.server 3000 --directory /tmp/ante-academy
```

Otevřete `/academy/`. Pro prohlížečové ověření lze použít `node --test tests/academy-workspace.browser.mjs`. Autentizovaný průchod přes skutečné Firebase SDK a lokální emulátory pokrývá `npm run test:original-cabinet`. Obě sestavy používají stejný zdrojový kód nové obrazovky.
