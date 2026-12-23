(() => {
  'use strict';
  const M=globalThis.FDModels,G=globalThis.FDGraph,L=globalThis.FDAutoLayout;
  const {esc}=FDArt,T=String.raw;
  const {tr,choose}=globalThis.FDLocale;
  const modeNames={scatter:'散乱用',connected:'連結図すべて','1pi':'1PI のみ'};
  const explanations={
    scatter:'内部線1本を切って外線が0本または1本の側が生じる図を除きます。外脚補正と1点部分図を除く設定です。',
    connected:'外脚補正や1点部分図も数えます。外線をオンシェルに置くと特異になる式も含みます。',
    '1pi':'内部線をどれか1本切っても連結な図です。ツリーでは接触項だけが残ります。'
  };
  const parse=(text,incoming)=>text?text.split(' ').map(x=>({field:x.replace('~',''),anti:x.includes('~'),incoming})):[];
  const processStates=(input,output)=>parse(input,true).concat(parse(output,false));
  const shortcuts=[
    ['コンプトン','qed','e A','e A',0],
    ['光子4本','qed','A A','A A',1],
    ['φ⁴ バブル','scalar','phi phi','phi phi',1,['phi3','phi6']],
    ['W 対生成','sm','e ~e','W ~W',0],
    ['グルーオン4本','qcd','G G','G G',0],
    ['重力コンプトン','gravity','phi grav','phi grav',0]
  ];
  const defaults={sm:['e ~e','m ~m'],qed:['e A','e A'],qcd:['G G','G G'],gravity:['phi grav','phi grav'],
    bsm:['S S','h h'],yukawa:['psi phi','psi phi'],scalar:['phi phi','phi phi']};
  const signature=d=>JSON.stringify([d.modelId,d.modelId==='custom'?d.text:'',d.disabled]);
  const resultKey=(d,states,loops)=>JSON.stringify([signature(d),states.map(s=>[s.field,!!s.anti,s.incoming]),loops]);
  const digit=n=>n.toLocaleString(choose('ja-JP','en-US'));
  const action=(id,text,cls='btn',image='',attr='')=>`<button data-gen="${id}" class="${cls}" ${attr}>${image?icon(image,16):''}${esc(tr(text))}</button>`;
  const option=(value,text,current)=>`<option value="${esc(value)}"${value===current?' selected':''}>${esc(tr(text))}</option>`;
  const names=(f,anti)=>anti?f.antiLabel:f.label;
  const labelLoops=k=>k?choose(k+' ループ',k+(k===1?' loop':' loops')):tr('ツリー');
  function particleName(f,anti) {
    if (!anti||f.id==='W') return tr(f.name);
    if (f.id==='e') return choose('陽電子','Positron');
    const antiNames={m:'Antimuon',tau:'Antitau',ne:'Electron antineutrino',nm:'Muon antineutrino',
      ntau:'Tau antineutrino',psi:'Dirac antifermion'};
    return choose('反'+f.name,antiNames[f.id]||tr(f.name).replace('quark','antiquark'));
  }
  const numbered=(r,index)=>r.latex.replace(r.lhs,r.lhs==='i\\mathcal{M}'?r.lhs+'_{'+index+'}':'\\mathcal A_{\\mathrm{vac},'+index+'}');
  function sumTex(request,count) {
    const vac=!request.states.length;
    const head=vac?'\\mathcal A_{\\rm vac}':'i\\mathcal M';
    const term=vac?'\\mathcal A_{\\mathrm{vac},a}':'i\\mathcal M_a';
    return head+'^{('+request.loops+')}=\\sum_{a=1}^{'+count+'}'+term;
  }
  const preamble=T`\documentclass[10pt,a4paper]{article}
\usepackage[margin=16mm]{geometry}
\usepackage{amsmath,graphicx,tikz}
\usetikzlibrary{arrows.meta,decorations.markings,decorations.pathmorphing}
\newsavebox{\fdcontent}
\newsavebox{\fdnarrow}
\newcommand{\fitdiagram}[2]{%
  \sbox{\fdcontent}{#2}%
  \sbox{\fdnarrow}{\ifdim\wd\fdcontent>\linewidth
    \resizebox{\linewidth}{!}{\usebox{\fdcontent}}\else\usebox{\fdcontent}\fi}%
  \ifdim\dimexpr\ht\fdnarrow+\dp\fdnarrow\relax>#1\textheight
    \resizebox*{!}{#1\textheight}{\usebox{\fdnarrow}}\else\usebox{\fdnarrow}\fi}
\begin{document}
`;
  function exportItem(result,number,model,graph) {
    const expr=numbered(result,number);
    if(!graph)return '\\[\n'+expr+'\n\\]\n';
    const figure=FDExport.tikz(model,graph,{internal:true}).replace(/^% .*\n/gm,'');
    const uv=FDPanels.uvLatex(result.uv,graph,{summaryOnly:true});
    const estimate=uv?T`\par\medskip
\textsf{\small Superficial UV estimate in four dimensions (maximal 1PI blocks)}\par\smallskip
\fitdiagram{.18}{$\displaystyle ${uv}$}`:'';
    return T`\par\medskip\noindent\textsf{Diagram ${number}}\hfill
\fitdiagram{.035}{$${result.process}$}\par
\begin{center}
\fitdiagram{.27}{%
${figure}%
}
\par\medskip
\fitdiagram{.32}{$\displaystyle ${expr}$}
${estimate}
\end{center}
\clearpage
`;
  }

  function create({modal,showDialog,math,setDoc,changeMetric,download}) {
    const $=selector=>modal.querySelector(selector);
    let source,sourceStates,sourceLoops,input,parameters,last=null,worker=null,epoch=0;
    const pageSize=6;
    const baseModel=()=>G.resolve(input,true);
    const initial=()=>{
      input={...G.blank(source.modelId,source.text),metric:source.metric,disabled:source.disabled.slice()};
      parameters={states:structuredClone(sourceStates),loops:sourceLoops,mode:sourceStates.length<2?'connected':'scatter',
        noSelf:false,limit:500};
    };
    function open(doc,model,calc) {
      source=doc;sourceStates=L.statesOf(model,doc.graph);
      sourceLoops=calc.errors.length?0:calc.loops;
      if(last&&last.match.includes(resultKey(doc,sourceStates,sourceLoops))) {
        last.base.metric=doc.metric;
        input=structuredClone(last.base);parameters=structuredClone(last.query);
        results();
      } else {initial();form();}
    }
    function stop() {
      epoch++;if(worker)worker.terminate();worker=null;
    }
    modal.addEventListener('close',()=>{if(!modal.open)stop();});
    function dialog(title,body,foot) {
      stop();
      showDialog(title,`<div id="genBody">${body}</div>`,foot,true);
    }
    function selection(model) {
      const active=new Set(G.freeFields(G.resolve(input)));
      const priority=['phi','chi','S','grav','e','m','tau','A','G','W','Z','h','ne','nm','ntau'];
      const rank=x=>priority.includes(x)?priority.indexOf(x):999;
      const fields=Object.keys(model.fields).sort((a,b)=>rank(a)-rank(b));
      const opts=fields.flatMap(id=>{
        const f=model.fields[id];
        return (f.antiTex?[false,true]:[false]).map(anti=>({
          id:(anti?'~':'')+id,text:names(f,anti)+'　'+particleName(f,anti)+(active.has(id)?'':choose('（無効）',' (disabled)'))
        }));
      });
      const fieldOptions=current=>opts.map(o=>option(o.id,o.text,current)).join('');
      const side=flag=>{
        const sideId=flag?'In':'Out',name=tr(flag?'入射':'出射');
        const addLabel=choose(name+'粒子を追加',flag?'Add incoming particle':'Add outgoing particle');
        const rows=parameters.states.map((s,i)=>{
          if(s.incoming!==flag)return '';
          const f=model.fields[s.field],value=(s.anti?'~':'')+s.field;
          return `<div class="genParticle">
            <span class="genIndex">${math('p_{'+(i+1)+'}')}</span>
            <select data-species="${i}" aria-label="${name} p${i+1}">${fieldOptions(value)}</select>
            ${action('dup:'+i,'','icon-btn','add',`title="${esc(choose(names(f,s.anti)+' をもう1本追加','Add another '+names(f,s.anti)))}" aria-label="${choose('p'+(i+1)+' と同じ外線を追加','Duplicate leg p'+(i+1))}"`)}
            ${action('del:'+i,'','icon-btn danger','close',`title="${choose('外線を外す','Remove leg')}" aria-label="${choose('p'+(i+1)+' を外す','Remove p'+(i+1))}"`)}</div>`;
        }).join('');
        return `<section class="genSide"><h3>${name} <span>${parameters.states.filter(s=>s.incoming===flag).length}${choose(' 本','')}</span></h3>
          ${rows}<select class="genAppend" id="genAdd${sideId}" aria-label="${addLabel}"${parameters.states.length>=80?' disabled':''}>
            <option value="">＋ ${addLabel}</option>${fieldOptions('')}</select></section>`;
      };
      return side(true)+`<div class="genArrow">${icon('right',22)}</div>`+side(false);
    }
    function refreshStates() {
      const model=baseModel(),states=parameters.states;
      $('#genStates').innerHTML=selection(model);
      $('#genReaction').innerHTML=math(L.process(model,states));
      const charge=states.reduce((q,s)=>q+Math.round(model.fields[s.field].charge*3)*(s.anti?-1:1)*(s.incoming?1:-1),0);
      $('#genCharge').textContent=tr(charge?'入射と出射の電荷が異なります。該当する図は0件です。':!states.length?'外線を加えてください。外線0本で実行すると相互作用のある真空図を探します。':'');
      $('#genModeText').textContent=tr(explanations[parameters.mode]);
      const empty=input.disabled.length===model.vertices.length;
      const valid=Number.isInteger(parameters.loops)&&parameters.loops>=0&&parameters.loops<=40;
      $('#genNote').textContent=tr(!valid?'ループ数は0〜40の整数にしてください。':empty?'相互作用を1項以上選んでください。':
        states.length>=80?'外線は最大80本です。':'');
      $('#genRun').disabled=empty||!valid;
      $('#genCountTerms').textContent=`${choose('有効な相互作用','Active interactions')}　${model.vertices.length-input.disabled.length} / ${model.vertices.length}${choose(' 項','')}`;
      $('#genRun').innerHTML=icon(parameters.limit?'layers':'function',17)+tr(parameters.limit?'振幅を列挙':'件数を計算');
    }
    function form() {
      const model=baseModel();
      const all=M.models.slice();
      try {all.push(M.parseScalar(input.text));}catch{}
      const terms=model.vertices.map((v,i)=>`<label class="genTerm">
        <input type="checkbox" data-vertex="${i}"${input.disabled.includes(v.id)?'':' checked'}>${esc(v.label)}</label>`).join('');
      dialog('外線から振幅を列挙',`
        <div class="genPresets"><b>${choose('すぐ試す','Try a preset')}</b>${shortcuts.map(([name],i)=>action('quick:'+i,name,'genPreset')).join('')}</div>
        <div class="genParams">
          <label>${tr('理論モデル')}<select id="genModel">${all.map(m=>option(m.id,FDLocale.modelLabel(m),input.modelId)).join('')}</select></label>
          <label>${choose('ループ数','Loops')}<input id="genLoops" type="number" min="0" max="40" step="1" inputmode="numeric" value="${parameters.loops}"></label>
          <label>${choose('図の範囲','Diagrams')}<select id="genMode">${Object.entries(modeNames).map(([id,n])=>option(id,n,parameters.mode)).join('')}</select></label>
        </div>
        <p id="genModeText"></p>
        <div class="genToolbar"><div id="genReaction"></div><div>${action('current','現在の図から','link','branch')}${action('clear','外線をクリア','link')}</div></div>
        <div id="genStates"></div>
        <div id="genCharge"></div>
        <details id="genTerms"><summary><span id="genCountTerms"></span></summary>
          <div class="genAll">${action('all','全項を選択','link')}${action('none','すべて外す','link')}</div>
          ${input.modelId==='custom'?`<pre>${esc(input.text)}</pre>`:''}<div class="genTermGrid">${terms}</div>
        </details>
        <div class="genConditions">
          <label><input type="checkbox" id="genNoSelf"${parameters.noSelf?' checked':''}> ${choose('同じ頂点に戻る内部線を除く','Exclude lines that return to the same vertex')}</label>
          <select id="genLimit" aria-label="${choose('一覧の表示上限','List limit')}">${[[500,'最大500件と総数'],[2000,'最大2,000件と総数'],[0,'総数のみ']].map(([i,t])=>option(i,t,parameters.limit)).join('')}</select>
        </div>
        <p class="genHint">${choose('外線番号を固定し、同じ接続の図は1件にまとめます。現在の頂点で組める図が対象です。対称性で消える図も数え、ゴーストや反項は補いません。','External labels stay fixed. Diagrams with the same connections count once. The search uses the enabled vertices and counts diagrams that vanish by symmetry. It adds no ghosts or counterterms.')}</p>`,
        `<span id="genNote" role="status"></span>${last?action('previous','前回の一覧','link','back'):''}<button id="genRun" class="btn primary" data-gen="run"></button>`);
      refreshStates();
    }
    function changeModel(id) {
      if(id===source.modelId)input={...G.blank(id,source.text),metric:source.metric,disabled:source.disabled.slice()};
      else input={...G.blank(id,source.text),metric:source.metric};
      const m=baseModel();
      if(!parameters.states.length||parameters.states.some(s=>!Object.hasOwn(m.fields,s.field)||
          s.anti&&!m.fields[s.field].antiTex)) {
        const f=Object.keys(m.fields)[0];
        parameters.states=processStates(...(defaults[id]||[f+' '+f,f+' '+f]));
      }
      form();
    }
    function updateTerms() {
      const model=baseModel();
      input.disabled=[...modal.querySelectorAll('[data-vertex]:not(:checked)')].map(el=>model.vertices[+el.dataset.vertex].id);
      refreshStates();
    }
    function editLeg(i,s) {
      const {states}=parameters;
      if(i<0) {
        if(states.length>=80)return;
        states.splice(s.incoming?states.filter(x=>x.incoming).length:states.length,0,s);
      }else if(s)states[i]=s;
      else states.splice(i,1);
      refreshStates();
    }
    function run() {
      const model=G.resolve(input),q=structuredClone(parameters);
      const maxV=(q.states.length+2*q.loops-2)/Math.min(...model.vertices.map(v=>v.legs.length-2));
      const limit=maxV>=81?0:q.limit;
      dialog('振幅を列挙中',`<div class="genWaiting"><div class="genSpinner"></div>
        <div class="genProc">${math(L.process(model,q.states))}</div>
        <b>${esc(tr(model.name))} · ${labelLoops(q.loops)}</b>
        <p id="genProgress" role="status">${choose('重複する図を調べています…','Checking for duplicate diagrams…')}</p>
        <p>${choose('大きな条件では集計に時間がかかります。途中で止めても編集中の図は変わりません。','Large searches may take time. Canceling keeps the current diagram intact.')}</p></div>`,
        action('settings','中止して条件に戻る'));
      const job=epoch;
      function fail(message) {
        if(job!==epoch)return;
        form();$('#genNote').textContent=tr(message||'列挙を完了できませんでした。');
      }
      try {
        worker=FDGenerate.makeWorker();
        worker.onmessage=({data})=>{
          if(job!==epoch)return;
          if(data.error){fail(data.error);return;}
          if(data.progress) {
            const p=data.progress;
            $('#genProgress').textContent=p.count>0n?choose(`集計中　${digit(p.count)} 件以上を確認（総数は未確定）`,`Counting… At least ${digit(p.count)} diagrams found so far.`):
              choose(`接続を確認中　${digit(p.checked)} 種類の構造を検査（総数は未確定）`,`Checking connections… Topologies examined so far: ${digit(p.checked)}.`);
            return;
          }
          const {result}=data;
          last={base:structuredClone(input),query:q,page:0,selected:-1,...result,
            large:maxV>=81,match:[resultKey(source,sourceStates,sourceLoops),resultKey(input,q.states,q.loops)]};
          results();
        };
        worker.onerror=e=>{e.preventDefault();fail('バックグラウンド計算を完了できませんでした。条件を確認してください。');};
        worker.postMessage({model,request:q,limit});
      }catch(e){fail(e.message);}
    }
    function materialize(i,layout=true) {
      const model=G.resolve(last.base),spec=last.samples[i];
      const graph=L.diagram(model,last.query,spec,{layout});
      const result=FDEngine.calculate(model,graph,{uv:layout});
      if(result.errors.length)throw Error(result.errors.map(tr).join(' '));
      return {model,graph,result};
    }
    function perDiagram(i) {
      const rank=`<span class="genRank">#${digit(i+1)}</span>`;
      try {
        const {model,graph,result}=materialize(i);
        const caption=L.caption(model,last.query,last.samples[i]);
        const factor=result.symmetry>1?'1/S = 1/'+result.symmetry:'';
        const svg=FDArt.svg(model,graph,{large:1.55});
        const blocks=result.uv?.blocks;
        const uv=blocks?.length?blocks.map(b=>{
          const suffix=!b.zero&&b.symmetryDrop?choose('（対称性 −'+b.symmetryDrop+'）',' (symmetry −'+b.symmetryDrop+')'):'';
          return FDPanels.shortUV(b)+suffix+(b.cancel?choose(' · 和で相殺',' · cancels in sum'):b.sumDrop?choose(' · 和でさらに −',' · further reduction in sum −')+b.sumDrop:'');
        }).join(' / '):'';
        const tex=numbered(result,i+1);
        return `<article class="genCard${last.selected===i?' genActive':''}" data-index="${i}">
          <button class="genPreview" data-gen="open:${i}" title="${choose('この図をキャンバスで編集','Edit this diagram on the canvas')}" aria-label="${choose('図 '+(i+1)+' を開く','Open diagram '+(i+1))}">${svg}</button>
          <div class="genContribution">
            <div class="genName">${rank}<strong title="${esc(caption)}">${esc(caption)}</strong><small>${factor}</small>
              ${uv?action('uv:'+i,'UV　'+uv,'genUV','',`title="${choose('この図の発散次数を開く','View UV degree for this diagram')}"`):''}</div>
            <div tabindex="0" class="genEquation">${math(tex,true)}</div>
            ${action('expand','式をすべて表示','genExpand','down','hidden aria-expanded="false"')}
            <div class="genRowButtons">${action('copy:'+i,'LaTeX','link','copy')}${action('tikz:'+i,'TikZ','link','copy')}
              ${action('open:'+i,'図を開く','btn','right')}</div>
          </div></article>`;
      }catch(e) {
        return `<article class="genCard">${rank}<div>${esc(tr(e.message))} ${action('open:'+i,'図を開く','link')}</div></article>`;
      }
    }
    const full=()=>BigInt(last.samples.length)===last.count;
    function results() {
      const {query:q,base,count,samples,page}=last;
      const m=G.resolve(base),a=page*pageSize,b=Math.min(samples.length,a+pageSize);
      const pages=Math.ceil(samples.length/pageSize),amount=digit(count);
      const proc=math(L.process(m,q.states)),exact=full();
      const metric=base.metric===1?'Mostly minus':'Mostly plus';
      const modelName=esc(tr(m.name))+(base.disabled.length?choose('（'+m.vertices.length+' 項）',' ('+m.vertices.length+' active)'):'');
      const scope=tr(modeNames[q.mode])+(q.noSelf?choose(' · 自己ループなし',' · no self-loops'):'');
      const label=choose(exact?'全件の式':'先頭 '+digit(samples.length)+' 件の式',
        exact?'All LaTeX':'LaTeX (first '+digit(samples.length)+')');
      const message=count===0n?'この条件でつながる図はありません。外線の向き・反粒子・有効な相互作用を確認してください。':
        last.large?'80頂点を超える可能性があるため、正確な総数のみ表示します。':
        !samples.length?'「総数のみ」で集計しました。':!exact?
        choose(`一覧と書き出しは先頭 ${digit(samples.length)} 件です。総数には表示していない図も含みます。`,`Only the first ${digit(samples.length)} diagrams are shown and exported. The total includes all diagrams.`):'';
      const info=`<div class="genOverview">
        <div class="genTotal"><b id="genTotal" data-count="${count}">${amount}</b><span>${choose('件の寄与',count===1n?'contribution':'contributions')}</span></div>
        <div class="genContext"><div class="genProc">${proc}</div><div>${modelName} · ${labelLoops(q.loops)} · ${scope}</div></div>
        ${action('metric',metric,'genSign','switch',`title="${choose('計量を切り替える','Switch metric')}"`)}
      </div>`;
      const text=`<div class="genResultNote">${message?`<b>${esc(tr(message))}</b> `:''}${count>0?tr('外線番号を固定した図の数です。和を取ると消える図も含みます。'):''}
        ${count&&!last.large&&!samples.length?action('show','一覧を作る','link'):''}
        ${samples.length&&samples.length<2000&&!exact?action('more','表示上限を2,000件に変更','link'):''}</div>`;
      const nav=pages>1?`<div class="genNav">
        ${action('page:'+(page-1),'前','btn','back',page?'':'disabled')}
        <label><input type="number" min="1" max="${pages}" id="genPage" value="${page+1}" aria-label="${choose('ページ番号','Page number')}"> / ${pages}</label>
        ${action('page:'+(page+1),'次','btn','right',page+1>=pages?'disabled':'')}
      </div>`:'';
      const tools=samples.length?`<div class="genBatch">${action('latex',label,'btn','code')}${action('file','図付き TeX を保存','btn','download')}</div>`:'';
      const head=samples.length?`<div class="genPager"><b>${choose(`${digit(a+1)}–${digit(b)} 件を表示`,`Showing ${digit(a+1)}–${digit(b)}`)}</b>${nav}</div>`:'';
      dialog('振幅の一覧',info+text+head+'<div class="genList">'+
        samples.slice(a,b).map((s,j)=>perDiagram(a+j)).join('')+'</div>'+
        `<p class="genHint">${tr(explanations[q.mode])} ${choose('有効な頂点の範囲での列挙です。ゴースト、反項、未収録の頂点は含みません。ループは積分前の式です。','Only enabled vertices are used. Ghosts, counterterms and unlisted vertices are excluded. Loop integrals are unevaluated.')}</p>`,
        action('settings','条件を変更','btn','back')+tools);
      for(const area of modal.querySelectorAll('.genEquation')) {
        if(area.scrollHeight>area.clientHeight+2) {
          area.classList.add('cutoff');area.nextElementSibling.hidden=false;
        }
      }
    }
    function showSource(tex,title) {
      dialog(title,`<textarea id="genSource" aria-label="${choose('LaTeX ソース','LaTeX source')}" spellcheck="false" readonly></textarea><div id="genMessage" role="status"></div>`,
        action('list','一覧に戻る','btn','back')+action('save','TeX を保存','btn','download')+action('copyAll','コピー','btn primary','copy'));
      $('#genSource').value=tex;
    }
    async function copy(value,b) {
      const label=b.innerHTML;
      let ok=false;
      try {await navigator.clipboard.writeText(value);ok=true;} catch {}
      if(!ok) {
        const area=document.createElement('textarea');area.value=value;
        area.style.cssText='position:absolute;left:-10000px';modal.append(area);
        try {area.focus();area.select();ok=document.execCommand('copy');}catch{}
        area.remove();
      }
      if(!ok) {
        if(!$('#genSource'))showSource(value,'ソースをコピー');
        $('#genSource').select();$('#genMessage').textContent=tr('選択した文字を手動でコピーしてください。');return;
      }
      b.textContent=tr('コピー済み');setTimeout(()=>{if(b.isConnected)b.innerHTML=label;},1300);
    }
    async function batch(withFigures) {
      const {samples,query:q,base,large}=last;
      if(!samples.length||large)return;
      dialog(withFigures?'図付き TeX を作成中':'LaTeX をまとめています',
        '<div class="genWaiting"><div class="genSpinner"></div><div id="genProgress" role="status"></div></div>',action('list','一覧に戻る','btn','back'));
      const task=epoch,model=G.resolve(base);
      const comment='% Feynman Studio 1.3 | '+model.id+' | L='+q.loops+' | '+q.mode+
        (q.noSelf?' | no self-loops':'')+' | '+(base.metric===1?'(+---)':'(-+++)')+
        '\n% '+samples.length+' of '+last.count+(full()?' diagrams':' diagrams (partial list only)')+'\n';
      const intro=full()?'\\[\n'+sumTex(q,last.count)+'\n\\]\n':'';
      const report=T`\noindent\textsf{Feynman Studio 1.3}\quad
\textsf{${model.id.toUpperCase()} ~~~ $L=${q.loops}$ ~~~ ${q.mode}${q.noSelf?' (no self-loops)':''} ~~~ ${base.metric===1?'Mostly minus':'Mostly plus'}}
\hfill\textsf{${samples.length} / ${last.count} diagrams${full()?'':' (partial)'}}\par\smallskip\hrule
`;
      const output=[comment,withFigures?preamble+report:'',intro];
      try {
        let refresh=0;
        for(let i=0;i<samples.length;i++) {
          if(performance.now()>=refresh) {
            $('#genProgress').textContent=digit(i+1)+' / '+digit(samples.length)+choose(' 件',' diagrams');
            await new Promise(r=>setTimeout(r,0));
            if(epoch!==task)return;
            refresh=performance.now()+32;
          }
          const {result,graph}=materialize(i,withFigures);
          output.push(exportItem(result,i+1,model,withFigures?graph:null));
        }
        if(epoch!==task)return;
        if(withFigures) {
          output.push('\\end{document}\n');
          download(output.join(''),'.tex','application/x-tex','Feynman-Studio-'+model.id+'-L'+q.loops+'-'+samples.length);
          results();
        } else showSource(output.join(''),choose((full()?'全件':'先頭 '+digit(samples.length)+' 件')+'の LaTeX',full()?'LaTeX for all diagrams':'LaTeX for the first '+digit(samples.length)+' diagrams'));
      }catch(e){
        dialog('書き出しを中止しました',`<p>${esc(tr(e.message))}</p>`,action('list','一覧に戻る','btn','back'));
      }
    }
    modal.addEventListener('click',e=>{
      const b=e.target.closest('[data-gen]');
      if(!b||b.disabled)return;
      const [name,arg]=b.dataset.gen.split(':'),i=Number(arg);
      switch(name) {
        case 'run':run();break;
        case 'quick':{
          const [,id,a,c,loops,disabled=[]]=shortcuts[i];
          input={...G.blank(id,source.text),metric:source.metric,disabled:disabled.slice()};
          parameters={states:processStates(a,c),loops,mode:'scatter',noSelf:false,limit:500};
          form();break;
        }
        case 'current':initial();form();break;
        case 'clear':parameters.states=[];refreshStates();break;
        case 'dup':if(parameters.states.length<80)parameters.states.splice(i+1,0,{...parameters.states[i]});refreshStates();break;
        case 'del':editLeg(i,null);break;
        case 'all':case 'none':modal.querySelectorAll('[data-vertex]').forEach(x=>x.checked=name==='all');updateTerms();break;
        case 'settings':form();break;
        case 'previous':
          last.base.metric=source.metric;input=structuredClone(last.base);parameters=structuredClone(last.query);results();break;
        case 'page':if(i>=0&&i*pageSize<last.samples.length){last.page=i;results();}break;
        case 'show':case 'more':parameters.limit=name==='show'?500:2000;run();break;
        case 'metric':changeMetric();last.base.metric=input.metric=source.metric;results();break;
        case 'list':results();break;
        case 'expand':{
          const area=b.previousElementSibling,open=area.classList.toggle('unfold');
          b.setAttribute('aria-expanded',String(open));
          b.innerHTML=icon(open?'up':'down',16)+tr(open?'式を折りたたむ':'式をすべて表示');
          if(!open)b.closest('.genCard').scrollIntoView({block:'nearest'});
          break;
        }
        case 'open':case 'uv':last.selected=i;setDoc(L.toDoc(last.base,last.query,last.samples[i],i+1),name==='uv'?'uv':'amplitude');break;
        case 'copy':case 'tikz':{
          const {model,graph,result}=materialize(i);
          copy(name==='copy'?numbered(result,i+1):FDExport.tikz(model,graph,{}),b);break;
        }
        case 'file':batch(true);break;
        case 'latex':batch(false);break;
        case 'copyAll':copy($('#genSource').value,b);break;
        case 'save':download($('#genSource').value,'.tex','application/x-tex','Feynman-Studio-amplitudes');break;
      }
    });
    modal.addEventListener('input',e=>{
      if(e.target.id==='genLoops'){parameters.loops=e.target.valueAsNumber;refreshStates();}
    });
    modal.addEventListener('change',e=>{
      const el=e.target,id=el.id;
      if(id==='genModel')changeModel(el.value);
      else if(id==='genMode'){parameters.mode=el.value;refreshStates();}
      else if(id==='genLimit'){parameters.limit=Number(el.value);refreshStates();}
      else if(id==='genNoSelf')parameters.noSelf=el.checked;
      else if(id==='genPage') {
        const page=el.valueAsNumber-1;
        if(Number.isInteger(page)&&page>=0&&page*pageSize<last.samples.length){last.page=page;results();}
        else el.value=last.page+1;
      }else if(el.dataset.vertex!==undefined)updateTerms();
      else if(id==='genAddIn'||id==='genAddOut'||el.dataset.species!==undefined) {
        if(!el.value)return;
        const i=el.dataset.species===undefined?-1:Number(el.dataset.species);
        const incoming=i<0?id==='genAddIn':parameters.states[i].incoming;
        editLeg(i,{incoming,field:el.value.replace('~',''),anti:el.value.startsWith('~')});
      }
    });
    return {open};
  }
  globalThis.FDSearch={create,numbered,sumTex,exportItem,preamble};
})();
