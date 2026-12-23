'use strict';
const {execFileSync}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
for (const file of ['models','scalar','graph','engine','art','panels']) require('../'+file);
const dir=process.env.FD_SCREEN||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fd-tex-'));
const lines=['\\documentclass{article}','\\usepackage{amsmath}','\\begin{document}','\\newsavebox{\\diagram}'];
const keys=[];
for(const e of FDGraph.examples) for (const s of [1,-1]) {
  const d=FDGraph.example(e.id,s),r=FDEngine.calculate(FDGraph.resolve(d),d.graph);
  const uv=FDPanels.uvLatex(r.uv,d.graph);
  for(const formula of [r.latex,...(uv?[uv]:[])]) {
    keys.push([e.id,s,formula.length]);
    lines.push(`\\sbox{\\diagram}{$\\displaystyle ${formula}$}\\typeout{WIDTH${keys.length-1}=\\the\\wd\\diagram}`);
  }
}
lines.push('\\end{document}');
fs.writeFileSync(path.join(dir,'width.tex'),lines.join('\n'));
const out=execFileSync('pdflatex',['-no-shell-escape','-interaction=nonstopmode','-halt-on-error','width.tex'],{cwd:dir,stdio:'pipe',timeout:60000,encoding:'utf8'});
const boxes=[...out.matchAll(/WIDTH(\d+)=([\d.]+)pt/g)].map(([,i,w])=>[Math.ceil(+w),...keys[i]]);
assert.equal(boxes.length,keys.length);
const maximum=Math.max(...boxes.map(b=>b[0]));
console.log('TeX equations measured',boxes.length,'maximum width rounded up',maximum,'pt');
assert(maximum<=345,JSON.stringify(boxes.filter(b=>b[0]>345)));
console.log(boxes.filter(([w,id,s])=>s===1&&w>310).sort((a,b)=>b[0]-a[0]).map(([w,id,s,n])=>id+':'+w+'/'+n).join(' '));
