// Verifică faptul că versiunea jocului este aceeași în package.json, în titlul paginii și în service worker.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const sw=fs.readFileSync(path.join(root,'public/sw.js'),'utf8');

const pkgVersion=String(pkg.version||'').trim();
const titleMatch=html.match(/<title>[^<]*?(v\d+\.\d+\.\d+)<\/title>/);
const cacheMatch=sw.match(/const\s+CACHE_VERSION\s*=\s*['"]sm2627-(v\d+\.\d+\.\d+)['"]/);

assert(pkgVersion,/package.json nu are o versiune validă/);
assert(titleMatch,'titlul paginii nu conține o versiune vX.Y.Z');
assert(cacheMatch,'CACHE_VERSION din public/sw.js nu conține o versiune vX.Y.Z');

const titleVersion=titleMatch[1],cacheVersion=cacheMatch[1];
assert.equal(titleVersion,`v${pkgVersion}`,`titlul paginii (${titleVersion}) nu corespunde versiunii din package.json (v${pkgVersion})`);
assert.equal(cacheVersion,`v${pkgVersion}`,`CACHE_VERSION (${cacheVersion}) nu corespunde versiunii din package.json (v${pkgVersion})`);
console.log(`  ✓ versiunea ${pkgVersion} e sincronizată în package.json, titlul paginii și service worker`);
