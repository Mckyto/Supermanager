// FC27-pas2 (port KS2027): comentatorul vorbăreț — voce broadcast în meciul 3D
// (Web Speech API, ro-RO, liniile motorului rostite cu prioritate/emotție),
// buton 🎙️ VOCE în HUD, pauza oprește vocea, pref-ul se salvează.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

process.env.SM_NO_AUTOSTART = '1';

(async () => {
  const app = await launch();
  try {
    // ---------- 1) Contracte sursă ----------
    const src = fs.readFileSync('public/index.html', 'utf8');
    const fnStart = src.indexOf('speakBroadcastCommentary(');
    const fnEnd = src.indexOf('isDialogueVoiceEnabled(){');
    assert(fnStart > 0 && fnEnd > fnStart, 'speakBroadcastCommentary lipsește');
    const body = src.slice(fnStart, fnEnd);
    assert(body.includes('SpeechSynthesisUtterance') && body.includes('speechSynthesis.speak'), 'vocea comentatorului nu e implementată (a rămas stub-ul)');
    assert(body.includes('"ro-RO"'), 'limba ro-RO lipsește din utterance');
    assert(body.includes('isCommentatorEnabled()'), 'verificarea pref-ului lipsește');
    const tog = src.slice(src.indexOf('toggleCommentator()'), src.indexOf('isSpeakingLive()'));
    assert(tog.includes('sm2627_commentator_v1'), 'pref-ul comentatorului nu se salvează');
    assert(!src.includes('isCommentatorEnabled(){return!1}'), 'stub-ul vechi comentator a rămas');
    assert(src.includes('pt.toggleCommentator();smCo'), 'butonul 🎙️ VOCE lipsește din HUD');
    assert(src.includes('stopCommentarySpeech(){') && src.includes('speechSynthesis?.cancel?.()'), 'stopCommentarySpeech nu anulează vocea');

    // ---------- 2) Mock speechSynthesis în jsdom ----------
    const win = app.window;
    win.SpeechSynthesisUtterance = function (t) { this.text = String(t); };
    const mock = {
      speaking: false,
      cancels: 0,
      queue: [],
      cancel() { this.cancels++; this.speaking = false; },
      speak(u) { this.speaking = true; this.queue.push(u.text); },
    };
    win.speechSynthesis = mock;

    // ---------- 3) Start meci (fluxul standard) ----------
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));
    assert(await app.waitFor(/START MECI/, 8000));
    const startBtn = app.document.querySelector('[data-sm-prematch-start]');
    assert(startBtn, 'butonul START lipsește');
    startBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    const engine = win.__smEngine;
    assert(engine, 'motorul nu s-a creat');
    for (let i = 0; i < 60 && engine.phase === 'KICKOFF'; i++) await app.sleep(50);
    assert.notEqual(engine.phase, 'KICKOFF', 'meciul nu a pornit după confirmare');

    // ---------- 4) Linia de deschidere e rostită ----------
    for (let i = 0; i < 40 && !mock.queue.some((t) => t.includes('Începe transmisiunea')); i++) await app.sleep(50);
    assert(
      mock.queue.some((t) => t.includes('Începe transmisiunea')),
      'linia de deschidere nu a fost rostită: ' + JSON.stringify(mock.queue),
    );

    // ---------- 5) Pauza oprește vocea ----------
    const kd = (key, code) => win.dispatchEvent(new win.KeyboardEvent('keydown', { key, code, bubbles: true }));
    const cancelsBefore = mock.cancels;
    kd(' ', 'Space');
    await app.sleep(300);
    assert(mock.cancels > cancelsBefore, 'pauza nu a anulat vocea comentatorului');
    kd(' ', 'Space');
    await app.sleep(300);

    const setHomeGoal = () => {
      engine.ball.x = 70; engine.ball.y = 34;
      engine.homePlayers.slice(0, 6).forEach((p, i) => { p.x = 66 + i; p.y = 30 + i; p.redCard = false; p.aerialAnim = null; });
      engine._registerGoal('home');
    };
    const waitLive = async () => {
      for (let i = 0; i < 80 && engine.phase !== 'LIVE'; i++) await app.sleep(50);
    };

    // ---------- 6) Golul e rostit ----------
    await waitLive();
    const n0 = mock.queue.length;
    setHomeGoal();
    for (let i = 0; i < 40 && mock.queue.length === n0; i++) await app.sleep(50);
    assert(mock.queue.length > n0, 'golul nu a fost rostit de comentator');

    // ---------- 7) Butonul 🎙️ VOCE oprește comentatorul ----------
    const voiceBtn = () => [...app.document.querySelectorAll('button')].find((b) => b.textContent.includes('VOCE'));
    let btn = voiceBtn();
    assert(btn, 'butonul 🎙️ VOCE lipsește');
    assert.equal(btn.getAttribute('aria-pressed'), 'true', 'VOCE nu pornește pornit');
    btn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await app.sleep(300);
    btn = voiceBtn();
    assert(btn, 'butonul a dispărut după click');
    assert.equal(btn.getAttribute('aria-pressed'), 'false', 'VOCE nu s-a oprit');
    assert.equal(win.localStorage.getItem('sm2627_commentator_v1'), '0', 'pref-ul nu s-a salvat');

    // ---------- 8) Fără voce când comentatorul e oprit ----------
    await waitLive();
    const n1 = mock.queue.length;
    setHomeGoal();
    await app.sleep(900);
    assert.equal(mock.queue.length, n1, 'vocea a continuat deși comentatorul e oprit');

    // ---------- 9) Reactivarea comentatorului ----------
    btn = voiceBtn();
    btn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await app.sleep(300);
    btn = voiceBtn();
    assert.equal(btn.getAttribute('aria-pressed'), 'true', 'VOCE nu s-a reactivat');
    assert.equal(win.localStorage.getItem('sm2627_commentator_v1'), '1', 'pref-ul ON nu s-a salvat');
    await waitLive();
    const n2 = mock.queue.length;
    setHomeGoal();
    for (let i = 0; i < 40 && mock.queue.length === n2; i++) await app.sleep(50);
    assert(mock.queue.length > n2, 'reativarea comentatorului nu a repus vocea');

    // ---------- 10) Erori ----------
    assert.deepEqual(app.errors, []);
    console.log('  ✓ comentator KS2027: voce pe liniile meciului (ro-RO), pauza oprește vocea, buton 🎙️ VOCE ON/OFF cu pref');
  } finally {
    app.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
