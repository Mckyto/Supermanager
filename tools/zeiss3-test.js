// Zeiss-3 (v10.55.310): contracte UI/mobil, verificate pe CSS-ul real din public/index.html (jsdom).
// Geometria reală (overflow, ținte, acoperiri, focus, dialoguri) e dovedită în Chromium; aici rămân contractele
// care nu pot regresa tăcut: clasele arbitrare restaurate, scroll-ul intern al clasamentului, regulile mobile
// (ținte ≥44px, text ≥11px), scroll-padding pentru barele sticky și :focus-visible.
// Pe altă copie (ex. codul vechi): ZEISS3_HTML=/cale/index.html node tools/zeiss3-test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');

const file = process.env.ZEISS3_HTML || path.join(__dirname, '..', 'public', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const dom = new JSDOM(html, { runScripts: 'outside-only' });
const doc = dom.window.document;
// Toate blocurile <style> ale paginii, parsate de CSSOM-ul jsdom (cu media-ul fiecărei reguli).
const styleEl = doc.createElement('style');
styleEl.textContent = [...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n');
doc.head.appendChild(styleEl);
const rules = [];
(function walk(list, media) {
  for (const r of list) {
    if (r.media) walk(r.cssRules, r.media.mediaText);
    else if (r.selectorText) rules.push({ sel: r.selectorText, css: r.style.cssText.replace(/\s+/g, ''), media: media || '' });
    else if (r.cssRules) walk(r.cssRules, media);
  }
})(styleEl.sheet.cssRules, '');

// has(selector, declarație, regex pentru media): există o regulă cu selectorul (conține) și declarația.
const norm = (s) => String(s).replace(/\s+/g, '');
const has = (selector, decl, mediaRe) => rules.some((r) => r.sel.includes(selector)
  && (!decl || r.css.includes(norm(decl)))
  && (!mediaRe || mediaRe.test(r.media)));
const MOBILE = /max-width:\s*767px/;
const DESKTOP768 = /min-width:\s*768px/;

// 1) Cele 16 clase arbitrare lipsă din CSS-ul compilat sunt restaurate (Zeiss-3 pasul 1).
const restored = [
  ['.min-h-\\[44px\\]', 'min-height:44px'],
  ['.aspect-\\[4\\/5\\]', 'aspect-ratio:4/5'],
  ['.h-\\[165px\\]', 'height:165px'],
  ['.h-\\[60px\\]', 'height:60px'],
  ['.max-h-\\[320px\\]', 'max-height:320px'],
  ['.max-w-\\[104px\\]', 'max-width:104px'],
  ['.max-w-\\[300px\\]', 'max-width:300px'],
  ['.min-w-\\[200px\\]', 'min-width:200px'],
  ['.min-w-\\[82px\\]', 'min-width:82px'],
  ['.rounded-t-\\[1\\.25rem\\]', 'border-top-radius:1.25rem'], // jsdom comprimă colțurile de sus în forma de shorthand
  ['.text-\\[10\\.5px\\]', 'font-size:11px'],
  ['.text-\\[9\\.5px\\]', 'font-size:11px'],
  ['.tracking-\\[0\\.16em\\]', 'letter-spacing:0.16em'],
  ['.w-\\[132px\\]', 'width:132px'],
  ['.w-\\[92\\%\\]', 'width:92%'],
];
for (const [sel, decl] of restored) assert(has(sel, decl), `clasa ${sel} lipsește din CSS (${decl})`);
assert(has('.sm\\:max-w-\\[360px\\]', 'max-width:360px', /min-width:\s*640px/), 'sm:max-w-[360px] lipsește din CSS');

// 2) Clasamentul are scroll intern pe mobil (overflow 223px → 0).
assert(/data-sm-standings-view/.test(html) && /sm-standings-frame/.test(html), 'containerul clasamentului lipsește din markup');
assert(has('.sm-standings-frame', 'overflow-x:auto!important', MOBILE), 'clasamentul nu are overflow-x:auto pe mobil');

// 3) Ținte tactile ≥44px pe mobil (≤767px).
assert(has('button:not(.sm-dense)', 'min-height:44px', MOBILE), 'butoanele nu au min-height 44px pe mobil');
assert(has('button:not(.sm-dense)', 'min-width:44px', MOBILE), 'butoanele nu au min-width 44px pe mobil');
assert(has('select', 'min-height:44px', MOBILE), 'select-urile nu au min-height 44px pe mobil');
assert(has('textarea', 'min-height:44px', MOBILE), 'textarea nu are min-height 44px pe mobil');
assert(has('label:has(input)', 'min-height:44px', MOBILE), 'etichetele cu control nu au zonă de atingere 44px pe mobil');
assert(has('.sm-command-header button', 'min-width:44px', MOBILE), 'butoanele din header nu au min-width 44px pe mobil');
assert(has('.sm-standings-pages button', 'min-height:44px', MOBILE), 'butonul „Vezi goluri și formă” nu are 44px pe mobil');

// 4) Text de conținut ≥11px pe mobil.
assert(has('.text-\\[10px\\]', 'font-size:11px', MOBILE), 'text-[10px] nu urcă la 11px pe mobil');
assert(has('.sm-week-chain-sub', 'font-size:11px', MOBILE), 'sm-week-chain-sub nu urcă la 11px pe mobil');
assert(has('.sm-mobile-current-name', 'font-size:11px', MOBILE), 'eticheta ecranului curent nu urcă la 11px pe mobil');
assert(has('[style*="font-size: 9px"]', 'font-size:11px', MOBILE), 'textul inline de 9px nu urcă la 11px pe mobil');

// 5) Scroll-padding: controlul adus în vizor nu e acoperit de barele sticky (sus) sau de nav-ul fix (jos).
assert(has('html', 'scroll-padding-top:120px'), 'scroll-padding-top pe mobil lipsește');
assert(has('html', 'scroll-padding-bottom:72px', MOBILE), 'scroll-padding-bottom pe mobil lipsește');
assert(has('html', 'scroll-padding-top:260px', DESKTOP768), 'scroll-padding-top pentru 768 lipsește');
assert(has('.sm-subtabs-bar', 'top:113px', DESKTOP768), 'subtab-ul sticky nu e lipit sub headerul de 113px la 768');

// 6) Focus vizibil la tastatură: :focus-visible cu outline explicit.
assert(rules.some((r) => /:focus-visible/.test(r.sel) && /outline:\d/.test(r.css)), ':focus-visible fără outline explicit în CSS');

console.log(`  ✓ Zeiss-3: ${restored.length + 1} clase arbitrare restaurate, clasament cu scroll intern, ținte ≥44px și text ≥11px pe mobil, scroll-padding, :focus-visible`);
