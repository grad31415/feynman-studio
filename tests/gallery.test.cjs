'use strict';
// Walk the bundled data in the browser as well as through the node API. The
// contact sheets are optional diagnostics, saved only in FD_SCREEN.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:process.env.FD_BROWSER||'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1366,height:850}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../Feynman Studio.html')).href);
    await page.evaluate(()=>document.fonts.ready);
    const totals=await page.evaluate(async()=>{
      const counts={examples:0,signatures:0,loops:0,tensorDefinitions:0};
      const action=a=>document.querySelector('[data-action="'+a+'"]').click();
      const tab=a=>document.querySelector('[data-tab="'+a+'"]').click();
      const check=(yes,id)=>{if(!yes) throw Error(id);};
      for(const [i,ex] of FDGraph.examples.entries()) {
        if (i%8===0) await new Promise(f=>requestAnimationFrame(f));
        action('examples');action('example:'+ex.id);
        const data=FDGraph.example(ex.id),el=document.getElementById('scene');
        check(el.querySelectorAll('.edge').length===data.graph.edges.length,ex.id+' broken edges');
        check(el.querySelectorAll('.node').length===data.graph.nodes.length,ex.id+' broken nodes');
        for (const sign of [1,-1]) {
          action('metric:'+sign);
          tab('amplitude');
          check(!document.querySelector('#result .katex-error')&&document.querySelector('.formula annotation'),ex.id+' amplitude');
          tab('steps');
          check(!document.querySelector('#result .katex-error'),ex.id+' steps');
          if(document.querySelector('.tensorDefs')) counts.tensorDefinitions++;
          tab('uv');
          check(!document.querySelector('#result .katex-error')&&document.querySelector(ex.loops?'.uvBlock':'.uvTree'),ex.id+' UV');
          tab('latex');check(document.querySelector('pre').textContent.includes('mathcal{M}'),ex.id+' LaTeX');
          tab('tikz');check(document.querySelector('pre').textContent.includes('tikzpicture'),ex.id+' TikZ');
          counts.signatures++;
        }
        counts.examples++;if(ex.loops) counts.loops++;
      }
      return counts;
    });
    assert.equal(totals.signatures,200);assert.equal(totals.loops,21);
    console.log('PASS 100 examples in all five tabs, both signatures',totals);
    if(process.env.FD_SCREEN) {
      await page.setViewportSize({width:1600,height:1150});
      await page.evaluate(()=>{
        document.body.insertAdjacentHTML('beforeend','<div id="sheet" style="z-index:200;position:fixed;inset:0;background:white;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(5,1fr)"></div>');
      });
      for(let i=0;i<5;i++){
        await page.evaluate(i=>{
          document.querySelector('#sheet').innerHTML=FDGraph.examples.slice(i*20,i*20+20).map(ex=>{
            const d=FDGraph.example(ex.id),svg=FDArt.svg(FDGraph.resolve(d),d.graph,{});
            return '<div style="padding:8px;border:1px solid #ddd;overflow:hidden"><strong>'+ex.number+' '+ex.title+'　'+ex.note+'</strong><div style="height:180px;display:flex;justify-content:center">'+svg.replace('<svg ','<svg style="width:100%;height:100%" ')+'</div></div>';
          }).join('');
        },i);
        await page.screenshot({path:path.join(process.env.FD_SCREEN,'sheet'+i+'.png')});
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
