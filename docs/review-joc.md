# Review de navigare și aglomerare

## Scop și limite

Review static al structurii interfeței și al testelor existente, cu verificări automate ale navigării. Nu este un audit complet al mecanicilor, economiei, performanței sau aspectului vizual pe dispozitive reale.

## Ce am constatat și schimbat

- Centrul de comandă avea două carduri mari pentru reședință și garaj care duceau ambele la aceeași secțiune Viață. Au fost eliminate din centru; reședința și garajul rămân în Viață & Relații, împreună cu datele și acțiunile lor.
- Pregătirea etapei avea un buton suplimentar „Editează Tabla XI”, deși celelalte comenzi de pregătire și butonul „Verifică lotul” duc deja la lot. Am eliminat butonul duplicat, păstrând avertismentele, salariile și accesul la lot.
- O indicație de la baza panoului repeta că meciul și simularea sunt sus, lângă comenzile principale. Am eliminat textul repetitiv, nu și comenzile.

## Lucruri pe care le-am păstrat intenționat

- Cardurile de acces rapid și navigarea principală se suprapun parțial, dar cardurile sunt utile pentru acces vizibil la funcții, inclusiv pe mobil; nu le-am eliminat automat.
- Panourile de notificări, rapoarte și obiective pot părea numeroase, dar conțin date și acțiuni distincte și sunt deja pliate. Nu am eliminat mecanici, date de carieră, opțiuni plătite sau istorice.
- Fișierul `public/index.html` reunește interfața și motorul și este foarte mare. O separare în componente ar putea ușura întreținerea, dar presupune o migrare mai amplă și verificări de compatibilitate, nu o simplă ștergere.

## Verificări

Testele dedicate verifică dispariția elementelor redundante și accesul rămas la meci, lot, reședință și garaj. Testele automate nu înlocuiesc o probă vizuală în browser pe desktop și telefon. Review-ul nu stabilește că nu există alte funcții inutile sau probleme în joc.

## Actualizare v10.55.264

- În urma cererii de simplificare, cele patru carduri de acces rapid au fost eliminate: cele patru destinații sunt în continuare accesibile din navigarea principală sau din meniul mobil „Mai mult”.
- Tabelul duplicat din centru a fost înlocuit cu locul curent și o comandă către clasamentul complet, care rămâne în Clasament & Etape.
- Statisticile live sunt închise inițial, dar pot fi deschise. Meciul live și indicațiile nu sunt eliminate; această tranșă nu este un audit complet al tuturor mecanicilor.

## Actualizare v10.55.265

- Mercato: scoutingul programat, proba și explicațiile detaliate sunt într-un panou opțional comun; informația că valorile sunt estimări rămâne la vedere, iar misiunile active își semnalează starea. Costurile și colectarea nu au fost eliminate.
- Meci live: planurile tactice suplimentare sunt pliate inițial, iar indicațiile de bază și numele planului activ rămân vizibile. Motorul și consecințele tactice nu se schimbă.

## Actualizare v10.55.266

- Corecție de direcție: utilizatorul dorește ca jocul să arate ca un joc, nu doar mai puține informații. Interfața carierei și panoul de meci au primit un prim strat vizual inspirat de jocurile de manager fotbalistic, cu stadion cinematic disponibil offline, meniu, panouri și accente de transmisiune.
- Funcțiile și motorul rămân intacte; această etapă nu reprezintă un redesign complet al tuturor ferestrelor. Aspectul pe mobil și desktop nu a fost verificat într-un browser grafic real.

## Actualizare v10.55.267

