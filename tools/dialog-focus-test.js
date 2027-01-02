/**
 * Zeiss-5 T1 — focus în dialoguri (jsdom, bundle-ul real).
 *
 * Pentru fiecare dialog din scope (Carieră Nouă, Șterge Slot, Salvări/Cross-Save,
 * Restaurează cariera anterioară, START MECI):
 *  - Tab și Shift+Tab rămân în dialog (≥ 2× numărul de elemente focusabile);
 *  - Tab de pe ultimul element trece pe primul, Shift+Tab de pe primul pe ultimul;
 *  - Escape închide dialogul;
 *  - focusul revine la elementul care a deschis dialogul;
 *  - anularea nu modifică localStorage (zero mutație).
 *
 * Pe codul fără trap, testul pică (focusul nu e ținut în dialog și nu revine).
 */
const assert = require('node:assert/strict');
const { launch } = require('./dom-harness');
const fixture = require('./fixtures/slot1-308.json');

const career = fixture.career || fixture;
const SLOT = (n) => `sm2627_career_slot_${n}`;
const ACTIVE = 'sm_active_career_slot';
const FOCUSABLE = 'button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
const SAVE_OVERLAY_BTN = 'button[aria-label="Închide fereastra de salvări"]';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** etichetă scurtă a unui nod (nu afișăm noduri jsdom: mesajele de eroare ar deveni enorme) */
const label = (el) => (el ? ((el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title'))) || (el.textContent || '').trim() || el.tagName || '?').replace(/\s+/g, ' ').slice(0, 40) : 'null');
async function waitUntil(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(50); }
  return null;
}
const clickEl = (app, el) => el.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
const findBtn = (app, re) => [...app.document.querySelectorAll('button')].find((b) => re.test(b.textContent || '') || re.test(b.getAttribute('title') || ''));
const lsMap = (app) => Object.fromEntries(Array.from({ length: app.window.localStorage.length }, (_, i) => {
  const k = app.window.localStorage.key(i); return [k, app.window.localStorage.getItem(k)];
}));
const lsSnap = (app) => JSON.stringify(Object.entries(lsMap(app)).sort());
/** chei care diferă între două instantanee (fără conținut, ca mesajul să rămână citibil) */
const lsDiffKeys = (a, b) => {
  const A = Object.fromEntries(a), B = Object.fromEntries(b);
  return [...new Set([...Object.keys(A), ...Object.keys(B)])].filter((k) => A[k] !== B[k]);
};

function press(app, key, shift = false) {
  const target = app.document.activeElement || app.document.body;
  target.dispatchEvent(new app.window.KeyboardEvent('keydown', { key, shiftKey: shift, bubbles: true, cancelable: true }));
}

/** Verifică contractul de focus pe un dialog deja deschis. */
async function checkDialog(app, name, containerSel, opener, checkReturn = true) {
  const box = () => (typeof containerSel === 'function' ? containerSel() : app.document.querySelector(containerSel));
  // elemente care primesc focusul în practică (ex. input file ascuns nu primește focus)
  const canFocus = (el) => { const prev = app.document.activeElement; el.focus(); const ok = app.document.activeElement === el; if (prev && prev !== el && prev.focus) prev.focus(); return ok; };
  const items = () => [...(box()?.querySelectorAll(FOCUSABLE) || [])].filter((n) => !n.disabled && canFocus(n));
  assert(box(), `${name}: dialogul nu e deschis`);
  const n = items().length;
  assert(n >= 2, `${name}: prea puține elemente focusabile (${n})`);
  const inside = () => !!box() && box().contains(app.document.activeElement);
  // Tab repetat: niciodată în afara dialogului
  for (let i = 0; i < 2 * n + 2; i += 1) {
    press(app, 'Tab');
    assert(inside(), `${name}: Tab a ieșit din dialog (pasul ${i + 1})`);
  }
  // wrap înainte: ultimul → primul
  items()[n - 1].focus();
  press(app, 'Tab');
  assert(app.document.activeElement === items()[0], `${name}: Tab de pe ultimul element nu trece pe primul (activ: ${label(app.document.activeElement)})`);
  // wrap înapoi: primul → ultimul
  press(app, 'Tab', true);
  assert(app.document.activeElement === items()[n - 1], `${name}: Shift+Tab de pe primul element nu trece pe ultimul (activ: ${label(app.document.activeElement)})`);
  // Shift+Tab repetat: niciodată în afara dialogului
  for (let i = 0; i < 2 * n + 2; i += 1) {
    press(app, 'Tab', true);
    assert(inside(), `${name}: Shift+Tab a ieșit din dialog (pasul ${i + 1})`);
  }

  // anulare cu Escape: zero mutație în localStorage, dialogul se închide, focusul revine
  const before = lsSnap(app);
  const beforeMap = Object.entries(lsMap(app));
  press(app, 'Escape');
  // React aplică închiderea asincron: așteptăm explicit
  assert(await waitUntil(() => !box()), `${name}: Escape nu închide dialogul`);
  await sleep(30);
  // comparație booleană: assert.equal pe șiruri mari construiește un diff enorm la eșec
  const same = lsSnap(app) === before;
  assert(same, `${name}: anularea a modificat localStorage (chei: ${lsDiffKeys(beforeMap, Object.entries(lsMap(app))).join(', ')})`);
  if (checkReturn) assert(app.document.activeElement === opener, `${name}: focusul nu revine la elementul care a deschis dialogul (deschizător: ${label(opener)}, activ: ${label(app.document.activeElement)})`);
}

(async () => {
  const base = { ...Object.fromEntries(['Alfa', 'Beta', 'Gama'].map((name, i) => {
    const c = JSON.parse(JSON.stringify(career));
    c.manager = { ...(c.manager || {}), name };
    c._savedAt = `0${i + 1}.01.2027, 10:00`;
    return [SLOT(i + 1), JSON.stringify(c)];
  })), [ACTIVE]: '1' };
  // copie de siguranță validă → apare „Restaurează cariera anterioară”
  base.sm_reset_backup_v1 = JSON.stringify({ format: 'sm-reset-backup', v: 1, ls: { [SLOT(1)]: JSON.stringify(career) }, idb: {}, createdAt: '2027-01-01T00:00:00.000Z' });

  const app = await launch({ seed: base, autoPreMatch: false });
  let checks = 0;
  try {
    await sleep(1500); // autosalvarea de după boot se termină înainte de măsurarea LS
    // 1) Carieră Nouă (dialog de confirmare, Anulează = zero mutație)
    {
      const btn = await waitUntil(() => app.document.querySelector('button[aria-label="Carieră Nouă"]'));
      assert(btn, 'lipsește butonul Carieră Nouă');
      clickEl(app, btn);
      assert(await waitUntil(() => app.document.querySelector('[data-sm-reset-dialog]')), 'Carieră Nouă: lipsește dialogul');
      await checkDialog(app, 'Carieră Nouă', '[data-sm-reset-dialog]', btn);
      checks += 1;
    }

    // 2) Salvări/Cross-Save → Șterge Slot (confirmare inline) → Escape
    {
      const saveBtn = await waitUntil(() => findBtn(app, /Salvări & Cross-Save/));
      assert(saveBtn, 'lipsește butonul Salvări');
      clickEl(app, saveBtn);
      const del = await waitUntil(() => app.document.querySelector('button[aria-label="Șterge Slot #2"]'));
      assert(del, 'lipsește butonul Șterge Slot #2');
      clickEl(app, del);
      assert(await waitUntil(() => app.document.querySelector('[data-sm-delete-confirm]')), 'Șterge Slot: lipsește confirmarea');
      await checkDialog(app, 'Șterge Slot (confirmare)', '[data-sm-delete-confirm]', del);
      checks += 1;
      // după anulare, fereastra de salvări rămâne deschisă
      await sleep(60);
      assert(app.document.querySelector(SAVE_OVERLAY_BTN), 'Șterge Slot: Escape a închis și fereastra de salvări');
    }

    // 3) Fereastra Salvări/Cross-Save (încă deschisă) → Escape
    {
      const closeBtn = app.document.querySelector(SAVE_OVERLAY_BTN);
      assert(closeBtn, 'lipsește fereastra de salvări');
      assert(closeBtn.closest('.fixed.inset-0'), 'fereastra de salvări nu e overlay');
      const opener = findBtn(app, /Salvări & Cross-Save/);
      assert(opener, 'lipsește butonul Salvări (deschizător)');
      // deschizătorul e butonul Salvări: focusul pe el înainte de deschidere (ca la un click real)
      opener.focus();
      await checkDialog(app, 'Salvări / Cross-Save', () => app.document.querySelector(SAVE_OVERLAY_BTN)?.closest('.fixed.inset-0'), opener);
      checks += 1;
    }

    // 4) Restaurează cariera anterioară (din Salvări) → Escape
    {
      const saveBtn = await waitUntil(() => findBtn(app, /Salvări & Cross-Save/));
      clickEl(app, saveBtn);
      const rb = await waitUntil(() => findBtn(app, /Restaurează cariera anterioară/));
      assert(rb, 'lipsește butonul Restaurează cariera anterioară');
      clickEl(app, rb);
      assert(await waitUntil(() => app.document.querySelector('[data-sm-reset-dialog]')), 'Restaurează: lipsește dialogul');
      await checkDialog(app, 'Restaurează cariera anterioară', '[data-sm-reset-dialog]', rb);
      checks += 1;
      // după anulare, Salvări rămâne deschis (dialogul de restaurare e doar suprapus)
      assert(app.document.querySelector(SAVE_OVERLAY_BTN), 'Restaurează: Escape a închis și fereastra de salvări');
      press(app, 'Escape');
      assert(await waitUntil(() => !app.document.querySelector(SAVE_OVERLAY_BTN)), 'Salvări: Escape nu închide fereastra');
    }

    assert.deepEqual(app.errors, [], 'erori de consolă: ' + app.errors.join(' | ').slice(0, 300));
  } finally {
    app.close();
  }

  // 5) START MECI (pre-meci) — sesiune curată: observație jsdom, necunoscută, la secvența completă de dialoguri
  //    (Escape cu focusul în afara pre-meciului nu închidea; în Chromium, cu click-uri reale și aceeași secvență, merge)
  const pmApp = await launch({ seed: base, autoPreMatch: false });
  try {
    await sleep(1500);
    const start = await waitUntil(() => findBtn(pmApp, /Intră în Meci/));
    assert(start, 'lipsește butonul Intră în Meci');
    // jsdom: click programatic; deschizătorul e înregistrat din click (setTimeout 0), iar pre-meciul se randează mai târziu.
    // Revenirea focusului la pre-meci nu e verificabilă aici; e acoperită în Chromium (focus.js, click real).
    clickEl(pmApp, start);
    assert(await waitUntil(() => pmApp.document.querySelector('[data-sm-prematch]')), 'pre-meci: lipsește ecranul');
    await sleep(300); // efectele React (handler Escape) înregistrate înainte de Tab/Escape
    const before = lsSnap(pmApp);
    await checkDialog(pmApp, 'START MECI (pre-meci)', '[data-sm-prematch]', start, false);
    checks += 1;
    assert(!pmApp.document.querySelector('[data-sm-prematch-start]'), 'pre-meci: ecranul trebuie închis');
    assert(lsSnap(pmApp) === before, 'pre-meci: Escape a modificat localStorage');
    assert.deepEqual(pmApp.errors, [], 'erori de consolă (pre-meci): ' + pmApp.errors.join(' | ').slice(0, 300));
  } finally {
    pmApp.close();
  }
  console.log(`dialog-focus-test: ok (${checks} dialoguri, Tab/Shift+Tab/Escape/revenire focus/zero mutație)`);
})().catch((e) => {
  console.error('dialog-focus-test FAIL:', e && e.message ? e.message : e);
  process.exit(1);
});
