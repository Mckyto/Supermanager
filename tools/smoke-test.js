#!/usr/bin/env node
/**
 * Smoke test pentru SuperManager 26/27.
 *
 * Încarcă public/index.html într-un DOM real (jsdom) și verifică fluxul
 * principal: boot → onboarding → tab-uri → meci live (cu pauza de la 45').
 *
 *   node tools/smoke-test.js            # tot (≈40s)
 *   node tools/smoke-test.js --no-match # fără meci (≈8s)
 *
 * Nu testează grafica/WebGL/audio — doar că jocul pornește și logica rulează.
 */
const { launch } = require('./dom-harness.js');
const resolveSupercup = require('./resolve-supercup-fixture');
const resolveStory = require('./resolve-story-fixture');

const SKIP_MATCH = process.argv.includes('--no-match');

const results = [];
let app;

function pass(name, extra = '') {
  results.push({ ok: true, name, extra });
  console.log(`  ✓ ${name}${extra ? ` — ${extra}` : ''}`);
}

function fail(name, extra = '') {
  results.push({ ok: false, name, extra });
  console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`);
}

function check(name, condition, extra = '') {
  if (condition) pass(name, extra);
  else fail(name, extra);
}

/** Minutul curent din banda live ("📺 LIVE 39'"). */
function liveMinute() {
  const match = app.text().match(/LIVE\s+(\d{1,3})\s*'/);
  return match ? Number(match[1]) : null;
}

/**
 * Penalty-ul interactiv oprește motorul în așteptarea alegerii jucătorului
 * (`setPiece.awaitingUser`): ceasul stă pe loc până când jucătorul alege
 * colțul, iar meciul nu mai ajunge singur la fluierul final. Testele aleg
 * varianta Auto din dialogul `data-sm-interactive-penalty`, ca meciul să
 * curgă mai departe — fără ea, așteptarea se termină la deadline cu faza
 * încă SET_PIECE.
 */
function resolvePenaltyDialog() {
  const dlg = app.document.querySelector('[data-sm-interactive-penalty]');
  if (!dlg) return false;
  const auto = [...dlg.querySelectorAll('button')].find((b) => /Auto/i.test(b.textContent || ''));
  if (!auto) return false;
  auto.click();
  return true;
}

async function scenarioBoot() {
  console.log('\n1. Boot');
  const { root, text, errors } = app;
  check('#root are conținut', root.childElementCount > 0, `${root.childElementCount} noduri`);
  check('ecranul de titlu e randat', /SUPERMANAGER 26\/27/i.test(text()));
  const viewport = app.document.querySelector('meta[name="viewport"]');
  const viewportContent = (viewport && viewport.getAttribute('content')) || '';
  check(
    'viewport-ul blochează micșorarea paginii, dar permite mărirea',
    /width=device-width/.test(viewportContent) && /minimum-scale=1/.test(viewportContent) &&
      /maximum-scale=5/.test(viewportContent) && /viewport-fit=cover/.test(viewportContent),
    viewportContent
  );
  check('fără erori la boot', errors.length === 0, errors[0]);
}

async function scenarioOnboarding() {
  console.log('\n2. Onboarding & start carieră');
  const { click, text } = app;

  check('lista de cluburi e vizibilă', /FCSB/.test(text()) && /Universitatea Craiova/.test(text()));
  check('arhetipuri de manager prezente', /Fost Internațional/.test(text()));

  const descs = [...app.document.querySelectorAll('button p')].filter((p) =>
    /Jucătorii te respectă|Începi cu reputație|Deblochezi opțiuni|Conducerea și suporterii/.test(p.textContent || '')
  );
  const clipped = descs.filter((p) => /line-clamp-2/.test(p.className));
  check('cele 4 arhetipuri au descriere proprie', descs.length === 4, `${descs.length} descrieri`);
  check(
    'descrierea arhetipului selectat e afișată integral',
    descs.length === 4 && clipped.length === 3,
    `${clipped.length} trunchiate din ${descs.length}`
  );

  const onboardingPortraits = [...app.document.querySelectorAll('button[aria-pressed] img[alt="Portret antrenor"]')];
  check('onboarding-ul nu mai cere alegerea unui portret', onboardingPortraits.length === 0, `${onboardingPortraits.length} portrete`);
  check('onboarding-ul revine la nume → dificultate → arhetipuri', !/Portretul Tău de Antrenor/.test(text()));

  if (!click(/Semnează Contractul/)) return fail('butonul „Semnează Contractul" există');
  pass('butonul „Semnează Contractul" apăsat');
  await resolveSupercup(app);

  const ok = await app.waitFor(/Pulsul SuperLigii/, 10000);
  check('dashboard-ul se încarcă', ok);
  const toolbar = app.document.querySelector('.sm-toolbar');
  const shell = app.document.querySelector('.sm-app-shell');
  check(
    'bara de unelte din header e un rând care se împachetează',
    !!toolbar && toolbar.className.includes('sm-toolbar'),
    toolbar ? toolbar.className : 'lipsă'
  );
  check('shell-ul aplicației umple ecranul', !!shell, shell ? shell.className.split(' ')[0] : 'lipsă');

  await app.sleep(1200);
  let savedCareer = null;
  try {
    savedCareer = JSON.parse(app.window.localStorage.getItem('sm2627_career_slot_1') || 'null');
  } catch {}
  const fxBoot = app.window.__smFix;
  const autoId = savedCareer && fxBoot && fxBoot.coachId ? fxBoot.coachId(savedCareer) : null;
  check('cariera nouă primește portret automat, fără să alegi', !!autoId && /^coach-\d{2}$/.test(autoId), String(autoId));
  check(
    'portretul automat nu e scris în salvare ca alegere',
    !(savedCareer && savedCareer.manager && savedCareer.manager.avatar && savedCareer.manager.avatar.photoId)
  );
  check(
    'portretul automat e stabil pentru același nume',
    !!autoId && !!fxBoot && autoId === fxBoot.coachId({ manager: { name: savedCareer.manager.name } }),
    autoId && savedCareer ? `${autoId} pentru „${savedCareer.manager.name}"` : ''
  );
  check('fără erori la intrarea în carieră', app.errors.length === 0, app.errors[0]);
}

async function scenarioTabs() {
  console.log('\n3. Secțiunile principale');
  const tabs = [
    { label: /Lot, Tabla XI/, expect: /Titulari|Tabla XI|Formație|Portar/i, name: 'Lot / Tabla XI' },
    { label: /Clasament & Etape/, expect: /Etapa|Sezon Regular|Puncte|Loc/i, name: 'Clasament & Etape' },
    { label: /Cupe, Europa/, expect: /Cupa|Europa|UEFA|Sezon/i, name: 'Cupe & Europa' },
    { label: /Mercato & Scouting/, expect: /Transfer|Jucători|Buget|Ofert/i, name: 'Mercato & Scouting' },
    { label: /Academie & Club/, expect: /Academie|Club|Stadion|Staff|Facilită/i, name: 'Academie & Club' },
    { label: /Viață &/, expect: /Viaț|Relați|Casă|Mașin/i, name: 'Viață & Relații' },
    { label: /^Centru Comandă/, expect: /Pulsul SuperLigii/i, name: 'Centru Comandă' },
  ];

  for (const tab of tabs) {
    const before = app.errors.length;
    if (!app.click(tab.label)) {
      fail(`${tab.name} — tab găsit`);
      continue;
    }
    await app.sleep(600);
    const rendered = tab.expect.test(app.text());
    const newErrors = app.errors.length - before;
    check(`${tab.name} se randează`, rendered && newErrors === 0, newErrors ? `erori: ${app.errors[before]}` : '');
  }
}

