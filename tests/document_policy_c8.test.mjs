import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = f => readFileSync('out/'+f,'utf8');
const global = read('_headers').split('\n').slice(1).filter(l=>l.trim()).map(l=>l.trim());
const policy = global.find(l=>l.startsWith('Content-Security-Policy:')).slice('Content-Security-Policy:'.length).trim();
const directives = s=>s.split(';').map(d=>d.trim()).filter(Boolean);
const expected = directives(policy).filter(d=>!['frame-ancestors','sandbox','report-uri'].includes(d.split(/\s/)[0]));
for(const page of ['index.html','404.html']){
  test(page+' sets the supported document policy before any resource or navigation',()=>{
    const s = read(page);
    const head = s.split('</head>')[0];
    const csp = [...head.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"\s*\/?>/gi)];
    assert.equal(csp.length,1);
    assert.deepEqual(directives(csp[0][1].replaceAll('&#x27;',"'")),expected);
    assert.ok(head.includes('<meta name="referrer" content="no-referrer"'));
    const first = s.search(/<(?:link|script|img|base|body)\b/i);
    assert.ok(first>head.indexOf('<meta name="referrer"') && first>csp[0].index);
    assert.ok(global.includes('Referrer-Policy: no-referrer'));
    assert.ok(directives(policy).includes("frame-ancestors 'none'"));
  });
}
