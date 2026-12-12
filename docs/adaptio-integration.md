# Adaptio v ANTE Studio

## Původ a ověřené chování

Referencí je [Adaptio — dobrý začátek v učitelství](https://adaptio-pruvodce-ucitele.aneta-vadovicova.chatgpt.site/). Uložená verze 6 odpovídá zdrojové revizi `728fd107a7634e71ce8dffe4a08deb26951edb2b`. Kontrola z 12. prosince 2026 zahrnula metadata zveřejněné verze, změny původních komponent a sestavenou ukázku, kterou předchozí verze kabinetu používala.

| Oblast | Co obsahuje původní Adaptio |
|---|---|
| Každodenní práce | Rozcestník podle role, výběr spolupráce mezi učitelem a mentorem, návrh dalšího kroku. Vedení má vlastní školní přehled. |
| Adaptační plán | Etapy, termíny, rozvojové cíle, schůzky, náslechy a závěrečný rozhovor. Škola může upřesnit datum konce období. |
| Metodická podpora | Příklady pedagogických situací, krátké návody, otázky k reflexi, materiály pro začínající učitele i mentory. |
| Portfolio | Vlastní záznamy, přílohy, rozhodnutí o sdílení a tiskový výběr. Původní rozhraní rozlišuje osobní poznámku od společného záznamu. |
| Spolupráce | Přehled přidělených učitelů, práce s cílem a pozorováním, společná reflexe a domluvený další krok. |
| AI průvodce | Původní školní rozhraní má osobní rozhovor a možnost vybrat podklad do portfolia. Ukázka má vlastní předem připravené odpovědi. |

Předchozí ANTE kabinet na revizi `a164db7` nabízel odkaz na školní přihlášení Adaptia a jeho samostatnou ukázku v izolovaném rámci. V soukromé distribuci se původní komponenta vykreslovala ze stejného hostitele. Přiložený tematický patch `b9c0f3c3a029b0f5669a6ea3a2b8e2d36a887700` přidal vzhled kabinetu a režim prohlížení s fiktivními rolemi. Změny provedené uvnitř této ukázky se neukládaly.

## Převod metodiky do kabinetu

Rozvoj učitele navazuje na existující přihlášení do ANTE a na pracovní nabídku kabinetu. Učitelskou sebereflexi je třeba ukládat v soukromé oblasti účtu. Starší portfolio pedagogické praxe používají také vyučující při vedení studentů učitelství a má vlastní pravidla přístupu. Přenesení soukromé reflexe do sdíleného mentorského výstupu proto vyžaduje samostatnou volbu učitele a určení příjemce.

Nový český [katalog adaptačních milníků](../public/js/shared/teacher-induction.mjs) poskytuje osm výchozích zadání. Každé má účel, orientační období, uskutečnitelnou činnost a návrh dokladu. Učitel a škola mohou plán vztáhnout ke konkrétnímu pracovišti, upravit termíny a opakovat pozorování i rozhovory podle potřeby. Pracovní kopie šablony patří danému účtu. Výchozí obsah nevytváří záznam o uskutečněné činnosti.

Původní školní účty, záznamy portfolia, konverzace a pozvánky se do ANTE automaticky nepřenášejí. Rozsah přezkoušených nativních toků a otevřené položky uvádí [stav vývoje](../DEVELOPMENT_STATUS.md).

## Právní a metodické meze šablony

Podle § 24a podporu zajišťuje právnická osoba vykonávající činnost školy, zejména určením uvádějícího učitele. Pro délku období je podstatný vznik prvního pracovního poměru učitele a skutečně započtené trvání takového pracovního poměru u školy. Při nepřetržité celodenní překážce v práci delší než čtyři měsíce se období prodlužuje o její trvání. Konkrétní počátek a konec škola ověřuje podle pracovněprávních podkladů. Časová okna v katalogu jsou návrhem pedagogické práce. [§ 24a v e-Sbírce](https://e-sbirka.gov.cz/sb/2004/563?odkazId=214800461)

Podle § 24b uvádějící učitel podporuje začínajícího kolegu metodicky, pravidelně s ním probírá výuku i související práci a uvádí jej do chodu školy a její dokumentace. § 24c vymezuje jinou situaci. Provázející učitel vede člověka připravujícího se na učitelské povolání v rámci praxe. Zákon zde odkazuje na předpoklady podle § 3 a pět let přímé pedagogické činnosti. Stejné tlačítko pro odeslání zpětné vazby nenahrazuje rozhodnutí školy o přidělení role. [Zákon č. 563/2004 Sb.](https://e-sbirka.gov.cz/sb/2004/563?odkazId=214800461)

Aktualizovaná metodika MŠMT nabízí pro obě role postupy společného plánování, pozorování a formativní zpětné vazby. Pro začínajícího učitele doporučuje vycházet z vlastní diagnostiky potřeb a společně průběžně upravovat cíle. Výběr dokladů slouží profesnímu rozhovoru. O doložení povinností své školy rozhodují odpovědní lidé na základě skutečného průběhu. [Metodika MŠMT](https://profesnirozvoj.msmt.gov.cz/media/wp-content/uploads/2026/08/Role_provazejicich_a_uvadejicich_ucitelu_metodicke_doporuceni.pdf) · [Přehled obou rolí](https://profesnirozvoj.msmt.gov.cz/vzdelavani/pedagogicti-pracovnici/vykon-povolani-pedagogickeho-pracovnika/uvadejici-a-provazejici-ucitele)
