'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,process.env.FD_STANDALONE?'../Feynman Studio.html':'../index.html')).href;
const key='FeynmanStudio.v1';

async function test(browser) {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('Unexpected network request');});
  page.setDefaultTimeout(10000);
  const loc=s=>page.locator(s).first(),text=s=>loc(s).innerText();
  const act=id=>loc('[data-action="'+id+'"]:visible').click();
  const gen=id=>loc('[data-gen="'+id+'"]:visible').click();
  const tab=id=>loc('[data-tab="'+id+'"]').click();
  const stored=()=>page.evaluate(k=>localStorage.getItem(k),key);
  const locale=async lang=>{
    assert.equal(await loc('html').getAttribute('lang'),lang);
    assert.equal(await text('#language'),lang==='ja'?'English':'日本語');
  };
  // Scan known app text, excluding the language switch and user-supplied text.
  const english=async (selector='body')=>{
    const leftover=await page.evaluate(selector=>{
      const host=document.querySelector(selector);
      const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
      const strings=[];
      for(let node;(node=walker.nextNode());) {
        if(node.parentElement.closest('#language,script,style,noscript,.katex,pre,textarea,[hidden]'))continue;
        strings.push(node.data);
      }
      for(const el of host.querySelectorAll('[aria-label],[title],[placeholder]')) {
        if(!el.closest('#language,[hidden]')) {
          for(const attr of ['aria-label','title','placeholder'])strings.push(el.getAttribute(attr)||'');
        }
      }
      return strings.filter(t=>/[ぁ-んァ-ヶ一-龠々]/.test(t)).slice(0,5);
    },selector);
    assert.deepEqual(leftover,[],selector+' still has Japanese text: '+leftover.join(' '));
  };
  await page.goto(url);
  await locale('ja');
  assert.equal(await text('#title'),'スカラー散乱');
  const initial=await stored();
  await act('language');
  await locale('en');
  assert.equal(await text('#title'),'Scalar scattering');
  assert.equal(await text('#modelText'),'Real scalar field');
  assert.equal(await stored(),initial);
  assert.equal(await loc('[data-action="undo"]').isDisabled(),true);
  await english();
  // Keep the same diagram, selection, viewport, history, metric and exported code.
  await act('metric:-1');await act('plus');await loc('.node[data-id="v1"]').click();
  await tab('tikz');
  const before=await stored(),tikz=await text('#result code');
  const camera=await loc('#scene').getAttribute('transform');
  assert.equal(JSON.parse(before).metric,-1);
  await act('language');await locale('ja');
  assert.equal(await text('#result code'),tikz);
  assert.equal(await loc('#selection').isVisible(),true);
  assert.equal(await loc('#scene').getAttribute('transform'),camera);
  assert.equal(await stored(),before);
  await tab('latex');const latex=await text('#result code');
  await act('language');assert.equal(await text('#result code'),latex);
  await act('undo');assert.equal(await stored(),initial);
  await act('language');await act('redo');assert.equal(await stored(),before);
  await act('language');await page.reload();await locale('en');
  assert.equal(await stored(),before);
  for(const name of ['files','models','groups','settings','export','conventions','help','lagrangian']) {
    await act(name);await english();await page.keyboard.press('Escape');
  }
  await act('lagrangian');await act('custom');await act('customGuide');
  await loc('#customSource').fill('fields: phi\n-g phi^9');
  assert.match(await text('#formerror'),/Term 1.*exponent/);
  await english();await act('close');
  await act('examples');await english('#modal');
  assert.equal(await page.locator('.example').count(),100);
  for (const term of ['真空偏極','vacuum polarization']) {
    await loc('#exSearch').fill(term);
    assert.equal(await loc('#modal [data-action="example:vp"]').isVisible(),true);
  }
  await loc('#modal [data-action="example:vp"]').click();await tab('steps');
  assert.match(await text('#result'),/Electron loop/);await english();
  await tab('uv');await english();
  assert.match(await text('#result'),/Symmetry reduction −2/);
  await act('language');assert.match(await text('#result'),/対称性で 2 次低下/);
  await act('language');
  await act('palette:lines');await loc('#search').fill('electron');
  assert.equal(await page.locator('.propPart').count(),1);
  await act('language');assert.equal(await text('.propPart small'),'電子');
  await loc('#search').fill('電子');await act('language');
  assert.equal(await text('.propPart small'),'Electron');
  await loc('[data-detail="line-e"]').click();await english('#modal');await act('close');
  console.log('PASS  language switching, history, selection, code, metadata, dialogs and bilingual search');

  const problems=await page.evaluate(()=>{
    const found=[],bad=/[ぁ-んァ-ヶ一-龠々]/;
    for(const m of FDModels.models) {
      const labels=[m.name,m.description,...m.vertices.map(v=>v.group),...Object.values(m.fields).map(f=>f.name)];
      for(const t of labels.map(FDLocale.tr))if(bad.test(t))found.push(t);
    }
    const host=document.createElement('div');
    for(const e of FDGraph.examples)for(const sign of [1,-1]){
      const d=FDGraph.example(e.id,sign);
      const calc=FDEngine.calculate(FDGraph.resolve(d),d.graph);
      const meta=FDLocale.example(e);
      host.innerHTML=FDPanels.uvPanel(calc.uv,d.graph,()=>'?')+FDPanels.lesson(d);
      const labels=[FDLocale.title(d),meta.title,meta.note,meta.tip,host.textContent,
        ...calc.factors.map(f=>FDLocale.tr(f.title)),...calc.warnings.map(FDLocale.tr)];
      if(calc.errors.length||labels.some(t=>!t||bad.test(t)))found.push(e.id);
    }
    return found;
  });
  assert.deepEqual(problems,[]);
  await act('examples');await loc('#modal [data-action="example:sunset"]').click();await tab('uv');
  await loc('#result details summary').click();
  await act('language');assert.equal(await page.locator('#result details[open]').count(),1);
  await act('language');await english('#result');
  await act('enumerate');await gen('quick:0');await english('#modal');
  await gen('run');await loc('#genTotal').waitFor();
  assert.equal(await text('#genTotal'),'2');await english('#modal');
  await gen('open:0');await act('language');await act('enumerate');
  assert.equal(await text('#genTotal'),'2');assert.equal(await text('#dialogTitle'),'振幅の一覧');
  await act('close');await act('language');
  console.log('PASS  English models, 100 examples in both signatures and retained enumeration results');

  // Renaming, a fresh visit, a shared link, and an unavailable preference store.
  const customTitle='実験 <A> & test';
  await act('rename');await loc('#newName').fill(customTitle);await act('renameAccept');
  const edited=await stored();
  await act('language');await act('language');
  assert.equal(await text('#title'),customTitle);assert.equal(await stored(),edited);
  await page.goto(url+'?lang=ja&v=1.3#test');await locale('ja');
  assert.equal(await text('#modelText'),'実スカラー場');
  assert.equal(await stored(),edited);
  await act('language');await locale('en');
  assert.equal(new URL(page.url()).search,'?lang=en&v=1.3');assert.equal(new URL(page.url()).hash,'#test');
  assert.equal(await stored(),edited);
  await loc('#saved [data-action="resume"]').click();assert.equal(await text('#title'),customTitle);
  await act('language');await page.reload();await locale('ja');
  assert.equal(await text('#title'),customTitle);
  await page.goto(url+'?lang=en');await locale('en');
  await page.goto(url);await locale('ja');
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}}));
  await page.goto(url+'?lang=invalid');await locale('ja');
  for(const width of [960,810,600,571,570,404,390,320]){
    await page.setViewportSize({width,height:800});
    await act('language');await locale('en');
    const offsets=await page.evaluate(()=>['header','#toolrow','#tabs'].map(s=>{
      const el=document.querySelector(s);return el.scrollWidth-el.clientWidth;
    }));
    assert.deepEqual(offsets,[0,0,0],'Toolbar overflow at '+width);
    await act('language');await locale('ja');
  }
  assert.deepEqual(issues,[]);
  console.log('PASS  custom titles, explicit language links, saved work, blocked storage and narrow screens');
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.FD_BROWSER||'chrome',headless:true});
  try {await test(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