async function scenarioRosterFilters() {
  console.log('\n3c. Lotul: filtre rapide și sortare');
  const before = app.errors.length;
  if (!app.click(/Lot, Tabla XI/)) return fail('tab-ul Lot există');
  await app.sleep(600);
  const formationTitle = app.text().match(/Tabla Tactică — Primul 11 \(([^)]+)\)/);
  const previousFormation = formationTitle && formationTitle[1];
  const pickedFormation = app.click(/^4-2-1-3$/);
  await app.sleep(350);
  const slot = (role) => app.document.querySelector(`[data-sm-slot-role="${role}"]`);
  let rb = slot('RB'), lb = slot('LB'), rw = slot('RW'), lw = slot('LW');
  const left = el => el ? parseFloat(el.style.left) : NaN;
  check('4-2-1-3: fundașii și extremele au flancurile corecte pe tablă', pickedFormation && left(lb)<50 && left(rb)>50 && left(lw)<50 && left(rw)>50);
  const rbId = rb && rb.getAttribute('data-sm-slot-player'), lbId = lb && lb.getAttribute('data-sm-slot-player');
  if (rb && lb) {rb.click(); await app.sleep(150); lb.click();}
  await app.sleep(350);
  rb = slot('RB'); lb = slot('LB');
  check('după rocada titularilor, etichetele aparțin postului iar jucătorii chiar schimbă flancul',
    !!rb && !!lb && rb.getAttribute('data-sm-slot-player')===lbId && lb.getAttribute('data-sm-slot-player')===rbId && left(lb)<50 && left(rb)>50);
  const warnings = app.document.querySelector('[data-sm-position-warnings]');
  check('rocada greșită afișează avertisment și marchează postul pe tablă', !!warnings && !!app.document.querySelector('[data-sm-position-fit="out"]'));
  const suggested = warnings?.querySelector('button');
  if (suggested) {
    const beforeIds=[...app.document.querySelectorAll('[data-sm-slot-player]')].map(el=>el.getAttribute('data-sm-slot-player'));
    suggested.click(); await app.sleep(300);
    const afterIds=[...app.document.querySelectorAll('[data-sm-slot-player]')].map(el=>el.getAttribute('data-sm-slot-player'));
    check('sugestia de rezervă efectuează înlocuirea', afterIds.some((id,i)=>id!==beforeIds[i]));
  } else fail('sugestia de rezervă este disponibilă');
  check('banca explică prioritizarea fără a ascunde lotul', /primele șapte rezerve/.test(app.text()));
  app.click(/Auto-Selecție Optimă XI/);
  await app.sleep(250);
  check('auto-selecția păstrează sistemul ales manual', /Tabla Tactică — Primul 11 \(4-2-1-3\)/.test(app.text()));
  check('formula FCSB actuală se poate aplica explicit și în salvările existente', app.click(/FCSB • 4-2-3-1 actual/));
  await app.sleep(600);
  const state = JSON.parse(app.window.localStorage.getItem('sm2627_career_slot_1') || 'null');
  const club = state?.clubs.find(c=>c.id==='fcsb');
  const expected = ['Ștefan Târnovanu','Ronny Labonne','Joyskim Dawa','André Duarte','Luca Stancu','Karlo Muhar','Risto Radunović','Aymen Boutoutaou','David Miculescu','Meriton Korenica','Denis Drăguș'];
  const actual = (state?.lineupIds?.starters || []).map(id=>club?.players.find(p=>p.id===id)?.name);
  check('formula actuală fixează sistemul 4-2-3-1 și titularii pe posturile potrivite', state?.formation==='4-2-3-1' && expected.every((name,i)=>actual[i]===name), actual.join(', '));
  if (previousFormation && previousFormation !== '4-2-1-3') app.click(new RegExp(`^${previousFormation.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  await app.sleep(300);
  if (!app.click(/Lot Complet/)) return fail('sub-tab-ul Lot Complet există');
  await app.sleep(700);

  const grid = app.document.querySelector('[data-sm-roster]');
  const cards = () => [...(app.document.querySelector('[data-sm-roster]') || { children: [] }).children];
  const count = () => {
    const el = app.document.querySelector('[data-sm-count]');
    return el ? Number(el.getAttribute('data-sm-count')) : NaN;
  };
  check('lotul are grilă de jucători cu contor', !!grid && Number.isFinite(count()), `${count()} jucători`);
  const total = cards().length;
  check('contorul arată tot lotul la pornire', count() === total && total >= 18, `${count()} / ${total}`);
  const insights = app.document.querySelector('[data-sm-squad-insights]');
  const compare = insights?.querySelectorAll('select');
  if (compare?.length === 2 && compare[0].options.length > 2) {
    compare[0].value = compare[0].options[1].value;
    compare[0].dispatchEvent(new app.window.Event('change', {bubbles:true}));
    compare[1].value = compare[1].options[2].value;
    compare[1].dispatchEvent(new app.window.Event('change', {bubbles:true}));
    await app.sleep(150);
    check('comparația folosește cei doi jucători selectați', !!insights.querySelector('table') && insights.textContent.includes(compare[0].selectedOptions[0].textContent.split(' • ')[0]) && insights.textContent.includes(compare[1].selectedOptions[0].textContent.split(' • ')[0]));
    check('rotația explică recomandările fără schimbări automate', insights.textContent.includes('nu schimbă echipa'));
  } else fail('comparația permite selectarea a doi jucători');
  const profileTrigger = grid.querySelector('[data-sm-profile-trigger]');
  const playerNode = profileTrigger?.querySelector('[data-sm-player]');
  const player = playerNode ? JSON.parse(playerNode.dataset.smPlayer) : null;
  profileTrigger?.click();
  let profile = app.document.getElementById('sm-player-profile');
  check('cardul jucătorului deschide profilul corect', !!profile && !!player && profile.textContent.includes(player.name) && profile.textContent.includes('OVR '+player.ovr));
  check('profilul arată portretul și atributele', !!profile?.querySelector('img,svg') && profile.textContent.includes('Viteză:'));
  app.document.dispatchEvent(new app.window.KeyboardEvent('keydown', {key:'Escape',bubbles:true}));
  check('Escape închide profilul și revine la card', !app.document.getElementById('sm-player-profile') && app.document.activeElement === profileTrigger);
  profileTrigger?.click();profile=app.document.getElementById('sm-player-profile');
  profile?.querySelector('button')?.click();
  check('butonul închide profilul fără schimbarea lotului', !app.document.getElementById('sm-player-profile') && cards().length === total);
  const second = cards()[1]?.querySelector('[data-sm-profile-trigger]');
  const secondPlayer = second && JSON.parse(second.querySelector('[data-sm-player]').dataset.smPlayer);
  second?.click(); profile=app.document.getElementById('sm-player-profile');
  check('fiecare card deschide propriul profil', !!secondPlayer && secondPlayer.id !== player.id && profile?.textContent.includes(secondPlayer.name));
  profile?.querySelector('button')?.click();



  // filtrare pe poziție
  const gk = app.click(/^Portari$/);
  await app.sleep(400);
  const gkCount = cards().length;
  check('filtrarea pe poziție (Portari) reduce lista', gk && gkCount > 0 && gkCount < total, `${gkCount} portari din ${total}`);

  // filtru rapid: până în 21 de ani
  const youngBtn = app.document.querySelector('[data-sm-flag="young"]');
  if (youngBtn) youngBtn.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await app.sleep(400);
  const ages = cards().map((c) => Number((c.textContent || '').match(/(\d{2}) ani/)?.[1] || 0));
  check(
    'filtrul „Până în 21" lasă doar jucători de maximum 21 de ani',
    ages.length > 0 && ages.every((a) => a > 0 && a <= 21),
    `${ages.length} jucători: ${ages.join(', ')}`
  );
  check('filtrul rapid apare ca activ', youngBtn && youngBtn.getAttribute('aria-pressed') === 'true');

  // înapoi la tot lotul, apoi sortare după vârstă (crescător)
  const noneFlag = app.document.querySelector('[data-sm-flag="none"]');
  if (noneFlag) noneFlag.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  app.click(/^Toți$/);
  await app.sleep(500);
  check('„Toți" readuce lotul complet', cards().length === total, `${cards().length} / ${total}`);

  const select = app.document.querySelector('[data-sm-sort]');
  if (select) {
    select.value = 'age';
    select.dispatchEvent(new app.window.Event('change', { bubbles: true }));
    await app.sleep(400);
  }
  const sorted = cards().map((c) => Number((c.textContent || '').match(/(\d{2}) ani/)?.[1] || 0));
  check(
    'sortarea după vârstă pune cei mai tineri primii',
    sorted.length > 1 && sorted.every((a, i) => i === 0 || sorted[i - 1] <= a),
    sorted.slice(0, 6).join(', ')
  );

  // reset
  if (app.click(/^Resetează$/)) {
    await app.sleep(500);
    check('resetul readuce tot lotul', cards().length === total && count() === total, `${cards().length} / ${total}`);
    check(
      'resetul readuce sortarea după OVR',
      app.document.querySelector('[data-sm-sort]').getAttribute('data-sm-sort') === 'ovr'
    );
  } else {
    fail('butonul Resetează există');
  }
  check('fără erori la filtrele din lot', app.errors.length === before, app.errors[before]);
}

async function scenarioClubCoaches() {
  console.log('\n3b. Clasamentul fără pozele antrenorilor');
  const before = app.errors.length;
  if (!app.click(/^Centru Comandă/)) return fail('tab-ul Centru Comandă există');
  await app.sleep(600);
  const dashboard = app.document.querySelector('[data-sm-club-news]');
  check('centrul afișează jurnalul fără clasamentul duplicat',
    !!dashboard && !app.document.querySelector('[data-sm-standings-link]') && !app.document.querySelector('[data-sm-standings="dashboard"]'));
  if (!app.click(/Clasament & Etape/)) return fail('tab-ul Clasament există');
  await app.sleep(800);
  const league = app.document.querySelector('[data-sm-standings="league"]');
  const rows = league ? [...league.querySelectorAll('tbody tr')] : [];
  const coachTitles = league ? [...league.querySelectorAll('tbody tr span[title^="Antrenor: "]')].map(el => el.getAttribute('title')) : [];
  // Clubul utilizatorului (FCSB aici) arată numele antrenorului-jucător, nu numele real din catalog.
  const hasCoachTitle = !!league && !!league.querySelector('[title="Antrenor: Mister"]') &&
    coachTitles.length >= 8 && coachTitles.filter(title => title !== 'Antrenor: Mister').length >= 7;
  check('clasamentul oficial are echipe fără fotografii de antrenor',
    rows.length >= 8 && !league.querySelector('img[alt^="Antrenor "]'));
  check('numele cluburilor, stemele și punctele rămân vizibile',
    rows.length >= 8 && rows.every(row => row.cells.length === 9 && row.cells[1].textContent.trim() && row.cells[1].querySelector('svg, img') && row.cells[8].textContent.trim()));
  check('numele antrenorului rămâne disponibil în titlul clubului',
    hasCoachTitle);
  const fx = app.window.__smFix;
  check(
    'același club are mereu același antrenor',
    !!fx && fx.clubCoach('fcsb') === fx.clubCoach('fcsb') && fx.clubCoach('rapid') === fx.clubCoach('rapid') && ['coach-19','coach-20'].includes(fx.clubCoach('fcsb')) && ['coach-19','coach-20'].includes(fx.clubCoach('rapid')),
    fx ? `${fx.clubCoach('fcsb')} / ${fx.clubCoach('rapid')}` : ''
  );
  // v10.50.0 — chipuri cu fotografia reală a antrenorului, acolo unde există
  const realClubs = ['fcsb', 'rapid', 'cfr', 'craiova', 'dinamo', 'ucluj', 'farul', 'petrolul', 'sepsi', 'uta', 'corvinul', 'otelul', 'botosani', 'arges', 'voluntari', 'csikszereda', 'realmadrid', 'barcelona', 'mancity', 'arsenal', 'liverpool', 'inter', 'psg', 'bayern'];
  check(
    'chipul clubului folosește fotografia reală când e încărcată',
    !!fx && realClubs.every((id) => typeof fx.clubCoachReal === 'function' && fx.clubCoachReal(id)) &&
      realClubs.every((id) => /^data:image\/webp;base64,/.test(fx.clubCoachSrc(id)))
  );
  check(
    'numele real al antrenorului e disponibil pentru club',
    !!fx && fx.clubCoachName('fcsb') === 'Laurențiu Reghecampf' && fx.clubCoachName('rapid') === 'Daniel Pancu',
    fx ? `${fx.clubCoachName('fcsb')} / ${fx.clubCoachName('rapid')}` : ''
  );
  check(
    'cluburile fără fotografie reală cad pe galeria de 24',
    !!fx && !fx.clubCoachReal('club-inexistent') &&
      fx.clubCoachSrc('club-inexistent') === fx.coachSrc(fx.clubCoach('club-inexistent'))
  );
  check(
    'toate cele 24 de cluburi au acum fotografie reală',
    !!fx && realClubs.length === 24 && realClubs.every((id) => fx.clubCoachReal(id))
  );
  check('fără erori la clasament', app.errors.length === before, app.errors[before]);
}

async function scenarioFacilities() {
  console.log('\n4. Facilități, șantiere și costul deciziilor');
  const before = app.errors.length;
  const { window } = app;

  const fac = window.__smFac;
  check('funcțiile de cost sunt expuse în bundle', !!fac);
  if (fac) {
    const cost = [1, 2, 3].map((l) => fac.cost('hybridTurf', l, 'RO', 'realistic'));
    check('gazonul costă ×2, ×6, ×16 pe niveluri', cost.join('/') === '280000/840000/2240000', cost.join('/'));
    const total = ['hybridTurf', 'cryoClinic', 'vipStands', 'videoLab']
      .map((id) => [1, 2, 3].map((l) => fac.cost(id, l, 'RO', 'realistic')).reduce((a, b) => a + b, 0))
      .reduce((a, b) => a + b, 0);
    check('toate facilitățile la maxim costă peste 13 milioane', total > 13e6, `${(total / 1e6).toFixed(2)} mil. €`);
    check(
      'mentenanța e 2% din investiție (toate la nivel 4)',
      fac.upkeep({ hybridTurf: 4, cryoClinic: 4, vipStands: 4, videoLab: 4 }) === 266000,
      `${fac.upkeep({ hybridTurf: 4, cryoClinic: 4, vipStands: 4, videoLab: 4 })} €/lună`
    );
    const overrun = fac.plan('hybridTurf', 1, { leagueCode: 'RO', difficulty: 'realistic' }, () => 0.05);
    const delayed = fac.plan('hybridTurf', 1, { leagueCode: 'RO', difficulty: 'realistic' }, () => 0.15);
    const clean = fac.plan('hybridTurf', 1, { leagueCode: 'RO', difficulty: 'realistic' }, () => 0.9);
    check('20% din șantiere au depășire sau întârziere', overrun.cost > overrun.rounds * 0 && overrun.overrun && delayed.delay && !clean.overrun && !clean.delay);
    check('șantierul durează 7 etape (10 cu întârziere)', clean.rounds === 7 && delayed.rounds === 10, `${clean.rounds}/${delayed.rounds}`);
    const ticked = fac.tick({ hybridTurf: { to: 2, readyRound: 5 } }, { hybridTurf: 1, cryoClinic: 1, vipStands: 1, videoLab: 1 }, 5, []);
    check('nivelul crește doar la recepție', ticked.facilities.hybridTurf === 2 && !ticked.facilityWorks.hybridTurf);
    const early = fac.tick({ hybridTurf: { to: 2, readyRound: 5 } }, { hybridTurf: 1 }, 4, []);
    check('șantierul nu avansează nivelul înainte de termen', early.facilities.hybridTurf === 1);
    const career = {
      leagueCode: 'RO',
      userClubId: 'u',
      clubs: ['u', 'a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: id.toUpperCase(), league: 'RO', shortName: id.toUpperCase() })),
      calendar: [],
    };
    check('nivelul 4 e blocat fără loc de cupe europene', /top 3/.test(String(fac.gate(career, 4))), String(fac.gate(career, 4)).slice(0, 48));
  }

  if (!app.click(/Academie & Club/)) return fail('tab-ul Academie & Club există');
  await app.sleep(500);
  if (!app.click(/Stadion & Bilete/)) return fail('sub-tab-ul Stadion & Bilete există');
  await app.sleep(600);

  const panel = app.text();
  check('panoul afișează mentenanța lunară', /Mentenanță:/.test(panel));
  check('butonul arată costul și durata șantierului', /⬆️ Nivelul 2 • [\d.]+ € • 7 etape/.test(panel));
  check('riscul de șantier e anunțat', /12% depășire/.test(panel));

  const storage = window.localStorage;
  const readBudget = () => {
    for (let i = 0; i < storage.length; i += 1) {
      const raw = storage.getItem(storage.key(i));
      if (!raw || !/userClubId/.test(raw)) continue;
      try {
        const career = JSON.parse(raw);
        const club = (career.clubs || []).find((c) => c.id === career.userClubId);
        if (club) return club.budget;
      } catch { /* cheie care nu e carieră */ }
    }
    return null;
  };
  const budgetBefore = readBudget();
  check('butonul de modernizare e apăsat', app.click(/⬆️ Nivelul 2 • /));
  await app.sleep(700);
  const panelAfter = app.text();
  check('șantierul e anunțat în panou', /Șantier la Nivelul 2/.test(panelAfter), (panelAfter.match(/Șantier[^.]{0,70}/) || [])[0]);
  const budgetAfter = readBudget();
  check(
    'costul lucrării se scade din buget',
    budgetBefore === null || budgetAfter === null || budgetAfter <= budgetBefore - 220000,
    `${budgetBefore} → ${budgetAfter}`
  );
  check('al doilea șantier e blocat', /Un singur șantier activ/.test(app.text()));
  check('fără erori în panoul de facilități', app.errors.length === before, app.errors[before]);

  const tixBefore = readBudget();
  app.click(/Bilete Populare/);
  await app.sleep(600);
  const tixAfter = readBudget();
  check(
    'schimbarea politicii de bilete costă bani',
    tixBefore === null || tixAfter === null || tixAfter < tixBefore,
    `${tixBefore} → ${tixAfter}`
  );
  check('fără erori după schimbarea biletelor', app.errors.length === before, app.errors[before]);

  app.click(/Centru Comandă/);
  await app.sleep(400);
}

async function scenarioMatch() {
  console.log('\n5. Meci live');
  const before = app.errors.length;
  if (!app.click(/Intră în Meci/)) return fail('butonul „Intră în Meci" există');
  pass('intrare în meci');
  await app.sleep(1200);

  check('panoul de meci e afișat', /Adrenalină pe Gazon|LIVE/.test(app.text()));

  check('modul Radio Live înlocuiește Highlights 3D', app.click(/Radio Live/) && !app.labels().some(label => /Highlights 3D/.test(label)));
  await app.sleep(500);
  const radio = app.document.querySelector('[data-sm-radio]');
  check('Radio Live afișează doar subtitrarea, fără lista fazelor', !!radio && !!radio.querySelector('[aria-live]') && !radio.querySelector('button') && !/Comentariu de meci|Faze importante/.test(radio.textContent));
  check('subtitrarea radio folosește comentariul motorului', radio && radio.textContent === (app.window.__smEngine.getSnapshot().liveCommentary?.text || 'În așteptarea comentariului live…'));
  // Forțăm toate suprapunerile care pot acoperi subtitrarea, fără a modifica motorul.
  const radioEngine = app.window.__smEngine;
  const originalSnapshot = radioEngine.getSnapshot;
  radioEngine.getSnapshot = function () {
    return {...originalSnapshot.call(this), phase:'LIVE', minute:80, score:{home:0,away:0},
      banner:'BANNER TEST', replay:{active:true,speed:0.7},
      tvBroadcastCard:{kind:'CARD',cardColor:'RED',min:80,playerName:'JUCĂTOR TEST',clubShort:'TST'},
      activeTouchlineDilemma:{title:'DECIZIE TEST',text:'Test',options:[]},
      liveCommentary:{text:'SUBTITRARE TEST',min:80}};
  };
  await app.sleep(600);
  const pitch = app.document.querySelector('[data-sm-radio]')?.parentElement;
  check('radio nu suprapune bannere, replay, cartonașe sau alte controale peste subtitrare', !!pitch && pitch.textContent.trim() === 'SUBTITRARE TEST' && !pitch.querySelector('[data-sm-replay], [data-sm-vignette], button'));
  app.click(/2D Tactic/);
  await app.sleep(500);
  check('suprapunerile rămân disponibile în 2D', !!app.document.querySelector('[data-sm-replay]') && /BANNER TEST/.test(app.text()) && /JUCĂTOR TEST/.test(app.text()));
  radioEngine.getSnapshot = originalSnapshot;
  await app.sleep(800);
  check('revenirea la 2D păstrează motorul meciului' , !app.document.querySelector('[data-sm-radio]') && !!app.window.__smEngine);
  // viteză maximă ca testul să dureze puțin
  app.click(/^8x$/);

  const startMinute = liveMinute();
  let laterMinute = startMinute;
  for (let i=0; i<12 && (laterMinute === null || laterMinute <= startMinute); i++) {
    await app.sleep(500);
    resolvePenaltyDialog();
    laterMinute = liveMinute();
  }
  check(
    'ceasul meciului avansează',
    startMinute !== null && laterMinute !== null && laterMinute > startMinute,
    `${startMinute}' → ${laterMinute}'`
  );

  // v10.50.0 — reluarea golului (badge REPLAY peste teren, în 2D și 3D)
  const replayErrors = app.errors.length;
  let armCalls = 0;
  const engine = app.window.__smEngine;
  check('motorul de meci e expus pentru teste', !!engine);
  if (engine) {
    // Schimbarea formației live reașază titularii fără a schimba persoanele sau starea lor.
    const roles = ['GK','RB','CB','CB','LB','DM','DM','AM','RW','LW','ST'];
    const shuffled = roles.map((pos,i)=>({id:'test-'+i,pos,role:pos,linePos:pos==='GK'?'GK':['RB','CB','LB'].includes(pos)?'DF':['DM','AM'].includes(pos)?'MF':'FW',ovr:75,fitness:95,morale:80,redCard:i===2}));
    [shuffled[1],shuffled[10]]=[shuffled[10],shuffled[1]];
    const fakeMatch = {homeFormation:'4-3-3',homePlayers:shuffled};
    engine.setFormation.call(fakeMatch,'home','4-2-3-1');
    check('schimbarea formației live repoziționează titularii după post și păstrează eliminarea', fakeMatch.homePlayers.every((p,i)=>p.pos===roles[i]) && fakeMatch.homePlayers.find(p=>p.id==='test-2').redCard && new Set(fakeMatch.homePlayers.map(p=>p.id)).size===11);
    [fakeMatch.homePlayers[1],fakeMatch.homePlayers[10]]=[fakeMatch.homePlayers[10],fakeMatch.homePlayers[1]];
    engine.setFormation.call(fakeMatch,'home','4-2-3-1');
    check('resetarea aceleiași formații păstrează alegerile manuale', fakeMatch.homePlayers[1].id==='test-10');
    // Motor separat: exercităm metodele reale fără să alterăm meciul în curs.
    const makeDecisionEngine = () => {
      const e = Object.create(Object.getPrototypeOf(engine));
      Object.assign(e, { minute: 10, homeTactics: {mentality:'balanced', width:'normal', passing:'mixed', pressing:'medium', defLine:'normal', tackling:'normal'}, awayTactics: {}, homeBonus: 2, awayBonus: 1, managerPlanEffect: {home:null,away:null}, activeShout:{home:null,away:null}, shoutCooldownUntil:{home:0,away:0}, events:[], userSide:'home', score:{home:0,away:0}, homeClub:{name:'Gazde',shortName:'GAZ'}, awayClub:{name:'Oaspeți',shortName:'OAS'}, decisionContext:{managerCharisma:60}, coachReactionCount:0, homePlayers:[], awayPlayers:[] });
      e._pushHighlight = () => {}; e._addMomentum = () => {};
      return e;
    };
    const decision = makeDecisionEngine();
    const originalShift = decision._getTacticalShift('home');
    decision.applyManagerPlan('home', 'direct', {mentality:'attacking',width:'wide',passing:'direct',pressing:'high',defLine:'high'}, 60, 'Angajări rapide');
    const shift = decision._getTacticalShift('home');
    check('planul rapid modifică pasele, poziționarea și presingul motorului', decision.homeTactics.passing === 'direct' && shift.shiftX > originalShift.shiftX && shift.widthScale > originalShift.widthScale && shift.pressRadius > originalShift.pressRadius);
    check('planul rapid adaugă bonus la execuții', decision._getTeamBonus('home') > 2 && decision._getTeamBonus('away') === 1);
    decision.minute = 20;
    check('bonusul planului expiră după 10 minute fără a șterge tactica', decision._getTeamBonus('home') === 2 && decision.homeTactics.passing === 'direct');
    const shouts = [
      ['push_forward', 'mentality', 'ultra_attacking'], ['tighten_up', 'defLine', 'deep'],
      ['calm_down', 'tackling', 'cautious'], ['demand_more', 'pressing', 'high']
    ];
    check('indicațiile de pe bancă schimbă tacticile efective', shouts.every(([id,key,val]) => {
      const e = makeDecisionEngine(); const result = e.triggerShout('home', id);
      return result.ok && e._getEffectiveTactics('home')[key] === val && !e.triggerShout('home', id).ok && (e.minute = 23, e._getEffectiveTactics('home')[key] !== val);
    }));
    const encourage = makeDecisionEngine();
    const response = encourage.triggerShout('home', 'encourage');
    check('încurajarea produce o reacție reală, inclusiv rezultat neutru', response.ok && /Impuls|neschimbat/.test(response.note) && (encourage.homeBonus === 2 || encourage.homeBonus > 2));
    let buffered = 0;
    for (let i = 0; i < 40 && buffered < 20; i += 1) {
      await app.sleep(250);
      buffered = (engine._replayBuf || []).length;
    }
    check('motorul înregistrează faze pentru reluare', buffered >= 20, `${buffered} cadre`);
    // Reluarea este o vedere separată: nu poate muta mingea sau jucătorii live.
    const replayTest = Object.create(Object.getPrototypeOf(engine));
    const hp = { id:'h', x:80, y:30, facing:1, vx:4, vy:2 };
    const ap = { id:'a', x:25, y:20, facing:2, vx:-3, vy:1 };
    Object.assign(replayTest, { homePlayers:[hp], awayPlayers:[ap], ball:{ x:90, y:34, z:1, vx:12, vy:3, spinZ:2, owner:hp }, _replay:{ t:0, delay:0, dur:3.1, frames:[{ids:['h','a'],p:[10,11,0,20,21,0],b:[15,16,0,0]},{ids:['a','h'],p:[40,41,0,30,31,0],b:[35,36,2,1]}] } });
    const liveBefore = JSON.stringify({hp,ap,ball:replayTest.ball});
    replayTest._tickReplay(1.55);
    const view = replayTest._getRenderState();
    check('reluarea nu modifică fizica sau posesia din motorul live', JSON.stringify({hp,ap,ball:replayTest.ball}) === liveBefore);
    check('reluarea interpolează jucătorii după identitate și mingea doar pentru afișare', Math.abs(view.homePlayers[0].x-20)<0.001 && Math.abs(view.awayPlayers[0].x-30)<0.001 && Math.abs(view.ball.x-25)<0.001 && view.ball.owner===null);
    replayTest._tickReplay(1.55);
    check('la finalul reluării se revine la starea live nemodificată', replayTest._getRenderState() === replayTest && JSON.stringify({hp,ap,ball:replayTest.ball}) === liveBefore);
    const speedEngine = new engine.constructor({ homeClub:engine.homeClub, awayClub:engine.awayClub, homeStarters:engine.homePlayers.map(p=>({...p})), awayStarters:engine.awayPlayers.map(p=>({...p})), weather:engine.weather });
    speedEngine.phase='GOAL_CELEBRATION'; speedEngine.phaseTimer=4; speedEngine.lastConcededSide='away';
    speedEngine._replay={t:0,delay:.5,dur:3.1,frames:[{ids:[],p:[],b:[0,0,0,0]},{ids:[],p:[],b:[0,0,0,0]}]};
    for(let i=0;i<50;i++) speedEngine.step(.05,8);
    check('la viteză mare meciul nu reîncepe în timpul reluării automate', speedEngine.phase==='GOAL_CELEBRATION' && speedEngine.replayActive && Math.abs(speedEngine.phaseTimer-1.5)<0.1);
    for(let i=0;i<35 && speedEngine.phase!=='LIVE';i++) speedEngine.step(.05,8);
    check('după reluare meciul reîncepe normal', speedEngine.phase==='LIVE' && !speedEngine.replayActive, `${speedEngine.phase} / ${speedEngine.phaseTimer}`);
    const replayTiming = Object.create(Object.getPrototypeOf(engine));
    Object.assign(replayTiming, { phase:'LIVE', homePlayers:[{id:'h',x:0,y:0}], awayPlayers:[], ball:{x:0,y:0,z:0,spinZ:0} });
    for(let i=0;i<48;i++) replayTiming._recordReplayFrame(.05,.128);
    replayTiming._startReplay();
    check('reluarea rămâne cu încetinitor și afișează durata fizică reală la 8x', replayTiming._replay.frames.at(-1).t-replayTiming._replay.frames[0].t<=2.1 && replayTiming._replay.speed<1);
    // Scenă controlată: nu depindem de pauza sau de o fază aleatorie din meciul live.
    engine.phase = 'GOAL_CELEBRATION'; engine.phaseTimer = 4; engine.lastConcededSide = 'away';
    engine._startReplay({source:'CORNER',side:'home',minute:23,score:{...engine.score}});
    await app.sleep(1100);
    check('reluarea pornește automat și apare badge-ul REPLAY', !!app.document.querySelector('[data-sm-replay]'));
    check('reluarea explică sursa fazei fără a afirma cauzalitate', /Corner.*23.*nu cauza golului/.test(app.document.querySelector('[data-sm-replay-context]')?.textContent||''));
    const snap = engine.getSnapshot();
    check(
      'reluarea e marcată în snapshot (viteză + progres)',
      !!snap.replay && snap.replay.active === true && typeof snap.replay.progress === 'number' && !!(snap.replay.speed > 0),
      snap.replay ? `${snap.replay.speed}× / ${Math.round(snap.replay.progress * 100)}%` : 'lipsă'
    );
    const x1 = engine.homePlayers[3].x;
    const y1 = engine.homePlayers[3].y;
    await app.sleep(700);
    const moved = engine.homePlayers[3].x !== x1 || engine.homePlayers[3].y !== y1 || !!engine.replayActive;
    check('jucătorii se mișcă în reluare', moved);
    let ended = false;
    for (let i = 0; i < 24 && !ended; i += 1) {
      await app.sleep(250);
      if (!app.document.querySelector('[data-sm-replay]')) ended = true;
    }
    check('reluarea se termină singură și meciul reia', ended);
    check('indiciul reluării dispare la revenirea live', !app.document.querySelector('[data-sm-replay-context]'));

    // v10.53.0 — eroarea de prim control (pasă rapidă + tehnică slabă)
    const weak = engine.homePlayers[5];
    const strong = engine.homePlayers[6];
    const weakDri = weak.dri;
    const strongDri = strong.dri;
    let looseWeak = 0;
    for (let i = 0; i < 200; i += 1) {
      weak.dri = 45;
      engine.ball.owner = weak;
      engine._firstTouch(weak, 26);
      if (!engine.ball.owner) looseWeak += 1;
    }
    let looseStrong = 0;
    for (let i = 0; i < 200; i += 1) {
      strong.dri = 92;
      engine.ball.owner = strong;
      engine._firstTouch(strong, 8);
      if (!engine.ball.owner) looseStrong += 1;
    }
    weak.dri = weakDri;
    strong.dri = strongDri;
    engine.ball.owner = null;
    check('prim control: pasa rapidă la tehnică slabă scapă mingea', looseWeak > 15, `${looseWeak}/200`);
    check('prim control: tehnica bună la pasă lentă nu scapă mingea', looseStrong < 12, `${looseStrong}/200`);
  }
    // v10.54.0 — un-doi (dubla pasă)
    const oneTwoErrors = app.errors.length;
    const cm = engine.homePlayers.find((p) => p.pos === 'CM') || engine.homePlayers[3];
    const rw = engine.homePlayers.find((p) => p.pos === 'RW') || engine.homePlayers[6];
    // Testăm o fază validă, nu pozițiile aleatorii din meciul live.
    const armEngine = Object.create(engine);
    armEngine._activePlayers = () => [];
    const passer = {...cm, x:40, y:34, redCard:false};
    const receiver = {...rw, x:50, y:34, redCard:false};
    let armed = 0;
    for (let i = 0; i < 200; i += 1) {
      armEngine._oneTwo = null;
      armEngine._oneTwoLockMin = 0;
      armEngine.activePass = { kind: 'GROUND', peakZ: 0.05 };
      armEngine._maybeArmOneTwo(passer, receiver);
      if (armEngine._oneTwo) armed += 1;
    }
    check('un-doi: pasa scurtă pe culoar poate arma dubla pasă', armed > 20 && armed < 200, `${armed}/200`);
    // scenă deterministă: alergătorul și cel care dublează stau într-o zonă liberă, la 9 m
    const oppAll = engine.awayPlayers.filter((p) => !p.redCard);
    let spot = { x: 52.5, y: 34 };
    let best = -1;
    for (let gx = 24; gx <= 80; gx += 4) {
      for (let gy = 10; gy <= 58; gy += 4) {
        let near = 99;
        for (const o of oppAll) near = Math.min(near, Math.hypot(o.x - gx, o.y - gy));
        if (near > best) { best = near; spot = { x: gx, y: gy }; }
      }
    }
    const savedX = { cm: cm.x, rw: rw.x, rwY: rw.y };
    const savedOffside = engine.offsideLines.awayDefX;
    const dirHome = cm.side === 'home' ? 1 : -1;
    rw.x = spot.x;
    rw.y = spot.y;
    cm.x = spot.x - 9 * dirHome;
    cm.y = spot.y;
    engine.offsideLines = { ...engine.offsideLines, awayDefX: cm.side === 'home' ? 104 : engine.offsideLines.awayDefX };
    engine._oneTwo = null;
    engine._oneTwoLockMin = 0;
    engine.activePass = null;
    engine.ball.owner = rw;
    engine.ball.x = rw.x;
    engine.ball.y = rw.y;
    const oneTwoBefore = engine._oneTwoCount || 0;
    engine._oneTwo = {
      passerId: cm.id,
      receiverId: rw.id,
      side: rw.side,
      fromX: cm.x - 4 * dirHome,
      fromY: cm.y,
      until: engine.minute + 2
    };
    const returned = engine._oneTwoReturn(rw, cm.id);
    check(
      'un-doi: mingea se întoarce la alergător, nu rămâne la cel care a dublat',
      returned === true && !!engine.activePass && engine.activePass.receiverId === cm.id &&
        engine.activePass.passerId === rw.id && !engine._oneTwo,
      engine.activePass ? engine.activePass.kind : `fără pasă (cel mai liber punct: ${best.toFixed(1)} m)`
    );
    check(
      'un-doi: se anunță în banner și în relatare, cu impuls',
      /UN-DOI/.test(engine.banner || '') && (engine._oneTwoCount || 0) === oneTwoBefore + 1 &&
        engine.events.slice(0, 3).some((e) => /un-doi/i.test(e.text || ''))
    );
    engine.activePass = null;
    engine.ball.owner = null;
    engine._oneTwo = {
      passerId: cm.id,
      receiverId: rw.id,
      side: rw.side,
      fromX: cm.x + 6 * dirHome,
      fromY: cm.y,
      until: engine.minute + 2
    };
    check('un-doi: nu se declanșează dacă alergătorul nu avansează', engine._oneTwoReturn(rw, cm.id) === false);
    engine._oneTwo = null;
    engine._oneTwoLockMin = 0;
    engine.activePass = null;
    engine.ball.owner = null;
    cm.x = savedX.cm;
    rw.x = savedX.rw;
    rw.y = savedX.rwY;
    engine.offsideLines = { ...engine.offsideLines, awayDefX: savedOffside };
    check('un-doi: fără erori', app.errors.length === oneTwoErrors, app.errors[oneTwoErrors]);

    // cârligul din _passBall e legat: numără pasele reale din meci
    const armOrig = engine._maybeArmOneTwo.bind(engine);
    engine._maybeArmOneTwo = (a, b) => { armCalls += 1; return armOrig(a, b); };
  check('reluarea nu produce erori', app.errors.length === replayErrors, app.errors[replayErrors]);

  // schimbarea pozițiilor în timpul meciului (v10.38.0)
  const beforeTactics = app.errors.length;
  if (app.click(/^\s*Tactică\s*$/)) {
    await app.sleep(600);
    const tacticsText = app.text();
    check('tab-ul Tactică se deschide în meci', /Sistem de Joc Live/.test(tacticsText) && app.errors.length === beforeTactics);
    check('instrumentul de schimbare a pozițiilor există', /Schimbă poziţiile în timpul meciului/.test(tacticsText));
    const selects = [...app.document.querySelectorAll('select')].filter((sel) => /Jucător [AB]/.test(sel.textContent || ''));
    check('schimbul are două selectoare de jucători', selects.length >= 2, `${selects.length} selectoare`);
    if (selects.length >= 2) {
      const [selA, selB] = selects;
      const pick = (el, idx) => {
        el.value = el.options[idx].value;
        const Win = app.window;
        el.dispatchEvent(new (Win.Event || Event)('change', { bubbles: true }));
      };
      pick(selA, 1);
      await app.sleep(150);
      pick(selB, 2);
      await app.sleep(250);
      const beforeSwap = app.errors.length;
      if (app.click(/Schimbă poziţiile/)) {
        await app.sleep(500);
        check(
          'schimbul de poziții confirmă adaptarea −12%',
          /Pozițiile au fost schimbate/.test(app.text()) && /−12%/.test(app.text()) && app.errors.length === beforeSwap
        );
      } else {
        fail('butonul de schimbare a pozițiilor există');
      }
    }
  } else {
    fail('tab-ul Tactică există în meci');
  }

  // meciul trebuie să curgă fără popup-uri de decizie
  const DECIZII = /Corecții Tactice pe Tablă|Dialog 1-la-1|Analiza Secundului|Pericol de Eliminare|Ultimele 15 Minute|Gestionare Efort|Protejarea Avantajului/;
  let decizieInMeci = null;
  let halftimeText = null;
  // Așteptăm după timp real, nu după numărul de încercări: rulerele lente pot întârzia prima repriză.
  // Citim tot documentul doar din când în când, ca buclele să nu încetinească meciul.
  const halfDeadline = Date.now() + 90000;
  let halfTicks = 0;
  while (!halftimeText && Date.now() < halfDeadline) {
    await app.sleep(250);
    resolvePenaltyDialog();
    if (engine && engine.phase === 'HALFTIME') { halftimeText = app.text(); break; }
    if (halfTicks % 4 === 0) {
      const t = app.text();
      if (!decizieInMeci && DECIZII.test(t)) decizieInMeci = (t.match(DECIZII) || [])[0];
      if (/Vestiar la Pauză/.test(t)) halftimeText = t;
    }
    halfTicks += 1;
  }
  if (!halftimeText) {
    const t = app.text();
    if (/Vestiar la Pauză/.test(t)) halftimeText = t;
  }
  check('pauza de la 45\' apare', !!halftimeText);
  check('nicio decizie în timpul meciului', !decizieInMeci, decizieInMeci || 'curat');
  check('pauza nu cere decizii', !!halftimeText && !DECIZII.test(halftimeText));
  if (halftimeText) {
    const board = app.document.querySelector('[data-sm-halftime-board]');
    const side = engine.userSide;
    const team = () => side === 'home' ? engine.homePlayers : engine.awayPlayers;
    const bench = () => side === 'home' ? engine.homeBench : engine.awayBench;
    check('la pauză apare tabla cu titularii și rezervele echipei controlate', !!board && board.querySelectorAll('[data-sm-halftime-player]').length === team().length && board.querySelectorAll('[data-sm-halftime-bench]').length === bench().length);
    const beforeScore = JSON.stringify(engine.score), pair = team().filter(p => !p.redCard && p.pos !== 'GK').slice(0,2);
    if (board && pair.length === 2) {
      const [first,second] = pair, firstAnchor = [first.anchorX,first.anchorY], secondAnchor = [second.anchorX,second.anchorY];
      board.querySelector(`[data-sm-halftime-player="${first.id}"]`).click();
      await app.sleep(120);
      board.querySelector(`[data-sm-halftime-player="${second.id}"]`).click();
      await app.sleep(150);
      check('rocada de pe tabla de pauză schimbă pozițiile reale în motor', first.anchorX===secondAnchor[0] && first.anchorY===secondAnchor[1] && second.anchorX===firstAnchor[0] && second.anchorY===firstAnchor[1]);
      const target = team().find(p => !p.redCard && p.pos!=='GK'), reserve = bench().find(p=>p.pos!=='GK'), used = engine.subsUsed[side];
      if (target && reserve) {
        board.querySelector(`[data-sm-halftime-player="${target.id}"]`).click();
        await app.sleep(120);
        board.querySelector(`[data-sm-halftime-bench="${reserve.id}"]`).click();
        await app.sleep(150);
        check('schimbarea de la pauză este efectuată în meci și consumă o rezervă', team().some(p=>p.id===reserve.id) && !team().some(p=>p.id===target.id) && engine.subsUsed[side]===used+1);
      } else fail('există titular și rezervă pentru testul schimbării');
      const system = board.querySelector('select[aria-label="Sistem de joc la pauză"]');
      if (system) {
        system.value='4-4-2'; system.dispatchEvent(new app.window.Event('change',{bubbles:true}));
        await app.sleep(150);
        check('sistemul schimbat la pauză ajunge în motor', (side==='home'?engine.homeFormation:engine.awayFormation)==='4-4-2' && JSON.stringify(engine.score)===beforeScore);
      } else fail('există selectorul de sistem la pauză');
    } else fail('tabla are titulari pentru rocadă');
    if (app.click(/Începe Repriza a Doua/)) {
      await app.sleep(2500);
      const afterResume = liveMinute();
      check('repriza a doua reia jocul', afterResume === null || afterResume >= 45, `${afterResume}'`);
      check('schimbările făcute la pauză rămân active în repriza a doua', (side==='home'?engine.homeFormation:engine.awayFormation)==='4-4-2' && engine.subsUsed[side]>=1 && !app.document.querySelector('[data-sm-halftime-board]'));

      // până la fluierul final, ca să verificăm reacția jucătorului
      let finalText = null;
      // Rulerele CI sunt mult mai lente: așteptăm după timp real, nu după numărul de încercări,
      // și citim tot documentul doar din când în când (DOM-ul jocului este mare).
      app.click(/^8x$/);
      let lastMinute = null;
      let stall = 0;
      const deadline = Date.now() + 150000;
      for (let i = 0; finalText === null && Date.now() < deadline; i += 1) {
        await app.sleep(300);
        resolvePenaltyDialog();
        const phase = engine.phase;
        if (phase === 'FULLTIME' || app.document.querySelector('.sm-fulltime-card')) {
          finalText = app.text();
          break;
        }
        if (i % 4 === 0) {
          const t = app.text();
          if (!decizieInMeci && DECIZII.test(t)) decizieInMeci = (t.match(DECIZII) || [])[0];
        }
        const minute = Number(engine.minute) || 0;
        stall = lastMinute !== null && Math.abs(minute - lastMinute) < 0.05 ? stall + 1 : 0;
        lastMinute = minute;
        if (stall >= 10) {
          if (phase === 'HALFTIME') app.click(/Începe Repriza a Doua/);
          else app.click(/^8x$/);
          stall = 0;
        }
      }
      check('meciul ajunge la fluierul final', !!finalText, finalText ? '' : `fază ${engine.phase} • minut ${Math.round(Number(engine.minute) || 0)}`);
      if (finalText) {
        const review=app.document.querySelector('[data-sm-conceded-review]');
        const conceded=engine.score[side==='home'?'away':'home'];
        check('analiza prudentă a golurilor primite apare la final', !!review && review.textContent.includes(`Goluri primite: ${conceded}`) && review.textContent.includes('sursă'));
        app.click(/Continuă în Carieră/);
        await app.sleep(2500);
        const reaction = (app.text().match(/🗣️[^]{0,220}/) || [])[0] || '';
        check('după meci apare reacția unui jucător', /🗣️/.test(reaction), reaction.slice(0, 60));
        // scorul e scris în chiar textul reacției: „după FCSB 1-0 CSI:”
        const score = reaction.match(/după\s+(\S+)\s+(\d+)\s*-\s*(\d+)\s+(\S+?):/);
        if (score) {
          const [home, away] = [Number(score[2]), Number(score[3])];
          const userIsHome = /^FCSB$/i.test(score[1]);
          const mine = userIsHome ? home : away;
          const theirs = userIsHome ? away : home;
          const expected = mine === theirs
            ? /Un punct luat|Am controlat jocul|Echilibru pe tabelă/
            : mine > theirs
            ? /Am dat totul pentru culori|Așa arată o echipă|Vestiarul e sudat/
            : /Ne asumăm înfrângerea|Am greșit în momentele-cheie|Durere mare în vestiar/;
          check(
            'reacția se potrivește cu rezultatul',
            expected.test(reaction),
            `${score[1]} ${home}-${away} → ${expected.source.slice(0, 40)}`
          );
        } else {
          fail('scorul apare în reacție', reaction.slice(0, 80));
        }
      }
    } else {
      fail('butonul „Începe Repriza a Doua" există');
    }
  }

  check('un-doi: mecanismul e legat de pasele din meciul real', armCalls > 0, `${armCalls} pase`);
  check('fără erori în timpul meciului', app.errors.length === before, app.errors[before]);
}

