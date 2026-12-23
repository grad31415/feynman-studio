'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.join(__dirname,process.env.FD_STANDALONE?'../Feynman Studio.html':'../index.html')).href;
const scr=process.env.FD_SCREEN;
const channel=process.env.FD_BROWSER||'chrome';

async function test(browser) {
  const page=await browser.newPage({viewport:{width:1280,height:720},acceptDownloads:true});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('requestfailed',r=>errors.push('failed request '+r.url()));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network access');});
  const get=s=>page.locator(s).first(),click=s=>get(s).click(),text=s=>get(s).innerText();
  const act=s=>click('[data-action="'+s+'"]:visible');
  const gen=s=>click('[data-gen="'+s+'"]:visible');
  const choose=(s,v)=>get(s).selectOption(v);
  const doc=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('FeynmanStudio.v1')));
  const copy=async name=>{await gen(name);return page.evaluate(()=>window.copied);};
  const total=async n=>{
    await get('#genTotal').waitFor({state:'visible'});
    assert.equal(await get('#genTotal').getAttribute('data-count'),String(n));
    assert.equal(await page.locator('.katex-error').count(),0);
  };
  const run=async n=>{await gen('run');await total(n);};
  const shot=async id=>{if(scr)await page.screenshot({path:path.join(scr,'search-'+id+'.png')});};
  const exported=async()=>{
    const wait=page.waitForEvent('download');await gen('file');
    const f=await wait;
    return fs.readFile(await f.path(),'utf8');
  };
  const fits=async label=>{
    const bad=await page.evaluate(()=>[...document.querySelectorAll('#modal,#modal .dbody,#modal .dfoot,#genBody,.genSide,.genParams,.genCard,.genRowButtons,#genStates,.genList,.genOverview')].
      filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className||el.id,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(bad,[],label+' '+JSON.stringify(bad));
  };
  try {
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copied=t}}));
    await page.goto(url);
    await page.evaluate(()=>document.fonts.ready);
    await act('enumerate');
    assert.equal(await get('#genModel').inputValue(),'scalar');
    assert.equal(await get('[data-species="3"]').inputValue(),'phi');
    await act('close');
    await act('examples');await act('example:ann');
    const first=await doc();
    await act('enumerate');
    assert.equal(await get('#genModel').inputValue(),'sm');
    assert.equal(await get('[data-species="3"]').inputValue(),'~m');
    await shot('conditions');
    await run(3);
    assert.equal(await get('.genProc annotation').textContent(),'e^-\\,e^+\\to \\mu^-\\,\\mu^+');
    assert.equal(await page.locator('.genPreview svg').count(),3);
    assert.deepEqual(await doc(),first);
    const raw=await copy('copy:0');
    assert.match(raw,/i\\mathcal\{M\}_\{1\}/);
    assert.match(await copy('tikz:0'),/\\begin\{tikzpicture\}/);
    await gen('metric');
    assert.equal((await doc()).metric,-1);
    assert.notEqual(await copy('copy:0'),raw);
    await gen('metric');assert.equal(await copy('copy:0'),raw);
    await gen('settings');await gen('quick:2');
    await click('#genTerms summary');
    assert.equal(await page.locator('[data-vertex]:checked').count(),1);
    await gen('none');assert(await get('#genRun').isDisabled());
    await get('[data-vertex="1"]').check();
    await get('#genLoops').fill('-1');assert(await get('#genRun').isDisabled());
    await get('#genLoops').fill('1');await run(3);
    assert.match(await text('.genList'),/s チャネル/);assert.match(await text('.genList'),/t チャネル/);
    assert.match(await text('.genList'),/u チャネル/);assert.match(await text('.genList'),/log Λ/);
    const tex=await exported();
    assert.equal(tex.match(/\\begin\{tikzpicture\}/g).length,3);
    assert.equal(tex.match(/\\sim \\log/g).length,3);
    assert.match(tex,/\\sum_\{a=1\}\^\{3\}/);
    await gen('latex');await get('#genSource').waitFor();
    const eq=await get('#genSource').inputValue();
    assert.match(eq,/i\\mathcal\{M\}_\{3\}/);
    assert.equal(await copy('copyAll'),eq);
    await gen('list');await gen('settings');await choose('#genMode','connected');await run(7);
    await gen('settings');await get('#genNoSelf').check();await run(3);
    await gen('settings');await choose('#genMode','1pi');await run(3);
    console.log('PASS  SM external states, metric, filters, LaTeX, TikZ, UV and complete .tex document');

    await gen('settings');await gen('quick:1');await run(18);
    assert.equal(await page.locator('.genCard').count(),6);
    await gen('page:1');assert.equal(await text('.genRank'),'#7');
    await get('#genPage').fill('3');await get('#genPage').blur();
    assert.equal(await text('.genRank'),'#13');
    await gen('page:1');await gen('uv:6');
    assert.match(await text('#result'),/さらに 4 次低下/);
    assert.match(await text('.uvEstimate'),/log/);
    assert.equal((await doc()).graph.nodes.length,4);
    const visible=await get('.uvDelta').evaluate(b=>b.getBoundingClientRect().bottom<=document.querySelector('#result').getBoundingClientRect().bottom+1);
    assert(visible,'show the reduction without scrolling');
    await act('enumerate');await total(18);assert.equal(await text('.genActive .genRank'),'#7');
    await gen('settings');await gen('quick:0');
    await choose('[data-species="0"]','~e');
    assert.match(await text('#genCharge'),/電荷/);
    await run(0);assert.equal(await page.locator('.genCard').count(),0);
    await gen('settings');await gen('clear');
    for(const [el,id] of [['In','e'],['In','~e'],['Out','m'],['Out','~m']])await choose('#genAdd'+el,id);
    await get('#genLoops').fill('1');await run(7);
    await gen('open:2');await act('enumerate');await total(7);
    assert.equal(await text('.genActive .genRank'),'#3');
    await gen('settings');await gen('quick:0');await choose('#genMode','1pi');await run(0);
    await gen('settings');await gen('quick:3');await run(4);
    await gen('settings');await gen('quick:4');await run(4);
    await gen('settings');await gen('quick:5');await run(4);
    assert.equal(await page.locator('.genCard').count(),4);
    await gen('settings');await gen('quick:2');await gen('clear');
    await get('#genLoops').fill('2');await choose('#genMode','connected');await run(1);
    assert.match(await copy('copy:0'),/\\mathrm\{vac\}/);
    console.log('PASS  worker, pagination, editable diagrams, distinct incoming and outgoing legs, vacuum and six shortcuts');

    await gen('settings');await gen('quick:1');
    for(let i=0;i<4;i++)await gen('dup:3');
    await run(15120);
    assert.match(await text('.genResultNote'),/先頭 500 件/);
    await gen('expand');assert(await get('.unfold').isVisible());await gen('expand');
    await gen('latex');await get('#genSource').waitFor();
    const partial=await get('#genSource').inputValue();
    assert.match(partial,/500 of 15120 diagrams \(partial list only\)/);
    assert.doesNotMatch(partial,/\\sum_\{a=1\}/);
    assert.equal(partial.match(/i\\mathcal\{M\}_\{\d+\}/g).length,500);
    await gen('list');await gen('more');await total(15120);
    assert.match(await text('.genResultNote'),/先頭 2,000 件/);
    await get('#genPage').fill('334');await get('#genPage').blur();
    assert.equal(await page.locator('.genCard').count(),2);
    await gen('settings');
    for(let i=0;i<12;i++)await gen('dup:3');
    await choose('#genLimit','0');await run(364935301226496000n);
    assert.equal(await page.locator('.genCard').count(),0);
    await shot('large');
    await gen('settings');await gen('quick:3');await get('#genLoops').fill('7');
    const before=await doc();
    await gen('run');await get('#genProgress').waitFor();await gen('settings');
    assert.deepEqual(await doc(),before);assert(await get('#genModel').isVisible());
    await gen('previous');await total(364935301226496000n);
    console.log('PASS  500- and 2,000-result caps, 64-bit count, partial export and worker cancellation');
    await gen('settings');await gen('quick:1');
    for(const width of [320,360,390,520,640,768,950,1024,1280]) {
      await page.setViewportSize({width,height:760});
      const toolbar=await page.evaluate(()=>{
        const [left,right]=[...document.querySelectorAll('#toolrow>.tools')].map(el=>el.getBoundingClientRect());
        return {overlap:left.right>right.x+1,clipped:right.right>innerWidth};
      });
      assert.deepEqual(toolbar,{overlap:false,clipped:false},'toolbar '+width+' '+JSON.stringify(toolbar));
      await fits('form '+width);
      await run(18);await fits('results '+width);
      if(width===390)await shot('phone');
      await gen('settings');
    }
    await gen('quick:2');await run(3);await gen('open:0');
    assert.equal((await doc()).modelId,'scalar');
    await act('undo');assert.deepEqual((await doc()).graph,before.graph);
    assert.deepEqual(errors,[]);
    console.log('PASS  mobile toolbar and modal widths, undo, no network or console errors ('+channel+')');
  } catch(e) {await shot('failed');throw e;}
}
(async()=>{
  const browser=await chromium.launch({channel,headless:true});
  try {await test(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