- Nivelul este unic și adaptiv. Performanța este măsurată prin punctele obținute în grupe succesive de cinci meciuri de campionat; participarea este aproximată prin numărul meciurilor conduse live, nu prin timpul petrecut în joc sau numărul de clickuri.
- La cel puțin 10 puncte, bonusul adversarului crește cu 0,10, respectiv cu 0,15 pentru minimum trei meciuri live; plafonul este 2,80 față de baza 1,40. Bonusul nu scade. Efectul se aplică în meciurile jucate și simulate, inclusiv competiții speciale, dar numai campionatul contribuie la evaluare.
- Bonusul adaptiv scade acum și el: la cel mult 4 puncte în 5 meciuri, scade cu 0,10 (2 pași), până la baza 1,40 — ca o serie slabă să nu te blocheze cu adversari tot mai tari.
- Pregătirea din hub (conferință, decizii, analist) folosește acum următorul meci care se joacă efectiv: în etapa 1 vorbește despre Supercupa cu CFR, nu despre Csíkszereda. Posesia pornește de la 30–30 tick-uri (nu 1–1, care dădea 99%–1% în minutul 1), iar pasele scurte sunt permise și sub presiune ușoară (prag 1,6 în loc de 2,4).
- În clasament, tooltipul „Antrenor” arată acum numele managerului ales de jucător (ex. „Mister”) pentru clubul lui, nu antrenorul real din hartă (ex. Reghecampf); celelalte cluburi arată în continuare numele real.
- Rezultatul unui meci live se înregistrează acum la fluierul final, nu abia la apăsarea „Continuă în Carieră”: hubul (bilanț, golgheter, puncte) se actualizează imediat, iar butonul Continuă doar închide ecranul de final. Aplicarea se face o singură dată, și pentru meciurile de cupă/Europa/națională.
- Previzualizarea unei opțiuni din conferința de presă (și din celelalte scene cu alegeri) listează acum toate efectele posibile ale deznodămintelor, cu intervale min–max, și mutațiile de jucător cu numele celui vizat; efectele sigure rămân separat, ca „Efect de bază”.
- Salvările vechi pornesc adaptarea de la bază și își păstrează parametrii economici anteriori, pentru a evita schimbări ale bugetelor și obligațiilor.

## Actualizare v10.55.268

- Au fost scoase Salt rapid și tutorialele contextuale din carieră și meci.
- Cerința de eliminare completă a derulării rămâne nefinalizată. Paginarea actuală folosește derulare programatică, iar tabelele și ferestrele pot necesita derulare; dezactivarea ei înainte de paginare reală ar face conținutul inaccesibil.

## Actualizare v10.55.269

- Clasamentul oficial afișează câte cinci rânduri, cu navigare înainte/înapoi; pe mobil comutatorul afișează golaverajul și forma sau meciurile și rezultatele, fără a elimina statisticile.
- Aceasta este doar o etapă: restul jocului, meniuri și ferestre pot necesita în continuare derulare. Pagina principală folosește în continuare paginare prin scroll programatic. Aspectul nu a fost verificat într-un browser grafic real.

## Pregătire etapă: completare v10.55.269

- În bara de pregătire se pot deschide direct situația clubului și lotul/tactica sau conduce ședința de antrenament; conferința și verificările lotului rămân la îndemână. Se văd bugetul, salariile, încrederea conducerii și coeziunea vestiarului.
- Butoanele folosesc aceleași acțiuni și limite ca ecranele existente: situația respectă deciziile obligatorii și marcajul pe etapă, antrenamentul se efectuează cel mult o dată pe etapă; datele se păstrează după reîncărcare.

## Actualizare v10.55.270

- Pregătirea etapei păstrează câte o singură comandă pentru conferință, situația clubului și antrenament; duplicatele din previzualizarea meciului au fost eliminate. Indicatorii titularilor sunt stări, iar accesul la lot și tactică este un singur buton.
- Focusul tactic și miza etapei rămân disponibile. Rezultatul antrenamentului este afișat în comanda de pregătire, fără modificări ale consecințelor sau salvărilor.

## Actualizare v10.55.271

- Din Pregătire Etapă au fost eliminați indicatorii duplicați de buget, salarii, conducere și vestiar; sursele lor din interfață rămân.
- „Verifică lotul” nu mai este repetat în cardul meciului cât timp „Lot și tactică” există în pregătire; este păstrat la final de sezon când bara nu este afișată.

## Actualizare v10.55.272

- Rapoartele premeci despre adversar, rezultate, clasament, lot, oboseală mentală și condiții au fost grupate într-un panou pliat implicit; focusul tactic, miza și pregătirea decisivă rămân separat accesibile. Jurnalul clubului este de asemenea pliat.
- Acțiunile, efectele și datele existente se păstrează; textul inițial din carierele noi menționează dificultatea adaptivă. Înregistrările vechi din jurnal rămân neschimbate. Derularea nu este eliminată din tot jocul.

