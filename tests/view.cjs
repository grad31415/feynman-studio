'use strict';
const {chromium} = require('playwright');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:process.env.FD_BROWSER||'chrome',headless:true});
  try {
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e));
    page.on('console',m=>{if(m.type()!=='debug') console.log(m.type(),m.text().slice(0,250));});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    page.setDefaultTimeout(3800);
    const act=id=>page.locator('[data-action="'+id+'"]:visible').first().click();
    const shot=async name=>{
      await page.evaluate(async()=>{await document.fonts.ready;});
      await page.waitForTimeout(280);
      await page.screenshot({path:path.join(process.env.FD_SCREEN||require('os').tmpdir(),name+'.png')});
    };
    for(const [width,height] of [[1440,900],[1280,720],[390,844],[1024,768]]) {
      await page.setViewportSize({width,height});await shot('fd'+width);
    }
    await page.setViewportSize({width:1440,height:900});
    await act('examples');await shot('library');
    await act('example:qcd');await shot('qcd');
    await act('lagrangian');await shot('model');
    await act('custom');await shot('custom');
    await act('applyModel');
    await shot('empty');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