async function scenarioAccessibility() {
  console.log('\n9. Accesibilitate');
  const { document, window } = app;

  // fontul minim: clasele utilitare mici nu mai coboară sub 12px
  const probe = document.createElement('span');
  probe.className = 'text-[10px]';
  document.body.appendChild(probe);
  const small = parseFloat(window.getComputedStyle(probe).fontSize) || 0;
  probe.className = 'text-[9px]';
  const smallest = parseFloat(window.getComputedStyle(probe).fontSize) || 0;
  probe.remove();
  check('niciun text sub 12px', small >= 12 && smallest >= 12, `${smallest}px / ${small}px`);

  const buttons = [...document.querySelectorAll('button')];
  const accName = (b) => (b.getAttribute('aria-label') || (b.textContent || '').trim() || b.getAttribute('title') || '');
  check(
    'fiecare buton are nume accesibil',
    buttons.length > 0 && buttons.every(accName),
    `${buttons.filter((b) => !accName(b)).length} fără nume din ${buttons.length}`
  );
  check(
    'butoanele doar cu iconiță au aria-label',
    buttons.filter((b) => !(b.textContent || '').trim()).every((b) => b.getAttribute('aria-label')),
    'lipsă aria-label'
  );

  const images = [...document.querySelectorAll('img')];
  check(
    'fiecare imagine are atribut alt',
    images.length > 0 && images.every((i) => i.hasAttribute('alt')),
    `${images.filter((i) => !i.hasAttribute('alt')).length} fără alt din ${images.length}`
  );

  const css = [...document.querySelectorAll('style')].map((s) => s.textContent || '').join('\n');
  check('mișcarea redusă e respectată (prefers-reduced-motion)', /prefers-reduced-motion/.test(css));
  check('limba documentului e română', document.documentElement.lang === 'ro', document.documentElement.lang);
}