## Actualizare v10.55.273

- La cerere, controalele Înapoi / Pagina / Mai departe au fost eliminate din carieră, meci și clasament; clasamentul afișează toate echipele, iar comutatorul de coloane pentru mobil este păstrat.
- Conținutul se parcurge din nou prin derulare; nu se pretinde încadrarea integrală fără scroll. Mecanica și salvările rămân neschimbate.

## Actualizare v10.55.274

- Jurnalul Clubului & Presă este mutat în poziția rezumatului clasamentului; secțiunea veche și butonul repetat de clasament nu mai apar în centru.
- Clasamentul complet rămâne în navigarea principală și mobilă; știrile și salvările nu sunt modificate.

## Actualizare v10.55.275

- Rapoartele meciului au fost mutate în coloana din dreapta, imediat după jurnal. Pe mobil coloanele sunt afișate una sub alta. Toate rapoartele rămân în panoul lor, fără duplicate sau modificări ale simulării.

## Actualizare v10.55.276

- Funcțiile secundare aprobate au fost retrase din interfață. Scoutingul instant și datele existente rămân; misiunile și proiectele active pot fi încheiate.

## Actualizare v10.55.277

- Au fost retrase funcțiile secundare suplimentare aprobate; salvările vechi, obiectivele și rezervările active sunt păstrate.

## Actualizare v10.55.278

- Pagina de carieră și ecranul meciului permit derularea naturală; secțiunile nu mai sunt încorsetate în panouri fixe.

## Actualizare v10.55.282

