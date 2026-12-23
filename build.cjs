'use strict';
// Rebuild the portable file directly from the tested local sources. No bundler,
// server, network access, or external JavaScript dependencies are needed.
const fs=require('node:fs');
const path=require('node:path');
const base=__dirname;
const read=name=>fs.readFileSync(path.join(base,name),'utf8');
const data=(name,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(base,name)).toString('base64');
const css=read('vendor/katex/katex.min.css')
  .replace(/,url\(fonts\/[^)]+\.(woff|ttf)\) format\("[^"]+"\)/g,'')
  .replace(/url\((fonts\/[^)]+\.woff2)\)/g,(_,name)=>'url('+data('vendor/katex/'+name,'font/woff2')+')');
if (/url\(fonts\//.test(css)) throw Error('A font was not inlined.');
const scripts=[];
const assembled=read('index.html')
  .replace(/<link rel="stylesheet" href="vendor\/katex\/katex.min.css">/,()=>'<style>'+css+'</style>')
  .replace(/<link rel="stylesheet" href="style\.css(?:\?v=[\d.]+)?">/,()=>'<style>'+read('style.css')+'</style>')
  .replaceAll('logo.svg',data('logo.svg','image/svg+xml'))
  .replace(/^[ \t]*<script defer src="([^"?]+)(?:\?v=[\d.]+)?"><\/script>\r?\n/gm,(_,name)=>{
    scripts.push('<script>\n'+read(name).replace(/<\/script/gi,'<\\/script')+'\n</script>');
    return '';
  })
  .replace('</body>',()=>scripts.join('\n')+'\n</body>')
  .replace('<html lang="ja">',()=>'<html lang="ja">\n<!-- Feynman Studio 1.2 / KaTeX v0.16.22\n'+read('vendor/katex/LICENSE')+'-->');
if (/<script defer src=|<link rel="stylesheet"/.test(assembled)) throw Error('An external script or stylesheet was not inlined.');
const file=path.join(base,'Feynman Studio.html');
fs.writeFileSync(file,assembled);
console.log('Built',path.basename(file),fs.statSync(file).size,'bytes.',scripts.length,'scripts embedded.');
