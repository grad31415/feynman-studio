'use strict';
// Optional offline source pack. The app itself does not depend on this script
// or the archive. This uses the Windows bundled tar (bsdtar) for ZIP output.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
for(const file of ['models','scalar','graph','engine','art','export','panels']) require('./'+file);
const root=fs.mkdtempSync(path.join(process.env.FD_SCREEN||os.tmpdir(),'studio-pack-'));
const archive=path.resolve(__dirname,'作例100.zip');
const folder='Feynman-Studio-examples',src=path.join(root,folder);
const G=FDGraph, X=FDExport, R=String.raw, files=[];
fs.mkdirSync(src);
function write(file,body) {
  fs.writeFileSync(path.join(src,file),body.trimEnd()+'\n','utf8');
  files.push(file);
}
const info=[
  '# Feynman Studio 1.2　作例100選','',
  '各フォルダーの先頭3桁はアプリの作例番号です。HTML アプリはこの ZIP と独立して動きます。','',
  '- `diagram.feynman.json` を「ファイル」→「ファイルを開く」で読み込むと、図の続きを編集できます。計量は左上で切り替えられます。',
  '- `diagram.tex` は本文に貼れる TikZ 図です。ファイル先頭のコメントに必要なパッケージを示します。',
  '- `mostly-minus.tex` と `mostly-plus.tex` はそれぞれ (+−−−) と (−+++) の振幅です。数式環境を含むため、そのまま本文に貼れます。`amsmath` を読み込んでください。',
  '- ループ図の `uv.tex` では、4次元の表面的な発散次数とカットオフ Λ への依存を示します。μ は基準尺度です。`diag` は単独の図の上限、`sym` は対称性による次数の変化、`fixed` は固定運動量による変化です。`local,sum` は必要な図を足したときの局所項の上限で、`add` は和による追加の変化です。係数や積分値は評価していません。添字 1,2 は第1のブロック内の第2部分図です。',
  ...(process.argv.includes('--pdf')?['- このフォルダーにある2冊の PDF はそれぞれ100ページです。各例には日本語の見どころとしおりがあります。作例番号とページ番号が一致します。']:[]),
  '- 全体をまとめて組版するには、展開したフォルダーで `pdflatex all-mostly-minus.tex` または `pdflatex all-mostly-plus.tex` を実行してください。','',
  '時間成分の符号を s とし、反変運動量を固定して変換します。平面波は $e^{-is p\\cdot x}$、$\\not p=s\\gamma^\\mu p_\\mu$、$\\{\\gamma^\\mu,\\gamma^\\nu\\}=2s g^{\\mu\\nu}$ です。光子とグルーオンは Feynman ゲージ、W と Z はユニタリーゲージ、重力は線形 de Donder ゲージです。重力モデルでは h は重力子を表します。','',
  '| 番号 | 分野 | 過程・図 | ループ | 見どころ |','|---|---|---|---:|---|'
];
const signatures=[[1,'mostly-minus'],[-1,'mostly-plus']];
const catalogs=new Map(signatures.map(([s,name])=>[s,[R`\documentclass[10pt,a4paper]{article}
\usepackage[margin=18mm]{geometry}
\usepackage{amsmath,tikz}
\usetikzlibrary{arrows.meta,decorations.markings,decorations.pathmorphing}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\begin{document}`]]));
const groups={'スカラー':'Scalar','湯川':'Yukawa','QED':'QED','QCD':'QCD','電弱':'Electroweak','ヒッグス':'Higgs','BSM':'Higgs portal','重力':'Einstein gravity'};
const display=tex=>'\\[\n'+tex+'\n\\]\n';
for(const ex of G.examples) {
  const num=String(ex.number).padStart(3,'0'),dir=num+'-'+ex.id;
  fs.mkdirSync(path.join(src,dir));
  const doc=G.example(ex.id);
  write(dir+'/diagram.feynman.json',JSON.stringify(doc,null,2));
  write(dir+'/diagram.tex',X.tikz(G.resolve(doc),doc.graph,{internal:true}));
  info.push(`| [${num}](${dir}/) | ${ex.group} | ${ex.title}　${ex.note} | ${ex.loops} | ${ex.tip} |`);
  for(const [s,name] of signatures) {
    const model=G.resolve({...doc,metric:s}),r=FDEngine.calculate(model,doc.graph);
    assert.deepEqual(r.errors,[]);
    write(dir+'/'+name+'.tex',display(r.latex));
    if (r.loops&&s===1) write(dir+'/uv.tex',display(FDPanels.uvLatex(r.uv,doc.graph)));
    const lines=catalogs.get(s),metric=s===1?'(+,-,-,-)':'(-,+,+,+)';
    lines.push(R`\textsf{\textbf{Feynman Studio}\quad ${num}\qquad ${groups[ex.group]}}\hfill
\textsf{${r.loops===0?'Tree level':r.loops+' loop'+(r.loops===1?'':'s')}}\qquad $g_{\mu\nu}=\mathrm{diag}${metric}$
\par\smallskip\hrule
\begin{center}
{\large $${ex.tex}$}\par\bigskip
\input{${dir}/diagram.tex}
\end{center}
\input{${dir}/${name}.tex}`);
    if(r.loops) lines.push(R`\smallskip\textsf{Superficial UV degree in four dimensions}
\input{${dir}/uv.tex}`);
    lines.push('\\clearpage');
  }
}
write('README.md',info.join('\n'));
for (const [s,name] of signatures) write('all-'+name+'.tex',catalogs.get(s).join('\n')+'\n\\end{document}');
assert.equal(files.length,424);
const run=(exe,args,cwd=root)=>execFileSync(exe,args,{cwd,encoding:'utf8',windowsHide:true,timeout:360000});
const zip=path.join(root,'examples.zip');
run('tar.exe',['-acf',zip,folder]);
const unpack=path.join(root,'unpacked');
fs.mkdirSync(unpack);
run('tar.exe',['-xf',zip,'-C',unpack]);
const checked=path.join(unpack,folder);
for (const file of files) {
  const data=fs.readFileSync(path.join(checked,file));
  assert(data.equals(fs.readFileSync(path.join(src,file))),file);
  if(file.endsWith('.json')) {
    const doc=G.read(data.toString('utf8'));
    assert.deepEqual(doc,G.example(doc.exampleId));
  }
}
console.log('Archive round trip passed for',files.length,'files, including 100 editable diagrams.');
if (process.argv.includes('--check')||process.argv.includes('--pdf')) for (const [,name] of signatures) {
  const base='all-'+name;
  const log=run('pdflatex',['-no-shell-escape','-interaction=nonstopmode','-halt-on-error',base+'.tex'],checked);
  assert(!log.includes('Overfull'),log.split('\n').filter(s=>s.includes('Overfull')).join(' '));
  const meta=run('pdfinfo',[base+'.pdf'],checked);
  assert.match(meta,/Pages:\s+100\b/);
  console.log('Typeset all 100 pages without overfull boxes for',name);
}
if(process.argv.includes('--pdf')) {
  const dest=path.join(__dirname,'output','pdf');
  const details=G.examples.map(ex=>{
    const d=G.example(ex.id),r=FDEngine.calculate(G.resolve(d),d.graph);
    return {...ex,symmetry:r.symmetry,q:Object.values(r.momenta)};
  });
  const metadata=path.join(root,'catalog.json');
  fs.writeFileSync(metadata,JSON.stringify(details));
  const engine=process.env.FD_PYTHON||'python';
  console.log(run(engine,[path.join(__dirname,'catalog_pdf.py'),checked,metadata,dest]));
  for (const [,name] of signatures) {
    const file='Feynman-Studio-'+name+'.pdf';
    fs.copyFileSync(path.join(dest,file),path.join(src,file));files.push(file);
  }
  const rebuilt=path.join(root,'with-pdf.zip');
  run('tar.exe',['-acf',rebuilt,folder]);
  const verification=path.join(root,'verification');
  fs.mkdirSync(verification);
  run('tar.exe',['-xf',rebuilt,'-C',verification]);
  for (const file of files) assert(fs.readFileSync(path.join(verification,folder,file)).equals(fs.readFileSync(path.join(src,file))),file);
  fs.copyFileSync(rebuilt,archive);
} else fs.copyFileSync(zip,archive);
console.log('Wrote',archive,fs.statSync(archive).size,'bytes.');