- Meciul live începe cu terenul: în coloana de joc, terenul, indicațiile de bancă, impulsul și cronologia au acum ordine explicită, iar terenul stă primul. Ordinea din pagină rămâne neschimbată, deci cititoarele de ecran și testele citesc aceleași elemente.
- Camera 3D, reluarea ultimului șut și planurile tactice sunt pliate inițial, sub un comutator „⚙️ Opțiuni live". Conținutul rămâne în pagină; se deschide la cerere și se poate reface plierea. Motorul, reluarea și planurile nu sunt modificate.
- Opțiunile de vizualizare ale meciului (muzică, subtitrare, sunet, linii, offside, xG, nume, zone) sunt într-un singur meniu „👁 Vizualizare", lângă scor; bara de transmisie păstrează modurile 2D/3D/Radio, pauza și viteza. Comutatoarele își păstrează starea și efectul.
- Panoul de pauză exista deja complet (scor, tablă tactică, analiza reprizei cu posesie, șuturi și xG, discuție, schimbări, „Începe Repriza a Doua"); nu a fost rescris.
- Pe telefon terenul urcă de asemenea primul, iar opțiunile de vizualizare devin accesibile și sub lățimea mare, unde înainte erau ascunse.

## Actualizare v10.55.283

- Relații & Întâlniri: lista de profiluri nu mai înghesuie nouă fotografii în trei coloane de 125 de pixeli. Pe desktop stau câte două (trei doar de la 1536px), fotografiile sunt mai înalte, iar funcția partenerii se poate scrie pe două rânduri în loc să fie tăiată. Profilul selectat are o umbră caldă peste conturul roz existent.
- Panoul partenerii nu mai începe cu jurnalul gol și cu regulile calendarului personal. Ordinea este acum: profilul (fotografie, nume, vârstă, funcție, bio, avantaj), acțiunea „Prima Întâlnire" cu cerințele ei, jurnalul și abia apoi calendarul personal, cu textul secundar mai mic.
- Schimbarea este doar de așezare: clasele noi sunt de stil, iar ordinea se face prin CSS. Mecanica relațiilor, promisiunile, calendarul, energia și salvările rămân neschimbate.

## Actualizare v10.55.284

- Ordinea blocurilor din panoul de relații nu se mai bazează pe poziția din pagină. Fiecare bloc are acum o clasă proprie, iar așezarea se face prin CSS. Motivul: cu o relație inițiată panoul are șapte blocuri în loc de patru, iar regula veche muta calendarul și profilul pe locuri greșite.
- Fără relație: profil → „Prima Întâlnire" cu cerințele → jurnal → calendarul personal.
- Cu relație activă: profil (fotografie, bio, afecțiune, încredere, avantaj) → statutul de parteneră oficială → alegerea locației întâlnirii cu butonul de invitație → gesturi și cadouri → jurnal → momentul împreună → calendarul personal.
- Cadourile stau pe două coloane, ca numele și prețurile să nu se mai înghesuie pe patru coloane de 140 de pixeli, iar bannerul de parteneră oficială este mai compact.
- Sunt schimbări de așezare și de stil: mecanica relațiilor, afecțiunea, încrederea, cadourile, întâlnirile, promisiunile și salvările rămân neschimbate.

## Actualizare v10.55.285

- Cele două casete de avantaj care se repetau au devenit una singură: „🎁 Beneficii ale relației". În ea stau, ca rânduri separate, statutul de parteneră oficială (când e cazul) și avantajul de carieră (scutul mediatic), cu etichetă de stare: ACTIV, CERE 55 ❤️ + 55 🛡️ sau DESTIN ÎMPLINIT.
- Avantajul nu mai apare și în profil, iar textul lui explicativ se păstrează neschimbat în blocul comun. Înainte de inițiere, blocul arată doar cerințele, deci informația despre cum se deblochează rămâne la vedere.
- Nota de progres către Capitolul Final se așază acum imediat sub beneficii, nu în capul panoului.
- Sunt schimbări de afișare: pragurile, efectele, deblocările și salvările rămân aceleași.

## Actualizare v10.55.286

- Centrul de Comandă primește „🔗 Lanțul săptămânii", un bloc care arată legăturile deja existente în motor, cu cifrele curente: energie → pregătirea meciului, stres → coeziunea vestiarului, buget → încrederea consiliului, relație → presă, etapă → suporteri.
- Fiecare legătură spune ce urmează din ea; când energia, stresul sau încrederea consiliului trec pragurile, rândul se colorează și textul explică de ce contează.
- Este doar citire de stare: nicio mecanică, formulă, salvare sau rezultat nu se schimbă. Scopul este să vadă jucătorul ce alege într-o zonă ajunge în alta, fără să caute prin ecrane.
- A doua tranșă (legături noi între mecanici) urmează separat.

## Actualizare v10.55.287

- Prima legătură nouă din ecosistem: oboseala și stresul mușcă din vestiar. La trecerea etapei, dacă energia scade sub 25 sau stresul ajunge la 60, coeziunea scade cu un punct pentru fiecare prag atins, cel mult două pe etapă. Se calculează din valorile de după etapă, deci o săptămână epuizantă se vede abia în etapa următoare.
- Legătura este anunțată, nu ascunsă: cardul „Lanțul săptămânii" arată stresul, energia și coeziunea curentă și explică exact ce urmează când pragurile sunt atinse.
- Nu s-au adăugat bonusuri de meci și nu s-a schimbat nicio formulă de rezultat. Plafonul de două puncte și pragurile sunt singurele reguli noi; salvările vechi se aplică din etapa următoare.

## Actualizare v10.55.288

- Meciul live are acum „⛶ Doar terenul", lângă comutatoarele de vizualizare. Cu el pornit, panoul de text din dreapta, bara de impuls/posesie și cronologia se retrag, iar terenul preia toată lățimea grilei și crește până la 72% din înălțimea ecranului.
- Indicațiile de bancă rămân la vedere în modul focus, fiind acțiuni de joc, nu text de citit.
- Terenul pornește și implicit mai sus: de la 330 la 360 de pixeli minim, cu 55% din înălțime pe desktop. Cartonașele TV din interiorul terenului sunt mai înguste, ca să acopere mai puțin din joc.
- Motorul, comentariul, reluările și tactica nu se schimbă; comutatorul afectează doar ce se vede.

## Actualizare v10.55.289

- „Contextul meciului" nu mai înșiră șapte carduri de text pe dashboard. Rămâne un singur rând — „🔍 Detalii premeci" — iar cardurile se deschid la cerere. Nimic nu se pierde: aceleași șapte secțiuni, aceleași cifre, doar la un clic distanță.
- Detaliile deschise au textul limitat la patru rânduri pe card, ca să rămână comparabile dintr-o privire.
- Cardul meciului următor primește o umbră mai pronunțată, ca ierarhia ecranului să pornească de la meci, nu de la rapoarte.
- Fără acordeoane: comutator, ca peste tot în joc.

## Actualizare v10.55.290

- Simularea rapidă lasă acum un ecou vizual pe dashboard: „🎬 Ecoul etapei N", cu scorul mare, o cronologie de 90 de minute pe care golurile apar în ordinea din meci (gazdele deasupra liniei, oaspeții dedesubt) și lista golurilor cu minutul, marcatorul, pasa de gol și echipa.
- Sub cronologie stau efectele etapei ca niște pastile: Consiliu, Galerie, Vestiar și jucătorul remarcat, cu semnul lor.
- Golurile sunt păstrate în salvare odată cu contextul etapei (`lastMatchContext.story`), deci ecoul rămâne și după ce închizi jocul.
- Marcajele și rândurile de gol apar în cascadă, ca o reluare scurtă; cu „mișcare redusă" pornit, animația dispare.
- Simularea nu înregistrează decât goluri — nu inventăm șuturi, posesie sau xG. Ecoul arată exact ce știe motorul.

## Actualizare v10.55.291

- Meciul live are acum „🪶 3D Lite", lângă 2D / 3D Live / Radio. În Lite: fără bloom, fără umbre, fără mediu PMREM și fără urme de ghete; pixel ratio maxim 1; ceață puțin mai densă; publicul e înjumătățit (~800 din ~1.600) și se animă la 600 ms în loc de 160–300 ms. Comutarea reface scena 3D (remount), motorul meciului nu se atinge.
- Lite pornește automat pe device slab: DPR ≥ 2,5 sau ≤ 4 nuclee (ca înainte), sau memorie ≤ 4 GB, sau GPU integrat/software (Intel, Mali, Adreno, PowerVR, SwiftShader/llvmpipe). Alegerea se păstrează în `localStorage` (`sm2627_3d_lite_v1`) și bate detectia; salvările de carieră nu se schimbă. Vederea implicită rămâne 2D (era deja).
- Sondă FPS la pornirea meciului: după a doua fereastră de 24 de cadre, dacă media trece de 30 ms/cadru și utilizatorul nu a ales explicit, Lite se activează singur și scena se reface. Prima fereastră e ignorată (compilarea shaderelor la pornire).
- Umbrele în modul complet: harta scade de la 2048 la 1024 px, iar `shadowMap.autoUpdate` e oprit — harta se reface doar în fazele cu mișcare (LIVE, faze fixe, sărbătoare gol, penalty-uri), nu la pauză sau la final. În Lite umbrele rămân oprite.
- Viteza 8x e acum reală și la FPS mic: plafonul de timp simulat pe cadru crește de la 0,128s la 0,5s (`_SM_SIM_MAX_PER_FRAME`), cu subtick-uri tot de max 0,008s. La 60 fps 8x înseamnă ~7,6 minute de joc pe secundă reală (~12s un meci), iar la 20 fps tot ~7,6 (înainte ~2,4). La 1x nu se schimbă nimic (~95s un meci). Plafonul de 0,5s rămâne ca anti-spirală: la FPS foarte mic motorul nu încearcă să recupereze tot timpul pierdut.
- Teste noi: `tools/3d-lite-test.js` (detecție, preferință persistată, buget de simulare și ritmul ceasului la 60/20/10 fps, umbre pe faze, cablarea în UI); `tools/3d-performance-test.js` și `tools/data-check.js` actualizate la noul comportament (184/184 verificări de date). Verificarea vizuală în browser real (cum arată Lite, cât de fluid e pe device slab) rămâne de făcut.

## Actualizare v10.55.292

- Șuturi de la marginea careului (16–22 m) mai dese: factor `_edge` (1,45 pentru SHO ≥ 75 sau mijlocași CM/AM/DM, 1,25 altfel) și o poartă de spațiu — de la 22 la 34 m se trage doar cu ≥ 3,5 m liber, altfel purtătorul continuă driblingul spre careu, unde poarta nu se mai aplică. Benzile 21,5–33 m au rămas la valorile de bază (creșterea lor intercepta purtătorii înainte să ajungă la margine). Comentariu distinct: „trage de la marginea careului (…m)".
- Finesse ca tip de șut de primă clasă: `FINESSE_CURL` e ales mai des — din unghi mai larg (|y−34| > 7,5 și viteză < 0,62, față de 0,52) sau de la 15–23 m de jucători cu SHO ≥ 75 / PAS ≥ 78 — cu efect vizibil (spinZ existent) și 3 variante de comentariu care se rotesc („șut plasat cu interiorul", „finesse cu efect spre colțul lung", „șut plasat, cu interiorul, spre vinclu"). Golurile din finesse au acum ramură proprie în `_registerGoal`, deci chiar devin `GOAL_FINESSE_CURVE`.
- Foarfecă / bicycle kick: tip nou de finalizare `GOAL_BICYCLE_KICK`, rar (~10% din finalizările aeriene eligibile din careu — minge la ≥ 0,9 m înălțime, SHO ≥ 76, PHY ≥ 72, poziții ST/CF/LW/RW/AM, niciodată portar), cu animație dedicată (kind `BICYCLE`, minge cu vz mare, puls de impact la intensitate maximă), comentariu („🚲 Foarfecă încercată…!") și card TV distinct. Golurile spectaculoase înlocuiesc goluri obișnuite, nu se adaugă: în 12 meciuri seedate media e 1,17 goluri/meci față de 1,25 la baseline.
- Bug latent reparat: `isHeader` / `isVolley` nu erau niciodată setate în `_pendingPlayContext`, deci clasificarea golurilor cu capul / din voleu în `_registerGoal` nu putea declanșa niciodată. Acum contextul le marchează (`isHeader:l`, `isVolley` din `kickAnim` VOLLEY, fără foarfecă), iar golurile cu capul din centrări (`GOAL_HEADER_CORNER` / `GOAL_DIVING_HEADER`) și cele din voleu (`GOAL_WING_WHIPPED_CROSS` / `GOAL_CUTBACK_VOLLEY`) se clasifică corect — în cele 12 meciuri seedate: 2 goluri cu capul, 3 din finesse (baseline: 0 și 0).
- Meci mai viu: pentru șuturile de la margine, finesse și foarfecă, puls de impact mai puternic (foarfeca: intensitate 1, față de ~0,35–0,92 la șuturile obișnuite) și comentariu variat, fără repetarea aceleiași fraze. Fără sisteme noi de mecanică și fără bonusuri ascunse de rezultat.
- Un singur mod 3D: butonul „🪶 3D Lite" a dispărut. Rămân trei butoane de vedere: „📐 2D Tactic", „🎥 3D" și „📻 Radio Live". Sub capotă, setările Lite sunt baza modului 3D unic (fără bloom, umbre oprite, 1024 px statice, public ~800, pixelRatio maxim 1, ceață densă). Calitatea adaptivă poate urca treptat (umbre + pixelRatio fără plafon) doar după 3 ferestre consecutive de 24 de cadre cu medie sub 12,5 ms/cadru (> 50 fps susținut) și coboară înapoi la încetinire. Preferința veche din `localStorage` (`sm2627_3d_lite_v1`) e migrată: „1" înseamnă că modul nu mai urcă niciodată la umbre; „0" sau absent lasă urcarea permisă.
- Teste noi/actualizate: `tools/shot-styles-test.js` (fragmente statice + clasificare deterministă a scenariilor de gol prin `_registerGoal` + simulare 12 meciuri seedate: margine 12,7% față de 9,9% baseline, goluri/meci 1,17 față de 1,25, foarfecă 0 goluri în 12 meciuri — rar, cum e proiectată); `tools/3d-lite-test.js` rescris pentru modul 3D unic; `tools/data-check.js` actualizat (195/195 verificări de date). Verificarea vizuală în browser real (cum arată modul 3D unic, dacă urcarea la umbre se simte, cum arată cardul TV la foarfecă) rămâne de făcut.
- Fix CI (anti-flake jsdom): `tools/dom-harness.js` — `launch()` așteaptă acum să apară primul buton randat, nu doar să se monteze `#root`; testele dădeau click pe „Semnează Contractul" înainte să existe butonul și picau intermitent (prima oară `academy-style-test`, apoi `transfer-clause-settlement-test`). Plus `waitFor` înainte de primul click în `academy-style-test.js`. Lanțul `npm test` trece local integral (270/270 smoke).
