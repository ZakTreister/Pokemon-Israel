import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
const manifest=JSON.parse(readFileSync('dist/.vite/manifest.json','utf8'));
const entry=Object.keys(manifest).find(key=>manifest[key].isEntry);
assert.ok(entry,'Vite entry missing');
const initial=new Set();
function walk(key){if(initial.has(key))return;initial.add(key);for(const dependency of manifest[key]?.imports??[])walk(dependency);}
walk(entry);
const management='src/pages/manage/ManageDashboardPage.tsx';
assert.ok(manifest[management]?.isDynamicEntry,'management must be a lazy route');
assert.ok(!initial.has(management),'management must not be in the initial static dependency graph');
const bytes=[...initial].reduce((total,key)=>total+(manifest[key]?.file.endsWith('.js')?statSync(join('dist',manifest[key].file)).size:0),0);
console.log('Initial static JavaScript: '+Math.round(bytes/1024)+' KiB; management is lazy.');
assert.ok(bytes<900*1024,'initial JavaScript budget exceeded (900 KiB)');

// Confirm that the magazine CSS is actually shipped with the public entry, not just present in source.
const initialCss=[...new Set([...initial].flatMap(key=>manifest[key]?.css??[]))].map(file=>readFileSync(join('dist',file),'utf8')).join('\n');
for(const selector of ['.cs-mag-hero{','.cs-mag-page-hero--kids{','.cs-mag-page-hero--purple{','.cs-mag-page-hero--editorial{']){
 assert.ok(initialCss.includes(selector),'Missing public magazine styling from the production entry: '+selector);
}
