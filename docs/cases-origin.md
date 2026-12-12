# Původ zkouškových karet a metodiky auditu AI

Kontrola zdrojů proběhla 12. prosince 2026. Digitální zadání a učitelské podklady mají odlišné publikum.

## Autorské materiály IVP ČZU

Dva původní dokumenty pro akademický rok 2026/2027 mají každý deset stran. Studentský sešit `Legislativa_KP_10_karet_kontrolni_pripady.pdf` obsahuje deset karet, čtyři případy na každé kartě a tři otázky ke každému případu. Povoluje použití internetu, právních databází a AI. Vyžaduje odkaz na příslušný zákon a konkrétní ustanovení. `Legislativa_KP_kontrolni_pripady_klic.pdf` obsahuje oddělené orientační odpovědi vyučujícího a právní opory ve stejném pořadí.

Při převodu soukromých dokumentů byly názvy všech 40 případů a pořadí všech 120 otázek porovnány s klíčem. Členění na tři odpovědi je zachováno. Kolonky pro alternativy, typické chyby a obhajobu zůstávají prázdné tam, kde je zdroj samostatně neurčuje. Doplněné obecné kritérium je označeno jako návrh ANTE. Rozhodné datum uvedené v obou originálech je 1. ledna 2027. V době převodu toto datum teprve nastane. Ověření přepisu nepotvrzuje použitelnost konkrétního právního závěru. Před vyhlášením zkoušky vyučující ověří účinné znění, případná přechodná ustanovení a vztah příslušného pravidla ke skutkovým okolnostem.

Učitelský import původní zkoušky má dvě části v jednom soukromém souboru JSON. `set.cards[i].cases[j]` nese studentské zadání. `key.cards[i].cases[j]` nese příslušnou referenční odpověď, právní oporu a původ. Původní zkouškové otázky i odpovědi jsou uchovány samostatně u jejich majitelky. Zveřejnění studentského zadání ve třídě se týká výhradně zvolené studentské verze.

### Veřejná cvičná sada

Školní ukázka má vlastní soubor se 40 nově napsanými situacemi, 120 různými otázkami a 40 volitelnými nápovědami. Cvičné situace vycházejí ze čtyř oblastí předmětu. Každá obsahuje konkrétní okolnosti, úkol pracovat s právním podkladem a dotaz na další postup nebo na chybějící údaje. Ve veřejném Git repozitáři i v prohlížečové distribuci jsou pouze nová cvičná zadání. Odkazy vedou k předpisu a uživatel následně určuje účinnost a použité ustanovení. [Veřejná cvičná sada](../public/js/case-studio/assets/legislativa.students.json)

| Oblast | Oficiální výchozí zdroj |
|---|---|
| Pracovněprávní vztahy | [Zákon č. 262/2006 Sb., zákoník práce](https://e-sbirka.gov.cz/sb/2006/262) |
| Zaměstnanost a poradenství | [Zákon č. 435/2004 Sb., o zaměstnanosti](https://e-sbirka.gov.cz/sb/2004/435) |
| Vzdělávací dráhy žáků a studentů | [Zákon č. 561/2004 Sb., školský zákon](https://e-sbirka.gov.cz/sb/2004/561) |
| Pedagogické profese | [Zákon č. 563/2004 Sb., o pedagogických pracovnících](https://e-sbirka.gov.cz/sb/2004/563) |

## Právní audit AI

Metodická předloha Anety Vadovičové obsahuje deset úloh, z toho čtyři základní, čtyři středně obtížné a dvě pokročilé. Pracuje se studijním datem 24. listopadu 2026. Při různých datech v příběhu má student zdůvodnit volbu znění zákona pro konkrétní jednání. [Právní audit AI](https://anetava.github.io/karierovy-poradce-29/pravni-audit-ai/) · [Zdrojová verze použitá ke kontrole](https://github.com/anetava/karierovy-poradce-29/tree/c90444b2f6b98a10a6f074af2c0b28693146453c/pravni-audit-ai)

| Fáze předlohy | Co musí rozlišit univerzální audit |
|---|---|
| Získání odpovědi | Student uvede nástroj, známý model a datum. Uchová původní odpověď včetně významných výhrad. Pozdější opravu uvede samostatně. |
| Dohledání důkazu | Student vyhledá primární podklad, označí přesné místo, znění nebo datum, popíše obsah a vysvětlí použitelnost na případ. |
| Vlastní rozhodnutí | Student může tvrzení přijmout, přijmout částečně, odmítnout nebo vysvětlit nedostatek podkladů. Předloží vlastní rozhodnutí a zdůvodnění. |

Předloha označuje úplnost záznamu, nabízí tisk, export textu a zálohu. Právní správnost posuzuje člověk. Kontrolovaný Git blob hlavní stránky je `78bec0055a8f3aff0d6bfe8ae0bd45767a8afceb`. Metodické materiály aplikace jsou ve verzi `b5a884de82128714947802e130eb927cf108cb23`.
