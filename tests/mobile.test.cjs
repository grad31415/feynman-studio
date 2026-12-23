'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:process.env.FD_BROWSER||'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(4000);
    const loc=s=>page.locator(s).first();
    const tap=id=>loc('[data-action="'+id+'"]:visible').tap();
    const shot=async name=>{if(process.env.FD_SCREEN) await page.screenshot({path:path.join(process.env.FD_SCREEN,name+'.png')});};
    await page.goto(pathToFileURL(path.resolve(__dirname,'../Feynman Studio.html')).href);
    await page.evaluate(()=>document.fonts.ready);
    await shot('phone');
    assert.equal(await loc('#modelText').textContent(),'実スカラー場');
    assert.equal(await page.locator('#result').evaluate(e=>e.scrollWidth<=e.clientWidth+2),true);
    await tap('examples');await tap('example:ann');
    await tap('files');await tap('new');
    await tap('parts');await loc('.part[data-type="eeA"]').tap();
    await tap('parts');await loc('.part[data-type="mmA"]').tap();
    assert.equal(await page.locator('.node').count(),2);
    for (const id of [1,2]) {
      const circle=loc('.end[data-id="v'+id+':2"] circle:last-child');
      const box=await circle.boundingBox();
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    }
    assert.equal(await page.locator('.edge').count(),1);
    await shot('phone-assembly');
    await tap('parts');await tap('models');await tap('model:bsm');
    assert.equal(await page.locator('.part').count(),77);
    await tap('examples');await tap('example:portal');
    assert.match(await loc('#title').innerText(),/ヒッグス/);
    await page.locator('[data-tab="steps"]').tap();
    await tap('expand');await shot('phone-steps');
    await tap('expand');await tap('parts');await tap('lagrangian');
    await tap('custom');await shot('phone-custom');
    await tap('close');
    if (await page.locator('body.parts').count()) await tap('parts');
    await tap('toggleMetric');
    assert.equal(await loc('#mobileSign').innerText(),'−+++');
    await tap('examples');await loc('#exGroup').selectOption('重力');await shot('phone-gallery');
    await tap('example:gr-loop');await loc('[data-tab="uv"]').tap();
    await tap('expand');await shot('phone-uv');await tap('expand');
    assert.match(await loc('#result').innerText(),/D = 4/);
    await tap('files');await tap('new');
    await tap('parts');await tap('palette:lines');await shot('phone-palette');
    await loc('.part[data-type="line-grav"]').tap();
    assert.equal(await page.locator('.wire').count(),1);
    for(const [port,type] of [[0,'phiphiH'],[1,'chichiH']]) {
      await loc('.end[data-id="w1:'+port+'"] circle:last-child').tap();
      await tap('parts');
      if (port===0) await tap('palette:vertices');
      await loc('.part[data-type="'+type+'"]').tap();
    }
    assert.equal(await page.locator('#scene .edge').count(),1);
    assert.equal(await page.locator('#scene .wire').count(),0);
    await shot('phone-gravity');
    assert.deepEqual(errors,[]);
    console.log('PASS  offline single-file at 390px, touch controls, 2-tap connections, model choice, steps, input, metrics, gallery, UV and graviton assembly');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
