# Ověření výukových modulů

11. prosince 2026 · větev `ante-institution-v2`

| Část výuky | Ověřené chování | Co zbývá ověřit ve školním pilotu |
|---|---|---|
| Odborný výcvik | Učitel přiřadí třídě fotografii s úkolem. Student vybere oblast, uvede pozorování a další krok, uloží koncept, odevzdá a může práci opravit. Učitel posoudí obě verze. V živém výcviku student nahraje fotografii a učitel ji může ohodnotit i po skončení. Oprávnění ověřují emulátory databáze a úložiště. | Přenos mezi dvěma zařízeními přes samostatné školní účty, přístup k bucketu z domény školy a české odpovědi živého modelu ve starším živém výcviku. |
| Lekce, knihovna a projektová výuka | Uložení konceptu, přiřazení třídy, publikace a přepnutí mezi editory. Projekt má obhajobu, rubriku, opakované posouzení a export. | Import do konkrétního školního LMS a hodnocení na skutečných úkolech. |
| Studijní text, příspěvek, prezentace, komiks a podcast | Čtení studijního textu. Ruční vytvoření příspěvku v editoru, jeho otevření a označení za přečtený. Listování prezentací, zobrazení komiksového panelu a dialogového přepisu podcastu z původních formátů. | Živé generování ilustrací a audia, dlouhé prezentace a práce s odečítačem obrazovky. |
| Video, myšlenková mapa a tabule | Učitel přidá odkaz včetně YouTube Shorts, student dostane stejný přehrávač. Učitel propojí pojmy ve formuláři a student otevře vykreslenou mapu. Obdélník z učitelské tabule se uloží a po obnovení zůstane ve studentské tabuli ke čtení. Emulátor ověřuje přístup po zveřejnění a odmítnutí cizího zápisu. | Skutečné přehrání videa ve školní síti, velké mapy a kreslení dotykovým perem. |
| Kvíz, test a kartičky | Serverové vyhodnocení zveřejněných otázek a opakování kartiček podle výsledku. | Zkouškový režim s utajeným klíčem. |
| Studio agentů, tútor a rozhodovací laboratoř | Schválení učitelem, práce se zvoleným zdrojem, uložení rozhodnutí a zpětné otevření reflexe. | Kvalita a náklady konkrétního placeného modelu na anonymních školních úlohách. |
| Živá učebna a analytika | Hlasování do uzavření otázky, učitelský přehled a výpočty z uložených odevzdávek. | Souběžná práce celé třídy na školní síti. |
| Pedagogická praxe, Adaptio a zpětná vazba | Přístup do náslechů, rozboru a portfolia, kontrola oprávnění k záznamům. V kabinetu lze otevřít původní Adaptio pro učitele i mentora a vstup do studia REFLEXE. | Předávání informací mezi skutečnými školními účty a externími službami. |
| Plánovač, třídy, studenti a konverzace | Otevření původních obrazovek. V plánovači jsou české stavy a názvy dostupných tříd. | Hromadné plánování, externí doručení zpráv a zátěž při vyšším počtu tříd. |
| Média, architekt předmětu a rozbor nahrávky | Dostupnost obrazovek a označení závislosti rozboru na školní AI. | Cloudový upload PDF, tvorba mapy z dokumentu a zpracování nahrávky se školním mikrofonem. |

Chromium kontroluje 20 vstupních obrazovek učitele. Samostatné scénáře ověřují konkrétní zápisy, jejich opětovné načtení a zobrazení ve druhé roli. Reprodukční příkaz je `npm run verify:ante`.

Při návrhu praktické úlohy jsme využili práci s označením fotografie v [Seesaw](https://help.seesaw.me/hc/en-us/articles/205923226-How-to-use-the-synchronized-draw-and-record-feature) a způsob, jakým novozélandská organizace [Competenz](https://competenz.org.nz/guides/apprenticeship-structure) popisuje kontrolu praktických dovedností na pracovišti. V ANTE student označí místo, oddělí své pozorování od navrhovaného ověření a dostane komentář učitele.