async function scenarioPhone() {
  console.log('\n6. Telefon: taxe, ceartă și expirare');
  const KEY = 'sm2627_career_slot_1';
  const read = () => {
    try {
      const raw = app.window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  };
  const before = app.errors.length;
  await resolveStory(app);
  // Confirmarea poate opri simularea înainte de a expira mesajele.
  const previous = read(), originalConfirm = app.window.confirm;
  const pending = (previous?.phoneMessages || []).filter(m => !m.replied && !m.expired && !m.scolding && m.roundGenerated === previous.currentRound);
  let warned = '';
  app.window.confirm = text => { warned = text; return false; };
  app.click(/Simulare Rapidă Etapă/);
  await app.sleep(300);
  check('anularea avertismentului păstrează etapa și mesajele', pending.length > 0 && /mesaj/.test(warned) && read()?.currentRound === previous?.currentRound);
  app.window.confirm = () => true;
  if (app.click(/Simulare Rapidă Etapă/)) {
    await app.sleep(1500);
    if (app.click(/Continuă|Închide|OK/)) await app.sleep(800);
  }
  app.window.confirm = originalConfirm;
  const career = read();
  const messages = (career && career.phoneMessages) || [];
  const expired = messages.filter((m) => m.expired && m.taxPaid > 0);
  const scolds = messages.filter((m) => m.scolding);
  check('mesajul ignorat e taxat în bani', expired.length > 0, `${expired.length} taxate, ex. ${expired[0] ? expired[0].taxPaid : 0} €`);
  const entryMsg = messages.filter((m) => (m.roundGenerated || 1) === 1);
  check('mesajele ignorate din etapa 1 expiră și ele', entryMsg.some((m) => m.expired), `${entryMsg.length} mesaje de început`);
  check('expeditorul te ceartă după ignorare', scolds.length > 0, (scolds[0] && scolds[0].senderName) || '');
  check('taxa e reținută pe expeditor', Object.keys((career && career.ignoreStrikes) || {}).length > 0);
  const ph = app.window.__smPhone;
  check('funcțiile de taxare sunt expuse în bundle', !!ph);
  if (ph) {
    const t1 = ph.tax('Patronat & Consiliu', 1);
    const t2 = ph.tax('Patronat & Consiliu', 2);
    const t3 = ph.tax('Patronat & Consiliu', 3);
    check(
      'taxa patronului escaladează ×1,5 apoi ×2,5',
      t1.club === 80000 && t2.club === 120000 && t3.club === 200000,
      `${t1.club} / ${t2.club} / ${t3.club}`
    );
    const ag = ph.tax('Agent & Impresar', 2);
    check('agentul ia și din contul personal al managerului', ag.club === 52500 && ag.personal === 4500, `${ag.club} / ${ag.personal}`);
    check(
      'textele de reproș diferă pe trepte',
      ph.scold('patron', 1) !== ph.scold('patron', 3) && /taxă|consiliul/i.test(ph.scold('patron', 3))
    );
    check('vestiarul e taxat mai blând decât patronul', ph.tax('Vestiar & Căpitan', 1).club === 25000);
  }

  check(
    'reproșul conține suma taxată',
    scolds.length > 0 && /Te-a taxat cu/.test(scolds[0].outcomeNote || ''),
    scolds[0] ? String(scolds[0].outcomeNote).slice(0, 48) : ''
  );

  if (!app.click(/Telefon/)) return fail('butonul Telefon există');
  await app.sleep(600);
  const panel = app.text();
  check('mesajele expirate dispar din telefon, inclusiv cele din salvări vechi', expired.every(m => !app.document.querySelector(`[data-sm-phone-id="${m.id}"]`)) && !/Expirat — taxat/.test(panel));
  check('telefonul afișează reproșul primit', /Te-a taxat cu/.test(panel));
  check('fără erori în telefon', app.errors.length === before, app.errors[before]);

  const close = [...app.document.querySelectorAll('button')].find((b) => {
    if ((b.textContent || '').trim()) return false;
    const root = b.closest('.fixed');
    return root && /Telefonul lui Mister/.test(root.textContent || '');
  });
  if (close) close.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await app.sleep(400);
}

async function scenarioBulkSim() {
  console.log('\n7. Simulare rapidă (tur / până la etapa X)');
  const KEY = 'sm2627_career_slot_1';
  const read = () => {
    try {
      const raw = app.window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  };
  const before = app.errors.length;
  app.click(/Centru Comandă/);
  await app.sleep(300);
  await resolveStory(app);
  const bulkGroup = app.document.querySelector('[data-sm-bulk-group]');
  if (bulkGroup && bulkGroup.tagName === 'DETAILS' && !bulkGroup.open) bulkGroup.querySelector('summary').click();
  await app.sleep(100);
  const start = read();
  check('bara de simulare e vizibilă', app.labels().some((l) => l === 'Tur') && app.labels().some((l) => l === 'Sezon'));

  const originalConfirm = app.window.confirm;
  let warning = '';
  app.window.confirm = text => { warning = text; return false; };
  if (!app.click((l) => l === 'Tur')) return fail('butonul Tur există');
  await app.sleep(300);
  check('simularea în bloc avertizează și poate fi anulată', /mesaj/.test(warning) && read()?.currentRound === start?.currentRound);
  app.window.confirm = () => true;
  app.click((l) => l === 'Tur');
  let career = null;
  const cupDue = c => { const cup=c?.nationalCup,stage=cup?.stages?.[cup.stageIndex];return !!(c?.calendarDomesticCup&&stage&&!cup.eliminated&&!cup.winnerId&&c.currentRound>=stage.unlockRound&&cup.currentTies?.some(f=>!f.played&&f.scheduledDate&&(f.homeId===c.userClubId||f.awayId===c.userClubId))) };
  for (let i = 0; i < 60; i += 1) {
    await app.sleep(500);
    career = read();
    if (career && (!app.labels().includes('Stop')) && (career.currentRound >= 16 || /demitere/i.test(app.text()) || cupDue(career) || career.pendingStoryEvent)) break;
  }
  check(
    'simularea joacă turul sau se oprește la decizie / demitere / cupă',
    !!career && (career.currentRound >= 16 && career.calendar.find(r => r.roundNumber === 15)?.fixtures.every(f => f.played) || /demitere/i.test(app.text()) || cupDue(career) || career.pendingStoryEvent),
    `${start ? start.currentRound : '?'} → ${career ? career.currentRound : '?'}`
  );
  app.window.confirm = originalConfirm;
  const news = ((career && career.newsFeed) || []).map((n) => n.text).join(' | ');
  check('raportul simulării apare în știri', /SIMULARE ETAPE/.test(news), (news.match(/SIMULARE ETAPE[^|]{0,60}/) || [''])[0]);
  check(
    'în simulare apar reproșuri pentru mesaje ignorate',
    ((career && career.phoneMessages) || []).some((m) => m.scolding && m.roundGenerated > (start?.currentRound || 0)) &&
      !((career && career.phoneMessages) || []).some((m) => m.autoNeutral && m.roundGenerated > (start?.currentRound || 0))
  );
  check('fără erori în timpul simulării', app.errors.length === before, app.errors[before]);
}

async function scenarioProfile() {
  console.log('\n4b. Profil antrenor, avatar, boosturi și omogenitate');
  const { window } = app;

  check(
    'funcțiile de profil sunt expuse în bundle',
    !!window.__smAvatar && !!window.__smBoosts && !!window.__smChem
  );

  const av = window.__smAvatar ? window.__smAvatar({ manager: {} }) : null;
  check(
    'avatarul are o presetare implicită validă',
    !!av && Number.isFinite(av.skin) && Number.isFinite(av.outfit) && Number.isFinite(av.hairStyle),
    av ? `ten ${av.skin}, coafură ${av.hairStyle}, ținută ${av.outfit}` : ''
  );

  const boost = window.__smBoosts
    ? window.__smBoosts({
        manager: {
          ownedItems: ['bespoke_suit', 'swiss_watch', 'italian_supercar'],
          homeId: 'penthouse',
          carId: 'italian_supercar',
        },
      })
    : null;
  check(
    'boosturile sunt plafonate la +8 pe atribut',
    !!boost && boost.capped.charisma === 8,
    boost ? `carismă ${boost.capped.charisma} (brut ${boost.raw.charisma})` : ''
  );
  check(
    'randamentul scade după +5',
    !!boost && boost.raw.charisma > 5 && boost.capped.charisma < boost.raw.charisma,
    boost ? `${boost.raw.charisma} brut → ${boost.capped.charisma} aplicat` : ''
  );
  check(
    'bonusul de meci e plafonat la +0,4',
    !!boost && boost.capped.matchBonus <= 0.4,
    boost ? `+${boost.capped.matchBonus}` : ''
  );

  const mk = (nat, i, morale = 85) => ({ id: `p${i}`, name: `Jucător ${i}`, nat, age: 26, morale });
  const ro = Array.from({ length: 11 }, (_, i) => mk('ROU', i));
  const mix = Array.from({ length: 11 }, (_, i) => mk(i % 2 ? 'BRA' : 'JPN', i));
  const chemRo = window.__smChem ? window.__smChem.pairs(ro, '4-3-3', [], 70) : null;
  const chemMix = window.__smChem ? window.__smChem.pairs(mix, '4-3-3', [], 70) : null;
  check(
    'omogenitatea e mai mare între jucători de aceeași limbă',
    !!chemRo && !!chemMix && chemRo.score > chemMix.score,
    chemRo && chemMix ? `${chemRo.score}% vs ${chemMix.score}%` : ''
  );
  const neutral = ro.map((p) => ({ ...p, morale: 60 }));
  const noMentor = window.__smChem ? window.__smChem.pairs(neutral, '4-3-3', [], 70) : null;
  const mentor = window.__smChem
    ? window.__smChem.pairs(neutral, '4-3-3', [{ mentorId: 'p0', menteeId: 'p3' }], 70)
    : null;
  check(
    'mentoratul ridică omogenitatea',
    !!mentor && !!noMentor && mentor.score > noMentor.score,
    mentor && noMentor ? `${noMentor.score}% → ${mentor.score}%` : ''
  );
  check(
    'legăturile au motive explicite',
    !!chemRo && chemRo.links.every((l) => Array.isArray(l.reasons) && l.reasons.length > 0),
    chemRo && chemRo.links[0] ? chemRo.links[0].reasons.join(', ') : ''
  );
  const lowMorale = window.__smChem ? window.__smChem.pairs(ro.map((p) => ({ ...p, morale: 40 })), '4-3-3', [], 70) : null;
  check(
    'moralul scăzut scade omogenitatea',
    !!lowMorale && !!chemRo && lowMorale.score < chemRo.score,
    lowMorale && chemRo ? `${chemRo.score}% → ${lowMorale.score}%` : ''
  );

  const nt = window.__smNT;
  check('funcțiile de selecționer sunt expuse', !!nt && !!nt.pool && !!nt.validate && !!nt.chem);
  if (nt) {
    const mkP = (i, nat, pos, ovr) => ({
      id: `np${i}`, name: `Român ${i}`, nat, pos, ovr, age: 24, fitness: 92, pas: 70, sho: 70, dri: 70,
    });
    const squad = Array.from({ length: 40 }, (_, i) =>
      mkP(i, i % 4 === 0 ? 'BRA' : 'ROU', i < 6 ? 'GK' : i < 16 ? 'DF' : i < 30 ? 'MF' : 'FW', 60 + i)
    );
    const synthetic = {
      clubs: [{ id: 'c1', name: 'FCSB', league: 'RO', players: squad }],
      marketPool: [mkP(999, 'ROU', 'FW', 88)],
    };
    const list = nt.pool(synthetic);
    check('pool-ul naționalei are doar români', list.length > 0 && list.every((x) => (x.p.nat || 'ROU') === 'ROU'), `${list.length} jucători`);
    const gks = list.filter((x) => x.p.pos === 'GK');
    const outs = list.filter((x) => x.p.pos !== 'GK');
    const squad23 = [...gks.slice(0, 3), ...outs.slice(0, 20)].map((x) => x.p.id);
    const v23 = nt.validate({ ...synthetic, ntSquad: squad23 });
    check('lotul de 23 e valid (max 3 portari)', v23.total === 23 && v23.gk === 3 && v23.ok, `${v23.total}/23, ${v23.gk} portari`);
    const vBad = nt.validate({ ...synthetic, ntSquad: [...gks.slice(0, 4), ...outs.slice(0, 19)].map((x) => x.p.id) });
    check('4 portari invalidează lotul', vBad.gk === 4 && !vBad.ok, `${vBad.gk} portari`);
    const vShort = nt.validate({ ...synthetic, ntSquad: squad23.slice(0, 18) });
    check('lotul incomplet e semnalat', vShort.total === 18 && !vShort.ok, `${vShort.total}/23`);
    const chemNT = nt.chem({ ...synthetic, ntSquad: squad23 });
    check('omogenitatea naționalei e calculată', chemNT.score > 0 && chemNT.matchBonus <= 2.5, `${chemNT.score}% / bonus ${chemNT.matchBonus}`);
    check('jucătorul accidentat e considerat inapt', !nt.fit({ ...outs[0].p, injuredWeeks: 2 }) && nt.fit(outs[0].p));
  }

  const before = app.errors.length;
  if (!app.click(/Profil Antrenor/)) {
    fail('tab-ul Profil există');
    return;
  }
  await app.sleep(700);
  const text = app.text();
  check('tab-ul Profil se randează', /Profilul tău de antrenor/.test(text) && app.errors.length === before);
  const portrait = app.document.querySelector('img[alt="Portret antrenor"]');
  check(
    'portretul foto al antrenorului e afișat în profil',
    !!portrait && /^data:image\/webp;base64,/.test(portrait.getAttribute('src') || ''),
    portrait ? `~${Math.round((portrait.getAttribute('src') || '').length * 0.75 / 1024)} KB` : 'lipsește'
  );
  check('starea antrenorului e afișată în profil', /Stare: (Calm|Încrezător|Tensionat)/.test(text));
  check(
    'portretul primește filtrul stării',
    !!portrait && (portrait.getAttribute('style') || '').includes('filter'),
    portrait ? String(portrait.getAttribute('style')).slice(0, 40) : ''
  );
  check('secțiunea Bonusuri active există', /Bonusuri active/.test(text));
  check('secțiunea Omogenitate există', /Omogenitate din relațiile reale/.test(text));

  if (app.click(/Schimbă portretul/)) {
    await app.sleep(400);
    const gallery = [...app.document.querySelectorAll('img[alt="Portret antrenor"]')];
    check('galeria de portrete se deschide', gallery.length > 1, `${gallery.length} portrete`);
    const current = portrait ? portrait.getAttribute('src') : null;
    const other = gallery.map((img) => img.closest('button')).find((b) => b && b.getAttribute('aria-pressed') !== 'true');
    if (other) {
      const wanted = String(other.getAttribute('title') || '').replace('Portret ', '').trim();
      other.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
      await app.sleep(1200);
      let saved = null;
      try {
        saved = JSON.parse(app.window.localStorage.getItem('sm2627_career_slot_1') || 'null');
      } catch {}
      const kept = saved && saved.manager && saved.manager.avatar && saved.manager.avatar.photoId;
      const shown = app.document.querySelector('img[alt="Portret antrenor"]');
      check('portretul schimbat din Profil persistă', kept === wanted, `${kept || 'fără avatar'}`);
      check('portretul din profil se schimbă imediat', !!shown && shown.getAttribute('src') !== current);

      const av = saved && saved.manager && saved.manager.avatar;
      check('schimbarea e marcată ca folosită în salvare', !!(av && av.photoChangeUsed));
      await app.sleep(500);
      const lockBtn = [...app.document.querySelectorAll('button')].find((b) => /Portret blocat/.test(b.textContent || ''));
      check('butonul de schimbare se blochează după o folosire', !!lockBtn && lockBtn.disabled === true);
      check('profilul spune că schimbarea a fost folosită', /singura schimbare de portret/.test(app.text()));
      if (lockBtn) lockBtn.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
      await app.sleep(400);
      check(
        'galeria nu se mai deschide după ce schimbarea a fost folosită',
        app.document.querySelectorAll('img[alt="Portret antrenor"]').length === 1
      );
    } else {
      fail('galeria are un portret diferit de cel curent');
    }
  } else {
    fail('butonul Schimbă portretul există');
  }

  const coachPhoto = app.document.querySelector('img[alt="Portret antrenor"]');
  if (coachPhoto) {
    coachPhoto.dispatchEvent(new app.window.MouseEvent('mouseover', { bubbles: true }));
    coachPhoto.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await app.sleep(200);
    check('fotografiile obișnuite nu deschid zoom sau profil', !app.document.getElementById('sm-zoom-panel') && !app.document.getElementById('sm-player-profile'));
  }

}

async function scenarioCupSim() {
  console.log('\n4c. Simulare în cupe');
  const before = app.errors.length;
  if (!app.click(/Cupe, Europa/)) {
    fail('tab-ul Cupe & Europa există');
    return;
  }
  await app.sleep(600);
  const text = app.text();
  check('bara de simulare în cupe e vizibilă', /Simulare în cupe/.test(text) && app.errors.length === before);
  check('butonul „Simulează runda de cupă" există', /Simulează runda de cupă/.test(text));
  check('butonul „Simulează meciul european disponibil" există', /Simulează meciul european disponibil/.test(text));
  if (app.click(/Centru Comandă/)) await app.sleep(500);
}

async function scenarioConflict() {
  console.log('\n4d. Socoteala jucătorului nemulțumit');
  const { window } = app;
  const cf = window.__smConflict;
  check('funcțiile de conflict sunt expuse', !!cf && !!cf.leaders && !!cf.odds && !!cf.messages && !!cf.exitCost);
  if (!cf) return;

  const mk = (id, pos, ovr, age, morale, extra = {}) => ({
    id, name: `Jucător ${id}`, pos, ovr, age, morale, fitness: 95, wage: 10000, contractYears: 2, ...extra,
  });
  const players = [
    mk('cap', 'CB', 70, 25, 40),
    mk('vet1', 'CM', 80, 30, 90),
    mk('vet2', 'ST', 74, 29, 60),
    mk('young', 'RB', 78, 22, 90),
    mk('gk', 'GK', 85, 31, 20),
  ];
  const club = { id: 'c1', name: 'FCSB', players };
  const career = { userClubId: 'c1', lineupIds: { roles: { captain: 'cap' } }, clubs: [club], manager: { cash: 500000 }, boardConfidence: 70, currentRound: 7 };

  const leaders = cf.leaders(career, club);
  check('liderii = căpitan + veteranii 28+/72+', leaders.length === 3 && leaders[0].id === 'cap' && !leaders.some((l) => l.id === 'gk' || l.id === 'young'), leaders.map((l) => l.id).join(','));
  const support = cf.support(career, club);
  check('sprijinul liderilor e ponderat cu OVR', support === 64, `${support}% (cap 40, vet1 90, vet2 60, ponderat cu OVR)`);

  const allOk = cf.odds({ ...career, boardConfidence: 70 }, club);
  const noPeace = cf.odds({ ...career, boardConfidence: 30 }, { ...club, players: players.map((p) => ({ ...p, morale: 30 })) });
  check('patron + lideri puternici = toate variantele', allOk.canDiscipline && !allOk.noPeace, `patron ${allOk.board}% / lideri ${allOk.support}%`);
  check('patron + lideri slabi = fără cale de împăcare', noPeace.noPeace && noPeace.patronPressure && noPeace.lowLocker, `patron ${noPeace.board}% / lideri ${noPeace.support}%`);

  const richExit = cf.exitCost({ ...career, boardConfidence: 70 }, players[1]);
  const patronExit = cf.exitCost({ ...career, boardConfidence: 30 }, players[1]);
  check('rezilierea costă salariile rămase când patronul e mulțumit', richExit.cash === 20000 && !richExit.patronPays, `${richExit.cash} €`);
  check('când patronul e sub 40%, patronul plătește rezilierea', patronExit.cash === 0 && patronExit.patronPays, patronExit.text);

  const unhappy = { ...career, clubs: [{ ...club, players: players.map((p) => (p.id === 'vet2' ? { ...p, morale: 40 } : p)) }] };
  const msgs = cf.messages(unhappy, unhappy.clubs[0], 7, []);
  const talk = msgs.find((m) => m.kind === 'unhappy');
  check('jucătorul nemulțumit îți cere socoteala', !!talk, talk ? talk.text.slice(0, 60) : 'niciun mesaj');
  check('textul socotelii are cifre reale', !!talk && /0 meciuri/.test(talk.text) && /0 minute/.test(talk.text));
  check('variantele depind de patron și lideri', !!talk && talk.replies.some((r) => r.id === 'cmp_promise') && talk.replies.some((r) => r.id === 'cmp_transfer') && talk.replies.some((r) => r.id === 'cmp_bonus'), talk ? talk.replies.map((r) => r.id).join(',') : '');
  check('disciplina apare doar când e sigură', !!talk && talk.replies.some((r) => r.id === 'cmp_warn'), talk ? talk.replies.map((r) => r.id).join(',') : '');

  const badCareer = { ...career, boardConfidence: 30, clubs: [{ ...club, players: players.map((p) => ({ ...p, morale: 30 })) }] };
  const badMsgs = cf.messages(badCareer, badCareer.clubs[0], 7, []);
  check('fără cale de împăcare → cerere oficială de plecare', badMsgs.length > 0 && badMsgs.every((m) => m.kind === 'exit_request'), badMsgs.map((m) => m.kind).join(','));
  check('cererea are cele 3 căi: împrumut, transfer, liber', badMsgs[0] && ['exit_loan', 'exit_transfer', 'exit_free'].every((id) => badMsgs[0].replies.some((r) => r.id === id)), badMsgs[0] ? badMsgs[0].replies.map((r) => r.id).join(',') : '');

  const brokenCareer = { ...career, clubs: [{ ...club, players: players.map((p) => (p.id === 'vet2' ? { ...p, promiseBroken: true, morale: 55 } : p)) }] };
  const brokenMsgs = cf.messages(brokenCareer, brokenCareer.clubs[0], 7, []);
  check('promisiunea încălcată duce direct la cerere de plecare', brokenMsgs[0] && brokenMsgs[0].kind === 'exit_request' && brokenMsgs[0].playerId === 'vet2', brokenMsgs.map((m) => `${m.kind}:${m.playerId}`).join(','));

  const manyUnhappy = { ...career, clubs: [{ ...club, players: players.map((p) => (p.pos === 'GK' ? p : { ...p, morale: 35 })) }] };
  const capped = cf.messages(manyUnhappy, manyUnhappy.clubs[0], 7, []);
  check('maximum 2 conflicte pe etapă', capped.length === 2, `${capped.length} mesaje`);

  const busy = cf.messages(manyUnhappy, manyUnhappy.clubs[0], 7, [{ playerId: 'cap', replied: false, kind: 'unhappy' }]);
  check('un conflict deschis nu se dublează', busy.length === 2 && !busy.some((m) => m.playerId === 'cap'), busy.map((m) => m.playerId).join(','));

  const baseExit = { id: 'm1', kind: 'exit_request', playerId: 'vet2', senderName: 'Jucător vet2', conflict: cf.odds(career, club), exitCost: cf.exitCost({ ...career, boardConfidence: 70 }, players[1]) };
  const loanOutcome = cf.reply ? cf.reply(baseExit, 'exit_loan') : null;
  const listOutcome = cf.reply ? cf.reply(baseExit, 'exit_transfer') : null;
  const freeOutcome = cf.reply ? cf.reply(baseExit, 'exit_free') : null;
  check('împrumutul scoate jucătorul din lot', !!loanOutcome && loanOutcome.removePlayerId === 'vet2' && loanOutcome.loanOut === true);
  check('lista de transfer păstrează jucătorul, dar îl marchează', !!listOutcome && listOutcome.listPlayerId === 'vet2' && !listOutcome.removePlayerId);
  check('liber de contract plătește salariile rămase', !!freeOutcome && freeOutcome.removePlayerId === 'vet2' && freeOutcome.cashDelta === -20000, freeOutcome ? `${freeOutcome.cashDelta} €` : '');
  const patronExitMsg = { ...baseExit, exitCost: cf.exitCost({ ...career, boardConfidence: 30 }, players[1]) };
  const patronOutcome = cf.reply ? cf.reply(patronExitMsg, 'exit_free') : null;
  check('cu patron nemulțumit, rezilierea nu costă clubul', !!patronOutcome && patronOutcome.removePlayerId === 'vet2' && !patronOutcome.cashDelta && patronOutcome.boardDelta === -8, patronOutcome ? patronOutcome.note.slice(0, 70) : '');
  const lowLockerOdds = cf.odds({ ...career, boardConfidence: 40 }, { ...club, players: players.map((p) => ({ ...p, morale: 30 })) });
  const promiseWeak = cf.reply ? cf.reply({ ...baseExit, kind: 'unhappy', conflict: lowLockerOdds }, 'cmp_promise') : null;
  check('promisiunea costă coeziune când vestiarul nu te susține', !!promiseWeak && promiseWeak.cohDelta === -4 && promiseWeak.promisePlayer === true, promiseWeak ? promiseWeak.note.slice(0, 80) : '');
  const patronOnly = cf.reply ? cf.reply({ ...baseExit, kind: 'unhappy', conflict: cf.odds({ ...career, boardConfidence: 30 }, club) }, 'cmp_promise') : null;
  check('promisiunea costă încrederea patronului când patronul nu-l vrea', !!patronOnly && patronOnly.boardDelta === -4 && patronOnly.promisePlayer === true, patronOnly ? patronOnly.note.slice(0, 80) : '');

  const escalated = cf.escalation({ ...career }, { id: 'x', morale: 40, conflictTalkRound: 5 }, 7);
  const early = cf.escalation({ ...career }, { id: 'x', morale: 40, conflictTalkRound: 6 }, 7);
  check('după 2 etape fără îmbunătățire urmează escaladarea', escalated === true && early === false);
}

async function scenarioFixes() {
  console.log('\n4e. Reparații v10.40.0 (golaveraj, mesaje, patron)');
  const { window } = app;
  const fx = window.__smFix;
  check('funcțiile de reparație sunt expuse', !!fx && !!fx.stats && !!fx.phoneStale && !!fx.captainPick && !!fx.patronDemand);
  if (!fx) return;

  const home = fx.stats({ matches: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, true, false, true, 2, 1);
  const away = fx.stats({ matches: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, true, false, false, 2, 1);
  check('golaverajul numără ambele echipe (acasă 2-1)', home.gf === 2 && home.ga === 1 && home.matches === 1, `${home.gf}:${home.ga}`);
  check('golaverajul se inversează în deplasare (2-1 adversar)', away.gf === 1 && away.ga === 2, `${away.gf}:${away.ga}`);
  const lost = fx.stats({ matches: 3, w: 1, d: 1, l: 1, gf: 4, ga: 3 }, false, false, true, 0, 1);
  check('înfrângerea 0-1 se acumulează corect', lost.matches === 4 && lost.l === 2 && lost.gf === 4 && lost.ga === 4, `${lost.gf}:${lost.ga}, ${lost.matches} meciuri`);

  check('mesajul din etapa 1 expiră în etapa 2', fx.phoneStale({ roundGenerated: 1 }, 1) === false && fx.phoneStale({ roundGenerated: 1 }, 2) === true);
  check('mesajul din etapa 3 expiră în etapa 4, nu înainte', fx.phoneStale({ roundGenerated: 3 }, 3) === false && fx.phoneStale({ roundGenerated: 3 }, 4) === true);
  check('memento-ul personal și mesajul de ofertă expiră la fel', fx.phoneStale({roundGenerated: 3, relationshipReminder: true}, 4) && fx.phoneStale({roundGenerated: 3, kind:'transfer_offer'}, 4));
  check('mesajele deja răspunse sau expirate nu se taxează', fx.phoneStale({ roundGenerated: 1, replied: true }, 9) === false && fx.phoneStale({ roundGenerated: 1, expired: true }, 9) === false);

  const bench = [
    { id: 'b1', name: 'Rezerva 1', pos: 'CM', minutesThisSeason: 0, morale: 60, ovr: 75, value: 900000, fitness: 95 },
    { id: 'b2', name: 'Rezerva 2', pos: 'ST', minutesThisSeason: 35, morale: 70, ovr: 74, value: 800000, fitness: 95 },
    { id: 'b3', name: 'Rezerva 3', pos: 'CB', minutesThisSeason: 200, morale: 80, ovr: 78, value: 950000, fitness: 95 },
  ];
  const starters = [{ id: 's1', pos: 'GK' }, { id: 's2', pos: 'CB' }];
  const club = { id: 'c1', name: 'FCSB', players: [...bench, { id: 's1', name: 'Portar', pos: 'GK', ovr: 80, value: 100, fitness: 95 }, { id: 's2', name: 'Fundaș', pos: 'CB', ovr: 80, value: 100, fitness: 95 }] };
  const career = { userClubId: 'c1', lineupIds: { starters: ['s1', 's2'], bench: ['b1', 'b2', 'b3'], roles: {} }, careerStats: { matches: 2 }, boardConfidence: 70 };

  const pick = fx.captainPick(career, club);
  check('căpitanul alege o rezervă care chiar a jucat', !!pick && pick.id === 'b2', pick ? `${pick.name}, ${pick.minutesThisSeason} min` : 'niciunul');
  const noBench = fx.captainPick(career, { ...club, players: club.players.map((p) => (['b2', 'b3'].includes(p.id) ? { ...p, minutesThisSeason: 0 } : p)) });
  check('fără rezerve cu minute, mesajul devine neutru', noBench === null);

  const demand = fx.patronDemand(club, ['s1', 's2'], 4, career);
  check('patronul cere un jucător apt, nu pe cel cu minute multe', !!demand && demand.playerId !== 'b3', demand ? demand.playerName : 'niciunul');
  const injured = { ...club, players: club.players.map((p) => (p.id === 'b1' ? { ...p, injuredWeeks: 3 } : p)) };
  const demand2 = fx.patronDemand(injured, ['s1', 's2'], 4, career);
  check('patronul nu cere un jucător accidentat', !demand2 || demand2.playerId !== 'b1', demand2 ? demand2.playerName : 'niciunul');
  const noMatches = fx.patronDemand(club, ['s1', 's2'], 4, { ...career, careerStats: { matches: 0 } });
  check('fără niciun meci jucat, patronul nu cere nimic', noMatches === null);
  const repeated = fx.patronDemand(club, ['s1', 's2'], 5, { ...career, patronDemandLastId: 'b2', patronDemandLastRound: 4 });
  check('patronul nu repetă aceeași cerere în etapele următoare', !repeated || repeated.playerId !== 'b2', repeated ? repeated.playerName : 'niciunul');
}

async function scenarioFaces() {
  console.log('\n4f. Fețe fotorealiste și avatar cinematic (v10.41.0)');
  const { window } = app;
  const fx = window.__smFix;
  const api = fx && fx.faceOf && fx.avatarSvg && fx.faces;
  check('funcțiile de fețe sunt expuse', !!api);
  if (!api) return;

  const lib = fx.faces();
  check('biblioteca de fețe e încărcată', Array.isArray(lib) && lib.length >= 8, `${lib ? lib.length : 0} fețe`);
  const resolved = lib.every((f) => {
    const uri = fx.faceOf({ name: 'Test', nat: 'ROU', pos: 'CM', age: 22 });
    return typeof uri === 'string' && uri.startsWith('data:image/webp;base64,');
  });
  check('fețele sunt încorporate în bundle, fără cereri externe', resolved);

  const ghost = { id: 'gen1', name: 'Jucător Fără Poză', nat: 'ROU', pos: 'CM', age: 21 };
  check('jucătorul fără poză nu are fotografie reală', fx.realFace(ghost) === null);
  const face = fx.faceOf(ghost);
  check('jucătorul fără poză primește o față fotorealistă', typeof face === 'string' && face.startsWith('data:image/webp;base64,'), face ? `${face.length} caractere` : 'niciuna');
  check('aceeași față pentru același jucător', fx.faceOf({ ...ghost }) === face);

  const many = Array.from({ length: 24 }, (_, i) => fx.faceOf({ name: `Regen ${i}`, nat: 'ROU', pos: 'CB', age: 18 + (i % 6) }));
  const distinct = new Set(many).size;
  check('fețele se distribuie între jucători, nu una singură', distinct >= Math.min(lib.length, 6), `${distinct} fețe distincte din ${many.length}`);

  const natSkin = (nat) => {
    const row = fx.facePick && fx.facePick({ name: `Test ${nat}`, nat, pos: 'CM', age: 24 });
    return row ? String(row[1]).split('|') : [];
  };
  const mismatched = ['ROU', 'SEN', 'JPN', 'IND', 'BRA', 'TUR', 'NOR', 'CPV', 'KOR', 'NGA', 'ECU', 'ALB'].filter((nat) => {
    const p = { name: `Test ${nat}`, nat, pos: 'CM', age: 24 };
    const skins = natSkin(nat).map((k) => fx.skinFamily(k));
    return !skins.includes(fx.skinFamily(fx.skinOf(p)));
  });
  check('fața aleasă are mereu familia de ten a jucătorului', mismatched.length === 0, mismatched.join(', ') || '12 naționalități');
  const rouSkins = natSkin('ROU');
  const senSkins = natSkin('SEN');
  const jpnSkins = natSkin('JPN');
  const indSkins = natSkin('IND');
  const rouFam = rouSkins.map((k) => fx.skinFamily(k));
  check('tenul feței se potrivește cu naționalitatea',
    rouFam.every((k) => ['fair', 'olive'].includes(k)) && senSkins.some((k) => ['ebony', 'dark_brown'].includes(k)) && jpnSkins.includes('east_asian') && indSkins.includes('brown'),
    `ROU ${rouSkins.join('+')} • SEN ${senSkins.join('+')} • JPN ${jpnSkins.join('+')} • IND ${indSkins.join('+')}`);
  const bandOf = (age, nat = 'ROU') => {
    const row = fx.facePick({ name: `Varsta ${age}`, nat, pos: 'CM', age });
    return row ? row[3] : null;
  };
  check('vârsta se potrivește: juniorii nu primesc fețe de veterani',
    bandOf(17) === 'y' && bandOf(19) === 'y' && bandOf(27) === 'p' && bandOf(35) === 'v' && bandOf(34) === 'v',
    `17→${bandOf(17)} 19→${bandOf(19)} 27→${bandOf(27)} 35→${bandOf(35)}`);

  const rosterSample = [
    { id: 'a', name: 'Andrei', pos: 'GK', ovr: 72, age: 31, value: 800000, contractYears: 1, morale: 55 },
    { id: 'b', name: 'Bogdan', pos: 'CB', ovr: 81, age: 24, value: 3200000, contractYears: 3, morale: 88 },
    { id: 'c', name: 'Cristi', pos: 'CM', ovr: 68, age: 19, value: 450000, contractYears: 2, morale: 70 },
    { id: 'd', name: 'Dan', pos: 'ST', ovr: 77, age: 27, value: 2100000, contractYears: 1, morale: 92, injuredWeeks: 2 },
  ];
  if (fx.rosterView) {
    check('lotul implicit e sortat după OVR, descrescător', fx.rosterView(rosterSample, {}).map((p) => p.ovr).join(',') === '81,77,72,68');
    check('sortarea după vârstă urcă de la cel mai tânăr', fx.rosterView(rosterSample, { sort: 'age' }).map((p) => p.age).join(',') === '19,24,27,31');
    check('sortarea după cotă coboară de la cel mai valoros', fx.rosterView(rosterSample, { sort: 'value' }).map((p) => p.id).join(',') === 'b,d,a,c');
    check('filtrul „contract < 1 an" lasă doar ultimul an', fx.rosterView(rosterSample, { flag: 'expiring' }).map((p) => p.id).sort().join(',') === 'a,d');
    check('filtrul „morală < 60" găsește jucătorii nemulțumiți', fx.rosterView(rosterSample, { flag: 'morale' }).map((p) => p.id).join(',') === 'a');
    check('filtrul „indisponibili" găsește accidentații', fx.rosterView(rosterSample, { flag: 'unfit' }).map((p) => p.id).join(',') === 'd');
    check('filtrul „până în 21" lasă doar juniorii', fx.rosterView(rosterSample, { flag: 'young' }).map((p) => p.id).join(',') === 'c');
    const original = rosterSample.map((p) => p.id).join(',');
    fx.rosterView(rosterSample, { sort: 'value' });
    check('sortarea nu modifică lista originală', rosterSample.map((p) => p.id).join(',') === original);
  }

  const coachIds = fx.coaches ? fx.coaches() : [];
  check('biblioteca de portrete conține doar 19 și 20', coachIds.join(',') === 'coach-19,coach-20', `${coachIds.length}`);
  const coachAssets = coachIds.map((id) => (fx.coachSrc ? fx.coachSrc(id) : ''));
  check('fiecare portret de antrenor e încorporat în bundle',
    coachAssets.every((src) => typeof src === 'string' && src.startsWith('data:image/webp;base64,')),
    `${coachAssets.filter((src) => src && src.startsWith('data:')).length}/2`);
  const legacyA = fx.coachId ? fx.coachId({ manager: { name: 'Mister Popescu' } }) : null;
  const legacyB = fx.coachId ? fx.coachId({ manager: { name: 'Mister Popescu' } }) : null;
  check('salvările vechi primesc un portret stabil din nume', !!legacyA && legacyA === legacyB && coachIds.includes(legacyA), String(legacyA));
  check(
    'portretul ales are prioritate față de cel din nume',
    fx.coachId && fx.coachId({ manager: { name: 'Mister Popescu', avatar: { photoId: 'coach-20' } } }) === 'coach-20'
  );

  const keys = lib.map((f) => f[0]);
  check('nicio față nu apare de două ori în bibliotecă', new Set(keys).size === keys.length, `${keys.length} intrări`);

  const real = { id: 'real1', name: 'Ștefan Târnovanu', nat: 'ROU', pos: 'GK', age: 26 };
  check('fotografia reală are prioritate față de bibliotecă', !!fx.realFace(real));

  const sizes = lib.map((f) => window.__SM_ASSETS__ && window.__SM_ASSETS__[f[0]] ? window.__SM_ASSETS__[f[0]].length : 0);
  check('fiecare față are un asset în bundle', sizes.every((n) => n > 2000), `min ${Math.min(...sizes)} caractere`);

  const combos = [];
  for (let skin = 0; skin < 6; skin += 1) for (let hs = 0; hs < 8; hs += 1) for (let outfit = 0; outfit < 6; outfit += 1) combos.push({ skin, hair: (skin + hs) % 8, hairStyle: hs, outfit, accessory: (hs + outfit) % 6, beard: (skin + outfit) % 4 });
  const svgs = combos.map((c) => fx.avatarSvg({ manager: { avatar: c, ownedItems: [] } }, 132));
  check('avatarul se randează pentru toate cele 288 de combinații', svgs.every((v) => typeof v === 'string' && v.startsWith('<svg')), `${svgs.length} combinații`);
  check('avatarul folosește umbre și lumină, nu doar culori plate', svgs.every((v) => v.includes('radialGradient') && v.includes('feGaussianBlur')));
  check('avatarul nu are cereri externe', svgs.every((v) => !/https?:\/\//.test(v)));
  check('fiecare combinație are propriile gradiente', new Set(svgs).size === svgs.length);
  const ids = new Set();
  svgs.forEach((v) => (v.match(/id="[^"]+"/g) || []).forEach((m) => ids.add(m)));
  check('identificatorii SVG nu se repetă între combinații', ids.size >= svgs.length * 6);

  const styled = fx.avatarSvg({ manager: { avatar: { skin: 4, hair: 0, hairStyle: 2, outfit: 2, accessory: 2, beard: 3 }, ownedItems: [] } }, 132);
  check('avatarul respectă tenul și barba alese', styled.includes(fx.mix('#8d5a33', '#4a2512', 0.5)) && styled.includes('goatee') === false);
}

async function scenarioSlots() {
  console.log('\n3d. Sloturile de salvare au chip');
  const before = app.errors.length;
  const btn = app.buttons().find((b) => /Salvări & Cross-Save/.test(b.getAttribute('title') || ''));
  if (!btn) return fail('butonul de salvări există');
  btn.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await app.sleep(800);
  const photos = [...app.document.querySelectorAll('img[data-sm-slot-photo]')];
  check('slotul ocupat arată portretul antrenorului', photos.length >= 1, `${photos.length} portrete`);
  check(
    'portretul din slot e o fotografie din bundle',
    photos.every((p) => /^data:image\/webp;base64,/.test(p.getAttribute('src') || ''))
  );
  check('portretul din slot are descriere pentru cititoare de ecran', photos.every((p) => /^Antrenor /.test(p.getAttribute('alt') || '')));
  const close = app.buttons().find(
    (b) => /Închide fereastra de salvări/.test(b.textContent || '') || b.getAttribute('aria-label') === 'Închide fereastra de salvări'
  );
  if (close) close.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await app.sleep(400);
  check('fereastra de salvări se închide', app.document.querySelectorAll('img[data-sm-slot-photo]').length === 0);
  check('fără erori în fereastra de salvări', app.errors.length === before, app.errors[before]);
}

async function scenarioPersistence() {
  console.log('\n8. Salvare');
  const storage = app.window.localStorage;
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
  const careerKeys = keys.filter((k) => /supermanager|sm2627/i.test(k));
  check('cariera se salvează în localStorage', careerKeys.length > 0, careerKeys.join(', '));
  const raw = careerKeys.map((k) => storage.getItem(k)).find(Boolean) || '';
  check('salvarea conține date de carieră', /userClubId|season|clubs/.test(raw), `${Math.round(raw.length / 1024)} KB`);
}

(async () => {
  console.log('SuperManager 26/27 — smoke test' + (SKIP_MATCH ? ' (fără meci)' : ''));
  const started = Date.now();

  app = await launch();
  try {
    await scenarioBoot();
    await scenarioOnboarding();
    await scenarioTabs();
    await scenarioRosterFilters();
    await scenarioClubCoaches();
    await scenarioFacilities();
    await scenarioProfile();
    await scenarioCupSim();
    await scenarioConflict();
    await scenarioFixes();
    await scenarioFaces();
    if (!SKIP_MATCH) await scenarioMatch();
    if (!SKIP_MATCH) {
      await scenarioPhone();
      await scenarioBulkSim();
    }
    await scenarioSlots();
    await scenarioPersistence();
    await scenarioAccessibility();
  } catch (err) {
    fail('testul a rulat fără excepții', String(err && err.message));
  } finally {
    app.close();
  }

  const failed = results.filter((r) => !r.ok);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\n${results.length - failed.length}/${results.length} verificări OK în ${seconds}s`);
  if (failed.length) {
    console.log('EȘECURI:');
    for (const f of failed) console.log(`  - ${f.name}${f.extra ? ` (${f.extra})` : ''}`);
  }
  process.exit(failed.length ? 1 : 0);
})();
