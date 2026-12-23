'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
for (const file of ['models','scalar','graph','engine','export']) require('../'+file);
const G=FDGraph,M=FDModels,E=FDEngine,X=FDExport;
const dir=process.env.FD_SCREEN||fs.mkdtempSync(path.join(require('os').tmpdir(),'fd-tex-'));
const run=(file,args)=>execFileSync(file,args,{cwd:dir,stdio:'pipe',timeout:420000});
function compile(name,txt) {
  fs.writeFileSync(path.join(dir,name+'.tex'),txt);
  try {run('pdflatex',['-no-shell-escape','-interaction=nonstopmode','-halt-on-error',name+'.tex']);}
  catch (e) {console.log(e.stdout?.toString().slice(-1800));throw e;}
  assert(fs.statSync(path.join(dir,name+'.pdf')).size>0);
}
const docs=G.examples.map(ex=>G.example(ex.id));
const self=G.blank('scalar');
const v=G.insert(G.resolve(self),self.graph,'phi4',0,0);
G.connect(G.resolve(self),self.graph,{node:v.id,port:0},{node:v.id,port:2});
docs.push(self);
const custom=G.blank('custom','fields: phi, X_1\n- lambda_2/4 phi^2 X_1^2');
G.insert(G.resolve(custom),custom.graph,G.resolve(custom).vertices[0].id,0,0);docs.push(custom);
let first=X.document(G.resolve(docs[0]),docs[0].graph);
compile('first',first);
const lines=['\\documentclass{article}','\\usepackage[margin=1cm, paperwidth=120cm, paperheight=28cm]{geometry}',
  '\\usepackage{amsmath,tikz}',first.match(/\\usetikzlibrary[^\n]+/)[0],'\\pagestyle{empty}','\\begin{document}'];
docs.forEach((doc,i)=>{
  const m=G.resolve(doc),r=E.calculate(m,doc.graph),plus=E.calculate(G.resolve({...doc,metric:-1}),doc.graph);
  assert(!r.errors.length);
  lines.push(X.tikz(m,doc.graph,{colors:true,arrows:true,internal:true}),'\\par',X.tikz(m,doc.graph,{colors:false,showLabels:false,showMomenta:false}),
    '\\par',`$\\displaystyle ${r.latex}$`,'\\par',`$\\displaystyle ${plus.latex}$`,'\\clearpage');
});
for(const base of M.models) for (const model of [base,M.forMetric(base,-1)]) for (const v of model.vertices) {
  const g=G.empty();
  G.insert(model,g,v.id,0,0);
  const r=E.calculate(model,g);assert(!r.errors.length);
  lines.push(X.tikz(model,g,{colors:true}),'\\par',`$\\displaystyle ${v.term}\\qquad ${M.displayRule(v)}$`,'\\par',
    `$\\displaystyle ${r.latex}$`,'\\par');
}
for(const base of M.models) for(const m of [base,M.forMetric(base,-1)]) for (const field of G.freeFields(m)) {
  const g=G.empty();G.insertWire(m,g,field,0,0);
  lines.push(X.tikz(m,g),'\\quad',`$\\displaystyle ${E.lineRule(m,field)}$`,'\\par');
}
lines.push('\\end{document}');
compile('diagrams',lines.join('\n'));
console.log('Compiled',docs.length,'diagrams with color + plain variants and',M.models.reduce((a,m)=>a+m.vertices.length,0),'built-in vertex entries plus propagators in both signatures using pdfLaTeX.');
if (process.env.FD_SCREEN) run('pdftoppm',['-png','-r','165','-singlefile','first.pdf','first']);
