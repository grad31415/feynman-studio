(() => {
  'use strict';
  const $=x=>document.querySelector(x), $$=x=>[...document.querySelectorAll(x)];
  const G=FDGraph,M=FDModels,A=FDArt,E=FDEngine,X=FDExport;
  const {esc,dist}=A;
  const {tr,choose,english,title:displayTitle}=FDLocale;
  const lineName=f=>tr(f.name)+choose('の伝播関数',' propagator');
  const copyLabel=()=>tr(tab==='tikz'?'TikZ をコピー':'LaTeX をコピー');
  const storage='FeynmanStudio.v1',prefsKey=storage+'.display';
  const board=$('#board'),canvas=$('#canvas'),scene=$('#scene'),menu=$('#menu'),modal=$('#modal'),
    result=$('#result'),search=$('#search'),shelf=$('#shelf'),tip=$('#tip'),selection=$('#selection');
  const act=name=>$(`[data-action="${name}"]`);
  const limit=(x,a,b)=>Math.max(a,Math.min(x,b));
  const parseRef=key=>({node:key.split(':')[0],port:+key.split(':')[1]});
  const math=(tex,display=false,marked=false)=>katex.renderToString(tex,{
    displayMode:display,throwOnError:false,strict:'ignore',trust:ctx=>marked&&ctx.command==='\\htmlData'
  });
  const mathRow=tex=>`<div class="math">${math(tex,true)}</div>`;
  const btn=(action,txt,symbol='',extra='')=>`<button class="btn ${extra}" data-action="${action}">${symbol?icon(symbol,16):''}${tr(txt)}</button>`;
  const ib=(action,symbol,title,extra='')=>`<button class="icon-btn ${extra}" data-action="${action}" title="${tr(title)}" aria-label="${tr(title)}">${icon(symbol,17)}</button>`;
  const sectionTip=(symbol,text)=>`<div class="msg">${icon(symbol,20)}<span>${esc(tr(text))}</span></div>`;
  const config={labels:true,momenta:true,mono:false,dots:true,snap:false,exportColor:false,arrows:false,internal:false};
  let doc=G.example(),model,graph,calc;
  const undo=[],redo=[];
  const view={x:0,y:0,zoom:1};
  let current=null,mode='pointer',armed=null,near=null,gesture=null,space=false;
  let palette='vertices';
  const hasParts=()=>!!(graph.nodes.length||graph.wires?.length);
  const chosenWire=()=>current&&G.wireAt(graph,current.kind==='end'?parseRef(current.id).node:current.id);
  let tab='amplitude',group='',expanded=false,lastHeight='',menuName='',menuAnchor=null,tipTimer,toastTimer;
  const opts=()=>({showLabels:config.labels,showMomenta:config.momenta,colors:config.exportColor,
    arrows:config.arrows,internal:config.internal});
  const internalId=id=>'q_{'+(graph.edges.findIndex(e=>e.id===id)+1)+'}';
  const snap=x=>config.snap?Math.round(x/22)*22:x;
  let storageError='',previousDoc=null;
  try {
    const saved=localStorage.getItem(storage);
    if (saved) {
      const last=G.read(saved);
      // Fresh links start with scalar scattering. Only an edited history
      // entry should resume the autosave when reloaded.
      if (history.state?.fdEdited) doc=last;
      else {
        doc.metric=last.metric;
        if (JSON.stringify(last)!==JSON.stringify(doc)) previousDoc=last;
      }
    }
    const prefs=JSON.parse(localStorage.getItem(prefsKey)||'{}');
    for (const k of Object.keys(config)) if (typeof prefs[k]==='boolean') config[k]=prefs[k];
  } catch(e) {storageError='前回の保存データを読み込めませんでした。';}
  const serialize=()=>JSON.stringify(doc);
  let savedOK=null;
  function renderSaved() {
    const label=$('#saved');
    if (savedOK===null) {
      if (!previousDoc) return;
      label.innerHTML=btn('resume','前回の図を開く','back','link');
      label.title=displayTitle(previousDoc);
    } else {
      label.innerHTML=savedOK?icon('saved',15)+tr('保存済み'):icon('warning',15)+tr('未保存');
      label.title=tr(savedOK?'このブラウザに自動保存しています':'自動保存できません。ファイルから保存してください。');
    }
  }
  function save(edited=true) {
    let ok=true;
    try {localStorage.setItem(storage,serialize());} catch {ok=false;}
    if (ok&&edited&&!history.state?.fdEdited) {
      try {history.replaceState({...history.state,fdEdited:true},'');} catch {}
    }
    savedOK=ok;renderSaved();
  }
  function toast(message,error=false,ms=2600) {
    const t=$('.toast');clearTimeout(toastTimer);t.hidden=false;
    t.classList.toggle('error',error);t.textContent=tr(message);
    toastTimer=setTimeout(()=>t.hidden=true,ms);
  }
  function setToolTitle(action,label) {
    const button=act(action);
    button.title=label;button.setAttribute('aria-label',label);
  }
  function historyButtons() {
    act('undo').disabled=!undo.length;act('redo').disabled=!redo.length;
    act('clear').disabled=!hasParts();
    setToolTitle('clear',tr(chosenWire()?'伝播関数を削除 (Delete)':current?.kind==='node'?'選択した頂点を削除 (Delete)':current?.kind==='edge'?'内部線を切り離す (Delete)':'キャンバスを空にする'));
  }
  function commit(before,{fit=false,keep=false}={}) {
    if (serialize()!==before) {
      $('.toast').hidden=true;
      undo.push(before);if (undo.length>80) undo.shift();
      redo.length=0;save();
    }
    near=null;
    if (!keep) current=null;
    armed=current?.kind==='end'?parseRef(current.id):null;
    update(fit);
  }
  function edit(action,options) {
    const before=serialize();
    try {action();commit(before,options);} catch(e) {
      doc=JSON.parse(before);current=armed=near=null;update();toast(e.message,true);
    }
  }
  function historyMove(from,to) {
    if (!from.length||gesture) return;
    to.push(serialize());doc=JSON.parse(from.pop());
    current=armed=near=null;save();update(true);
  }
  function setDoc(newDoc,initialTab='amplitude') {
    if (modal.open) modal.close();
    toggleParts(false);closeMenu();setTab(initialTab,false);
    edit(()=>{doc=newDoc;group=search.value='';},{fit:true});
  }
  function renderNames() {
    const title=displayTitle(doc);
    $('#title').textContent=title;
    document.title=title+' — Feynman Studio';
    $('#modelText').textContent=FDLocale.modelLabel(model);
    $('#model').title=tr(model.name);
    $('#mobileSign').title=tr(doc.metric===1?'Mostly minus 計量を切り替え':'Mostly plus 計量を切り替え');
    setToolTitle('expand',tr(expanded?'元の高さに戻す':'表示を広げる'));
  }
  function update(fit=false) {
    const previous=model;
    model=G.resolve(doc);graph=doc.graph;
    const changed=previous?.id!==model.id||
      previous?.vertices.map(v=>v.id).join()!==model.vertices.map(v=>v.id).join();
    if (changed) group=search.value='';
    renderNames();
    for (const b of $$('#metric button')) b.setAttribute('aria-pressed',String(b.dataset.action==='metric:'+doc.metric));
    $('#mobileSign').textContent=doc.metric===1?'+−−−':'−+++';
    if (changed||fit) renderShelf();
    else if (previous?.metric!==model.metric) hideTip();
    calc=E.calculate(model,graph);
    refreshResult();renderLegend();draw(fit);historyButtons();
    $('#empty').hidden=hasParts();
  }

  // Palette
  const titleTeX=(m,v)=>{
    if (v.legs.every(l=>m.fields[l.field].kind==='scalar')&&v.legs.length>2) {
      const n=new Map();for(const l of v.legs) n.set(l.field,(n.get(l.field)||0)+1);
      return [...n].map(([id,k])=>`{${m.fields[id].tex}}${k>1?'^'+k:''}`).join('\\,');
    }
    return v.legs.map(l=>{
      const f=m.fields[l.field];
      return (l.flow===-1&&f.antiTex)||f.tex;
    }).join('\\,');
  };
  function normalize(s) {
    return s.toLowerCase().normalize('NFKC').replaceAll('γ','gamma').replaceAll('μ','mu').replaceAll('τ','tau').replaceAll('ν','nu')
      .replaceAll('φ','phi').replaceAll('−','-').replace(/[\s{}_^\\]/g,'');
  }
  const fieldKind={fermion:'フェルミオン fermion',photon:'photon 光子 QED',scalar:'scalar スカラー',vector:'boson weak 弱い相互作用',gluon:'gluon QCD',graviton:'重力子 重力 gravity graviton'};
  const fieldName=f=>[f.name,english(f.name),f.label,f.tex,f.antiLabel||'',fieldKind[f.kind],f.color&&f.kind==='fermion'?'quark クォーク':''].join(' ');
  function lineTile(id) {
    const f=model.fields[id],line=A.line(A.curve({x:11,y:26},{x:89,y:26}),f.kind,f.antiTex?1:0,true);
    return `<button class="part propPart" data-type="line-${id}" aria-label="${esc(choose(lineName(f)+'を追加','Add '+lineName(f)))}">
      <svg class="mini" viewBox="0 0 100 50" aria-hidden="true">${line}</svg>
      <span class="partname">${math(id==='W'?'W^{\\pm}':f.tex)}</span><small>${esc(tr(f.name))}</small>
      <span class="badge" title="${tr('伝播関数の詳細')}" data-detail="line-${id}">${icon('info',16)}</span></button>`;
  }
  function renderShelf() {
    const term=normalize(search.value),lines=palette==='lines';
    hideTip();
    for (const b of $$('#palette button')) b.setAttribute('aria-pressed',String(b.dataset.action==='palette:'+palette));
    $('#paletteName').textContent=tr(lines?'伝播関数':'頂点パーツ');
    act('groups').hidden=lines;
    $('#searchClear').innerHTML=search.value?icon('close',14):'/';
    if (lines) {
      const order=['grav','A','G','W','Z','h','phi','chi','S','e','m','tau','ne','nm','ntau'];
      const rank=id=>order.includes(id)?order.indexOf(id):99;
      const fields=G.freeFields(model).sort((a,b)=>rank(a)-rank(b)).filter(id=>{
        const f=model.fields[id];
        return !term||(/^[a-z]$/.test(term)?id.toLowerCase()===term||normalize(f.tex)===term:normalize(fieldName(f)).includes(term));
      });
      $('#count').textContent=fields.length;
      shelf.innerHTML=fields.map(lineTile).join('')||`<div class="none">${choose('該当する伝播関数がありません','No matching propagators')}<br><button class="link" data-action="resetFilter">${tr('絞り込みを解除')}</button></div>`;
      shelf.scrollTop=0;
      return;
    }
    const list=model.vertices.filter(v=>{
      if (group&&group!==v.group) return false;
      if (/^[a-z]$/.test(term)) return v.legs.some(l=>l.field.toLowerCase()===term||normalize(model.fields[l.field].tex)===term);
      const extra=v.legs.map(({field})=>fieldName(model.fields[field])).join(' ');
      return !term||normalize([v.label,v.id,v.group,english(v.group),titleTeX(model,v),extra].join(' ')).includes(term);
    });
    $('#count').textContent=list.length;
    act('groups').innerHTML=icon('filter',15)+`<span class="truncate">${esc(tr(group||'すべて'))}</span>`+icon('down',12);
    act('groups').classList.toggle('on',!!group);
    $('#searchClear').innerHTML=search.value?icon('close',14):'/';
    shelf.innerHTML=list.map(v=>{
      const tex=titleTeX(model,v);
      return `<button class="part" data-type="${v.id}" aria-label="${esc(choose(v.label+' を追加','Add '+v.label))}">
        ${A.mini(model,v)}<span class="partname${v.legs.length>=5||v.label.length>9?' long':''}">${math(tex)}</span>
        <span class="badge" title="${tr('頂点の詳細')}" data-detail="${v.id}">${icon('info',16)}</span>
      </button>`;
    }).join('')||`<div class="none">${choose('該当する頂点がありません','No matching vertices')}<br><button class="link" data-action="resetFilter">${tr('絞り込みを解除')}</button></div>`;
    shelf.scrollTop=0;
  }
  function hideTip(){clearTimeout(tipTimer);tip.hidden=true;}
  shelf.addEventListener('pointerover',e=>{
    const el=e.target.closest('.part');
    if (!el||gesture||!menu.hidden||e.pointerType==='touch'||el.contains(e.relatedTarget)) return;
    hideTip();
    tipTimer=setTimeout(()=>{
      if (!el.matches(':hover')||gesture) return;
      const type=el.dataset.type;
      if (type.startsWith('line-')) {
        const id=type.slice(5);
        tip.innerHTML=`<h3>${esc(lineName(model.fields[id]))}</h3><p>${choose('端点に接続、または空白に配置','Attach to an endpoint or place on empty space')}</p>`+mathRow(E.lineRule(model,id));
      } else {
        const v=model.vertices.find(v=>v.id===type);
        if (!v) return;
        const names=Array.from(new Set(v.legs.map(l=>tr(model.fields[l.field].name))));
        tip.innerHTML=`<h3>${esc(names.join(choose('・',', ')))}</h3><p>${tr(v.group)}</p>`+mathRow(M.displayRule(v));
      }
      tip.hidden=false;
      const r=el.getBoundingClientRect();
      tip.style.left=Math.min(shelf.getBoundingClientRect().right+7,innerWidth-tip.offsetWidth-12)+'px';
      tip.style.top=limit(r.top,10,innerHeight-tip.offsetHeight-10)+'px';
    },580);
  });
  shelf.addEventListener('pointerout',e=>{if(e.target.closest('.part')!==e.relatedTarget?.closest?.('.part')) hideTip();});
  shelf.addEventListener('scroll',hideTip);
  search.addEventListener('input',renderShelf);

  // The camera scales design units, independent of the graph's physical data.
  const scale=()=>Math.max(.15,Math.min(1.32,(board.clientWidth-60)/748,(board.clientHeight-122)/326))*view.zoom;
  const toWorld=(clientX,clientY)=>{
    const b=board.getBoundingClientRect();
    return {x:(clientX-b.left-b.width/2)/scale()+view.x,y:(clientY-b.top-b.height/2)/scale()+view.y};
  };
  function camera() {
    const s=scale(),dx=board.clientWidth/2-view.x*s,dy=board.clientHeight/2-view.y*s;
    scene.setAttribute('transform',`translate(${dx} ${dy}) scale(${s})`);
    board.classList.toggle('dots',config.dots);
    const pitch=22*s*(s<.55?2:1);
    board.style.backgroundSize=pitch+'px '+pitch+'px';
    board.style.backgroundPosition=`${dx-pitch/2}px ${dy-pitch/2}px`;
    $('#percent').textContent=Math.round(view.zoom*100)+'%';
    canvas.classList.toggle('hand',mode==='hand'||space);
    canvas.classList.toggle('dragging',!!gesture?.moved);
    locateSelection();
  }
  function zoom(factor,anchor=null) {
    const z=limit(view.zoom*factor,.12,4.5);
    if (anchor) {view.x=anchor.x-(anchor.x-view.x)*view.zoom/z;view.y=anchor.y-(anchor.y-view.y)*view.zoom/z;}
    view.zoom=z;
    camera();
  }
  function fitGraph(bounds,allowEnlarge=true) {
    const b=A.box(bounds,32);
    view.zoom=1;
    const z=Math.min((board.clientWidth-42)/(b.w*scale()),(board.clientHeight-114)/(b.h*scale()));
    view.zoom=limit(z,.12,allowEnlarge&&bounds.length?1.38:1);
    if (!allowEnlarge&&view.zoom>.9) view.zoom=1;
    view.x=b.x;view.y=b.y;
  }
  const labelSize=()=>limit(705/board.clientWidth,1,1.72);
  let lastLabelSize=1;
  function draw(fit=false) {
    lastLabelSize=labelSize();
    const data=A.draw(model,graph,{...config,select:current,active:armed,near,large:lastLabelSize});
    scene.innerHTML=data.html;
    if (fit) fitGraph(data.bounds,false);
    camera();
    renderSelection();
  }
  function renderLegend() {
    const kinds=new Set(graph.nodes.flatMap(n=>G.vertex(model,n).legs.map(l=>model.fields[l.field].kind)));
    for (const w of graph.wires||[]) kinds.add(model.fields[w.field].kind);
    const names={graviton:'重力子',fermion:'フェルミオン',photon:'光子',gluon:'グルーオン',vector:'W / Z',scalar:'スカラー'};
    $('#legend').innerHTML=Object.entries(names).filter(([k])=>kinds.has(k)).map(([k,name])=>
      `<span><svg width="30" height="16" viewBox="0 0 32 16">${A.line(A.curve({x:2,y:8},{x:30,y:8}),k,k==='fermion'?1:0,true,config.mono)}</svg>${tr(name)}</span>`).join('');
  }
  function findEdge(){return graph.edges.find(e=>e.id===current?.id);}
  function selectedPoint() {
    if (!current) return;
    if (current.kind==='node') return G.nodeAt(graph,current.id);
    if (current.kind==='end') return G.end(graph,parseRef(current.id));
    if (current.kind==='wire') {
      const w=chosenWire();
      return A.curve(G.wirePoint(graph,w,0),G.wirePoint(graph,w,1)).at(.5);
    }
    const e=findEdge();
    if (!e) return;
    const a=G.nodeAt(graph,e.a.node),b=G.nodeAt(graph,e.b.node);
    return A.curve(a,b,e.bend,graph.edges.filter(q=>q.a.node===a.id&&q.b.node===a.id).indexOf(e)).at(.5);
  }
  function locateSelection() {
    if (!current||gesture||!selectedPoint()) {selection.hidden=true;return;}
    const p=selectedPoint(),x=(p.x-view.x)*scale()+board.clientWidth/2,y=(p.y-view.y)*scale()+board.clientHeight/2;
    selection.hidden=false;
    selection.style.left=limit(x-selection.offsetWidth/2,10,board.clientWidth-selection.offsetWidth-10)+'px';
    const h=selection.offsetHeight;
    selection.style.top=limit(y-h-22<62?y+23:y-h-22,8,board.clientHeight-h-8)+'px';
  }
  function renderSelection() {
    historyButtons();
    if (!current||gesture) {selection.hidden=true;return;}
    let html='';
    if (chosenWire()) {
      const w=chosenWire(),field=model.fields[w.field];
      html=`<span>${esc(tr(field.name))}</span>`+ib('wireInfo','info','伝播関数の詳細')+
        (field.antiTex&&!w.anchor?ib('flipWire','switch','矢印を反転'):'')+btn('delete','削除','trash');
    } else if (current.kind==='node') {
      const n=G.nodeAt(graph,current.id),v=G.vertex(model,n);
      html=`<span>${math(titleTeX(model,v))}</span>`+ib('rule','info','頂点の詳細')+
        ib('rotate','rotate','45° 回転 (R)')+ib('mirror','switch','左右を反転')+
        ib('duplicate','copy','複製 (Ctrl+D)')+ib('delete','trash','頂点を削除','danger');
    } else if (current.kind==='edge') {
      const e=findEdge(),field=model.fields[G.leg(model,graph,e.a).field];
      const value=calc.momenta[e.id];
      html=`<span>${math((field.id==='W'?'W':field.tex)+(value?'\\quad '+internalId(e.id)+'='+value:''))}</span>`+
        ib('wireInfo','info','伝播関数の詳細')+(e.a.node!==e.b.node?btn('straight','直線に戻す'):'')+btn('delete','切り離す','cut');
    } else {
      const ref=parseRef(current.id),e=G.end(graph,ref),l=G.leg(model,graph,ref),particle=G.particle(model.fields[l.field],l,e);
      html=`<span>${math(particle.tex)}</span><select id="momentumNo" aria-label="${tr('運動量番号')}">${G.available(graph).map((_,i)=>`<option value="${i+1}" ${i+1===e.number?'selected':''}>p${i+1}</option>`).join('')}</select>`+
        btn('reverse',e.incoming?'入射 → 出射':'出射 → 入射','switch')+ib('rule','info','頂点の詳細');
    }
    selection.innerHTML=html+ib('deselect','close','選択解除');
    locateSelection();
  }
  selection.addEventListener('change',e=>{
    if (e.target.id!=='momentumNo') return;
    edit(()=>{
      const a=G.end(graph,parseRef(current.id)),b=G.available(graph).map(r=>G.end(graph,r)).find(v=>v.number===+e.target.value);
      [a.number,b.number]=[b.number,a.number];
    },{keep:true});
  });


  // The same factor ids appear on the canvas, in the equation and in the list.
  function highlight(key) {
    $$('.lit').forEach(el=>el.classList.remove('lit'));
    if (!key) return;
    $$(`[data-mark="${key}"],[data-part="${key}"]`).forEach(el=>el.classList.add('lit'));
  }
  function keyFrom(e) {
    const el=e.target.closest('[data-mark],[data-part]');
    return el?.dataset.mark||el?.dataset.part;
  }
  [result,canvas].forEach(el=>{
    el.addEventListener('pointerover',e=>{if (!gesture) highlight(keyFrom(e));});
    el.addEventListener('pointerleave',()=>highlight());
  });
  result.addEventListener('click',e=>{
    const key=keyFrom(e);
    if (!key) return;
    const [kind,id]=key.split('-');
    if (kind==='wave') {
      const r=G.available(graph).find(r=>G.end(graph,r).number===+id);
      if (r) select({kind:'end',id:G.key(r)});
    } else select({kind:kind==='vertex'?'node':'edge',id});
    highlight(key);
  });
  result.addEventListener('pointerover',e=>{
    if (keyFrom(e)||gesture) return;
    const ids=e.target.closest('[data-uv-edges]')?.dataset.uvEdges;
    if (!ids) return;
    for (const id of ids.split(' ')) scene.querySelector(`[data-mark="propagator-${id}"]`)?.classList.add('lit');
  });
  function tensorHelp(defs) {
    if (!defs?.length) return '';
    return `<div class="tensorDefs"><h3>${choose('重力頂点のテンソル','Gravitational vertex tensors')}</h3>
      <p>${choose('重力子の脚だけに、頂点での出現順に i = 1, …, n を付けます。I はその部分集合で、12 は {1,2} を意味します。和は空集合を含む順序付きの分割を走ります。添字の上げ下げは選択した背景計量を使います。','Number only the graviton legs, in vertex order, from i = 1 to n. I is a subset of these indices, with 12 standing for {1,2}. Sums run over ordered partitions allowing empty subsets. Raise and lower indices with the selected background metric.')}</p>
      ${defs.map(mathRow).join('')}</div>`;
  }
  function steps() {
    if (calc.preview) return `<div class="stepsIntro">${choose('伝播関数を単独で表示しています。両端を頂点につなぐと、内部運動量 q を決定します。','Standalone propagator. Connect both ends to vertices to determine the internal momentum q.')}${mathRow(calc.latex)}</div>`;
    const {process,conservation,states,loops,symmetry,sign,fermionLoops,factors,warnings}=calc;
    const lines=[
      `${choose('外線','External states')}　${math(process)}　　${choose('運動量保存','Momentum conservation')}　${math(conservation)}`,
      `${choose('ループ数','Loops')}　${loops}　　${choose('対称因子','Symmetry factor')}　${math('1/S = '+(symmetry===1?'1':`\\tfrac{1}{${symmetry}}`))}　　${choose('閉じたフェルミオンループ','Closed fermion loops')}　${fermionLoops}　　${choose('並べ替えとループの符号','Permutation and loop sign')}　${sign===1?'+1':'−1'}`,
      ...warnings.map(w=>`<span class="warn">${esc(tr(w))}</span>`)
    ];
    const vertexNo=id=>graph.nodes.findIndex(n=>n.id===id)+1;
    const content=factors.map(f=>{
      let title,tex=f.latex;
      if (f.kind==='vertex') title=`${choose('頂点','Vertex')} ${vertexNo(f.id)}　${esc(tr(f.title))}`;
      else if (f.kind==='propagator') {
        const edge=graph.edges.find(e=>e.id===f.id);
        title=`${choose('内部線','Internal line')}　${esc(tr(f.title))}　${vertexNo(edge.a.node)} → ${vertexNo(edge.b.node)}`;
        tex=`${internalId(f.id)}=${f.momentum}\\qquad ${tex}`;
      } else {
        const s=states.find(a=>a.number===f.id);
        title=`${choose('外線','External leg')} p${f.id}　${tr(s.incoming?'入射':'出射')}　${esc(tr(f.title))}`;
        if (f.color) tex+=`\\qquad (${f.color})`;
      }
      return `<button class="step" data-part="${f.key}"><span>${title}</span>${math('\\displaystyle '+tex)}</button>`;
    }).join('');
    return FDPanels.lesson(doc)+`<div class="stepsIntro">${lines.join('<br>')}</div>${content}`+tensorHelp(calc.definitions);
  }
  function copyText() {
    if (tab==='uv') return FDPanels.uvLatex(calc.uv,graph);
    if (tab==='tikz') return hasParts()?X.tikz(model,graph,opts()):'';
    return calc.latex;
  }
  function refreshResult() {
    $$('#tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));
    act('copy').disabled=!copyText();
    $('#copy span').textContent=copyLabel();
    setToolTitle('copy',copyLabel());
    result.className='';
    const empty=!hasParts(),err=calc.errors[0];
    if (empty||err&&tab!=='tikz') result.innerHTML=sectionTip(empty?'branch':'info',empty?'頂点や伝播関数を追加すると、ここに式が表示されます。':err);
    else if (tab==='amplitude') {
      result.innerHTML=`<div class="formula"><div class="single">${math(calc.tagged,true,true)}</div></div>`;
      fitFormula();
    } else if (tab==='uv') {
      result.className='uv';
      result.innerHTML=calc.preview?sectionTip('info','伝播関数の両端を頂点につなぐと、ループの有無と発散次数を判定します。'):FDPanels.uvPanel(calc.uv,graph,math);
    } else if (tab==='steps') {
      result.className='steps';result.innerHTML=steps();
    } else {
      result.className='code';result.innerHTML='<pre><code></code></pre>';
      result.querySelector('code').textContent=copyText();
    }
    result.scrollTop=result.scrollLeft=0;
    const info=empty?tr('編集中'):err?tr('未接続'):calc.preview?choose('伝播関数','Propagator'):calc.loops?calc.loops+choose(' ループ積分','-loop integral'):'Tree level';
    const alerts=calc.warnings.length;
    $('#status').innerHTML=`<span class="token${err||alerts?' warn':''}">${icon(err||alerts?'info':empty?'branch':'saved',15)}${info}</span>`+
      (calc.uv?.blocks.length?`<button data-action="uv" class="uvLink">UV　${calc.uv.blocks.length>2?calc.uv.blocks.length+choose(' 部分図',' subgraphs'):calc.uv.blocks.map(b=>FDPanels.shortUV(b)).join(' / ')}</button>`:'')+
      (calc.definitions?.length?`<button data-action="tensor" class="uvLink">${choose('頂点の定義','Vertex definitions')}</button>`:'')+
      `<span class="meta"><span>${tr('頂点')} ${graph.nodes.length}</span><span>${choose('内部線','Internal')} ${graph.edges.length}</span>${graph.wires?.length?`<span>${choose('組立中','Pending')} ${graph.wires.length}</span>`:''}<span>${choose('外線','External')} ${G.visible(graph).length}</span></span>`+
      (calc.process&&!err?`<span class="process">${math(calc.process)}</span>`:'')+
      (alerts?`<button class="link warn" data-action="notes">${icon('warning',15)} ${tr('計算上の注意')}</button>`:'')+
      `<button class="link" data-action="conventions">${icon('book',15)}${tr('計算規約')}</button>`;
  }
  function fitFormula() {
    const el=result.querySelector('.formula');
    if (!el) return;
    el.classList.remove('wrap');
    el.style.fontSize='';
    const available=result.clientWidth-(innerWidth<960?33:56);
    if (available>0&&el.scrollWidth>available) {
      const size=parseFloat(getComputedStyle(el).fontSize);
      const fitted=size*available/el.scrollWidth-.1;
      if (fitted<13.8&&calc.taggedLines.length>1) {
        if (!el.querySelector('.pieces')) {
          const parts=calc.taggedLines.map((s,i)=>math((i?'\\times ':calc.lhs+'='+calc.prefactor+' ')+s,true,true));
          el.insertAdjacentHTML('beforeend','<div class="pieces">'+parts.join('')+'</div>');
        }
        el.classList.add('wrap');
        el.style.fontSize='14px';
      } else el.style.fontSize=Math.max(13.4,fitted)+'px';
    }
  }
  function setTab(next,render=true) {
    tab=next;
    if (render) refreshResult();
  }
  function toggleExpand() {
    const panel=$('#inspector');
    if (!expanded) {lastHeight=panel.style.height;panel.style.height='60%';}
    else panel.style.height=lastHeight;
    expanded=!expanded;
    act('expand').innerHTML=icon(expanded?'collapse':'expand',17);
    setToolTitle('expand',tr(expanded?'元の高さに戻す':'表示を広げる'));
  }
  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if (b) setTab(b.dataset.tab);});
  const observe=new ResizeObserver(()=>{
    if (graph&&labelSize()!==lastLabelSize) draw();else camera();
    fitFormula();
  });
  observe.observe(board);
  document.fonts.ready.then(fitFormula);

  async function copy(value,label) {
    if (!value) return;
    let done=false;
    try {await navigator.clipboard.writeText(value);done=true;} catch {
      const temp=document.createElement('textarea');
      temp.style='position:fixed;left:-5000px;top:0';temp.value=value;document.body.append(temp);
      temp.focus();temp.select();
      try {done=document.execCommand('copy');} catch {}
      temp.remove();
    }
    if (done) {
      toast(choose(label+' をコピーしました',label+' copied'));
      const b=act('copy');
      b.innerHTML=icon('check',16)+`<span>${choose('コピーしました','Copied')}</span>`;
      setTimeout(()=>{b.innerHTML=icon('copy',16)+`<span>${copyLabel()}</span>`;},1500);
    } else {
      showDialog(choose(label+' をコピー','Copy '+label),`<p>${choose('選択されたコードを Ctrl+C でコピーしてください。','Press Ctrl+C to copy the selected code.')}</p><textarea id="manual" rows="8" readonly></textarea>`);
      $('#manual').value=value;$('#manual').select();
    }
  }
  function download(value,ext,mime,title=displayTitle(doc)) {
    const a=document.createElement('a');
    const url=URL.createObjectURL(value instanceof Blob?value:new Blob([value],{type:mime+';charset=utf-8'}));
    a.href=url;a.download=(title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,80)||'diagram')+ext;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function graphic() {
    return A.svg(model,graph,{...config,mono:!config.exportColor});
  }
  async function png() {
    const img=new Image(),url=URL.createObjectURL(new Blob([graphic()],{type:'image/svg+xml;charset=utf-8'}));
    try {
      img.src=url;await img.decode();
      const c=document.createElement('canvas'),factor=Math.min(4,6000/img.width,6000/img.height);
      c.width=Math.ceil(img.width*factor);c.height=Math.ceil(img.height*factor);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const blob=await new Promise(resolve=>c.toBlob(resolve));
      if (!blob) throw Error();
      download(blob,'.png','image/png');
    } catch {toast('PNG の出力に失敗しました。SVG もお試しください。',true);}
    finally {URL.revokeObjectURL(url);}
  }
  $('#loadFile').addEventListener('change',async e=>{
    const file=e.target.files?.[0];if (!file) return;
    e.target.value='';
    try {
      if (file.size>1024*1024) throw Error('1 MB 以内のファイルを指定してください。');
      const data=G.read(await file.text());
      setDoc(data);toast('ファイルを開きました');
    } catch(error) {toast(error instanceof SyntaxError?'JSON 形式のファイルを指定してください。':error.message,true);}
  });


  // Popovers and modal editors
  function closeMenu() {
    menu.hidden=true;menuName='';menuAnchor=null;
  }
  function popover(name,anchor,html) {
    if (menuName===name) {closeMenu();return;}
    hideTip();menuName=name;menuAnchor=anchor;menu.innerHTML=html;menu.hidden=false;
    const rect=anchor.getBoundingClientRect();
    const desired=rect.left+menu.offsetWidth>innerWidth-20||['export','files','settings'].includes(name)?
      rect.right-menu.offsetWidth:rect.left;
    menu.style.left=limit(desired,10,innerWidth-menu.offsetWidth-10)+'px';
    menu.style.top=limit(rect.bottom+6,8,innerHeight-menu.offsetHeight-10)+'px';
  }
  const item=(name,txt,sym,active=false,trail='',disabled=false)=>
    `<button data-action="${name}" ${disabled?'disabled':''} class="${active?'on':''}">${sym?icon(sym,17):''}${tr(txt)}<span class="trail">${active?icon('check',16):trail}</span></button>`;
  const setting=(key,title)=>`<label><input type="checkbox" data-pref="${key}" ${config[key]?'checked':''}>${tr(title)}</label>`;
  const menuActions={
    models:b=>popover('models',b,M.models.map(m=>item('model:'+m.id,esc(m.name),'atom',doc.modelId===m.id)).join('')+
      '<hr>'+item('custom','カスタム実スカラー場','pen',doc.modelId==='custom')),
    groups:b=>popover('groups',b,['',...new Set(model.vertices.map(v=>v.group))].map(g=>
      item('filter:'+g,esc(g||'すべての頂点'),'',g===group,model.vertices.filter(v=>!g||g===v.group).length)).join('')),
    files:b=>popover('files',b,(previousDoc?item('resume','前回の図を開く','back')+'<hr>':'')+
      item('new','新規作成','add',false,'Ctrl+N')+item('open','ファイルを開く','folder',false,'Ctrl+O')+
      item('save','JSON に保存','save',false,'Ctrl+S')+'<hr>'+item('rename','名前を変更','pen')),
    settings:b=>popover('settings',b,setting('labels','粒子ラベル')+setting('momenta','外線の運動量')+
      setting('internal','内部線の運動量')+setting('arrows','運動量の矢印')+
      setting('mono','白黒で表示')+'<hr>'+setting('dots','ガイドの点')+setting('snap','グリッドに合わせる')),
    export:b=>{
      const noGraph=!hasParts();
      popover('export',b,item('copyLatex',calc.preview?'伝播関数の LaTeX をコピー':'振幅の LaTeX をコピー','copy',false,'',!calc.latex)+
        item('copyTikz','図の TikZ をコピー','code',false,'',noGraph)+
        item('texFile','TikZ 文書を保存','download',false,'.tex',noGraph)+'<hr>'+
        item('svg','SVG 画像を保存','image',false,'.svg',noGraph)+item('png','透過 PNG を保存','image',false,'.png',noGraph)+
        '<hr>'+setting('exportColor','図をカラーで出力'));
    }
  };
  menu.addEventListener('change',e=>{
    const key=e.target.dataset.pref;if(!key) return;
    config[key]=e.target.checked;
    try {localStorage.setItem(prefsKey,JSON.stringify(config));} catch {}
    draw();renderLegend();refreshResult();
  });
  function showDialog(title,body,footer='',wide=false) {
    hideTip();closeMenu();
    modal.classList.toggle('wide',wide);
    modal.innerHTML=`<div class="dhead"><h2 id="dialogTitle">${esc(tr(title))}</h2>${ib('close','close','閉じる')}</div>
      <div class="dbody">${body}</div>${footer?`<div class="dfoot">${footer}</div>`:''}`;
    modal.setAttribute('aria-labelledby','dialogTitle');
    if (!modal.open) modal.showModal();
    $('.dbody').scrollTop=0;
  }
  modal.addEventListener('close',()=>{if(!modal.open) modal.replaceChildren();});
  modal.addEventListener('click',e=>{
    const r=modal.getBoundingClientRect();
    if (e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) modal.close();
  });
  function examplesDialog() {FDPanels.gallery({showDialog,math,normalize,modal});}
  function lineDialog(id) {
    const f=model.fields[id],rule=E.lineRule(model,id);
    const caption={fermion:'q は粒子の矢印の向きに取ります。反粒子では矢印に対する運動量の向きに注意してください。',
      scalar:'実スカラー場のファインマン伝播関数です。',photon:'ファインマンゲージの光子です。',
      vector:'ユニタリーゲージの質量を持つベクトル粒子です。',gluon:'ファインマンゲージのグルーオンです。a, b は色の随伴添字です。',
      graviton:'4次元・線形 de Donder ゲージの重力子です。各端に対称なローレンツ添字の組を持ちます。'};
    showDialog(lineName(f),`<p>${tr(caption[f.kind])}</p>${mathRow(rule)}<p>${choose('空白に置いて両端に頂点を取り付けるか、同じ場の脚を選んでから追加します。両端がつながると1本の内部線になります。','Place the propagator on the canvas and attach a vertex to each end, or select a leg of the same field before adding it. Connecting both ends creates one internal line.')}</p>`,
      btn('close','閉じる')+btn('lineCopy:'+id,'LaTeX をコピー','copy')+btn('insert:line-'+id,'追加','add','primary'),true);
  }
  function vertexDialog(type) {
    if (type.startsWith('line-')) {lineDialog(type.slice(5));return;}
    const v=model.vertices.find(x=>x.id===type);
    if (!v) return;
    const parts=v.legs.map((l,i)=>{
      const field=model.fields[l.field];
      return `<li>${math('k_{'+(i+1)+'}')}　${esc(tr(field.name))} ${math(l.flow===1&&field.antiTex?field.antiTex:field.tex)}${l.flow?choose('　矢印は頂点'+(l.flow===1?'から出る':'に入る'),l.flow===1?' — arrow out of vertex':' — arrow into vertex'):''}</li>`;
    }).join('');
    showDialog(tr('頂点の詳細')+'　'+v.label,`<p>${tr(v.group)}</p><h3>${choose('ラグランジアンの項','Lagrangian term')}</h3>${mathRow(v.term)}
      <h3>${choose('頂点因子','Vertex factor')}</h3>${mathRow(M.displayRule(v))}<h3>${choose('すべての運動量を入射とした脚の順序','Leg order with all momenta incoming')}</h3><ol>${parts}</ol>${tensorHelp(M.definitions([v],model.metric||1))}`,
      btn('close','閉じる')+btn('insert:'+type,'この頂点を追加','add','primary'),true);
  }
  const footerApply=()=>btn('close','キャンセル')+btn('applyModel','適用する','check','primary');
  const modelTabs=custom=>`<div class="tabline"><button data-action="preset" class="${!custom?'on':''}">${choose('モデルの相互作用','Model interactions')}</button><button data-action="custom" class="${custom?'on':''}">${choose('式を入力する','Enter a formula')}</button></div>`;
  function lagrangian(custom=doc.modelId==='custom') {
    if (custom) {
      showDialog('ラグランジアンを編集',modelTabs(true)+
        `<h3>${choose('実スカラー場の相互作用','Real scalar interactions')} ${math('\\mathcal L_{\\rm int}')}</h3>
        <p>${choose('1行目に場の名前を宣言し、続けて3〜8次の多項式を入力します。係数に使える記号は各項1個です。運動項は正準規格化し、質量は場ごとに記号で扱います。','Declare the fields on the first line, then enter a polynomial with terms of degree 3 to 8. Each coefficient can contain one symbol. Kinetic terms are canonical, and each field has its own mass symbol.')}</p>
        <textarea spellcheck="false" id="customSource" rows="4" aria-label="${choose('ラグランジアンの入力','Enter the Lagrangian')}"></textarea>
        <div class="row"><button class="link" data-action="defaultText">${choose('入力例に戻す','Restore sample')}</button><button class="link" data-action="customGuide">${choose('書き方を表示','Show syntax')}</button></div>
        <div id="customGuide" class="helpnote" hidden>
        <code>fields: phi, chi</code> ${choose('で実場を定義します。場と係数は空白または * で区切ります。','declares the real fields. Separate factors with spaces or *.')}
        <br><code>-lambda/4! phi^4</code> ${choose('は','represents')} ${math('-\\lambda\\phi^4/4!')} ${choose('に対応します。','.')}
        <br><code>-g/(2! 2!) phi^2 chi^2</code> ${choose('のような混合項、ギリシャ文字、',' is a mixed term. Greek letters and coefficients such as ')}<code>\\\\frac{1}{4}</code> ${choose('形式の係数も使えます。微分や複素場は対象外です。',' are supported. Derivatives and complex fields are excluded.')}
        </div><div id="formerror"></div><div id="preview"></div>`,footerApply(),true);
      $('#customSource').value=doc.text;
      $('#customSource').addEventListener('input',previewScalar);
      previewScalar();
      return;
    }
    const base=doc.modelId==='custom'?M.models.find(m=>m.id==='scalar'):G.resolve(doc,true);
    const groups=[...new Set(base.vertices.map(v=>v.group))];
    const content=groups.map((g,i)=>{
      const list=base.vertices.filter(v=>v.group===g);
      const rows=list.map(v=>`<label class="ruleRow"><input type="checkbox" value="${v.id}" ${doc.disabled.includes(v.id)?'':'checked'}>
        <span class="id">${math(titleTeX(base,v))}</span><span class="math">${math(v.term)}</span></label>`).join('');
      return `<details ${i===0?'open':''}><summary>${tr(g)}<span>${list.length}${choose('種類','')}</span></summary>
        <div class="row"><button class="link" data-action="allGroup">${choose('この分類をすべて選択','Select group')}</button><button class="link" data-action="noneGroup">${choose('すべて外す','Deselect all')}</button></div>${rows}</details>`;
    }).join('');
    showDialog('ラグランジアンを編集',modelTabs(false)+`<h3 id="presetModel" data-model="${base.id}">${tr(base.name)}</h3>
      <p>${tr(base.description)}</p><p>${choose('使用する相互作用の項を選んでください。項を外すと、その頂点がパーツ一覧から消えます。対称性の維持は自動判定しません。','Choose the interaction terms to use. Unchecking a term removes its vertex from the palette. Check that the remaining terms preserve the required symmetries.')}</p>
      <div class="row"><button class="link" data-action="allTerms">${choose('全項を選択','Select all terms')}</button><span id="termCount"></span></div><div id="formerror"></div>${content}`,footerApply(),true);
    $$('.ruleRow input').forEach(el=>el.addEventListener('change',termCount));termCount();
  }
  function termCount() {
    const n=$$('.ruleRow input:checked').length;
    $('#termCount').textContent=choose(n+' 項を選択中',n+(n===1?' term':' terms')+' selected');
    act('applyModel').disabled=!n;
    $('#formerror').textContent=n?'':choose('少なくとも1項選択してください。','Select at least one term.');
  }
  function previewScalar() {
    let custom;
    try {custom=M.parseScalar($('#customSource').value);} catch(e) {
      $('#formerror').textContent=tr(e.message);$('#preview').innerHTML='';act('applyModel').disabled=true;return;
    }
    act('applyModel').disabled=false;$('#formerror').textContent='';
    $('#preview').innerHTML=`<h3>${choose('生成される頂点','Generated vertices')} ${custom.vertices.length}${choose(' 種類','')}</h3>`+
      custom.vertices.map(v=>`<div class="ruleRow"><span class="id">${math(titleTeX(custom,v))}</span>`+
        `<div class="math">${math(v.term+'\\quad\\longrightarrow\\quad '+v.rule)}</div></div>`).join('');
  }
  function switchModel(id,disabled=[],text=doc.text) {
    const changed=G.changeModel(doc,id,disabled,text);
    setDoc(changed.doc);
    if (changed.removed) toast(choose(`対象外の部品 ${changed.removed} 個を外しました。元に戻すこともできます。`,`Removed ${changed.removed} incompatible part${changed.removed===1?'':'s'}. You can undo this change.`),false,3600);
  }
  function applyModel() {
    if ($('#customSource')) switchModel('custom',[],$('#customSource').value);
    else switchModel($('#presetModel').dataset.model,$$('.ruleRow input:not(:checked)').map(el=>el.value));
  }
  function conventions() {
    const t=String.raw;
    showDialog('計算規約と対応範囲',`
      ${calc.warnings.length?'<div class="helpnote">'+calc.warnings.map(w=>esc(tr(w))).join('<br>')+'</div>':''}
      <h3>${choose('この図の寄与','Contribution of this diagram')}</h3>
      <p>${choose('表示式は選んだ1枚の図の因子 ','The displayed expression is the contribution ')}${math('i\\mathcal M')} ${choose('です。全体の運動量保存デルタ関数を省き、外線はオンシェルの波動関数で表します。同じ過程の別の図との和、スピン・色の平均、数値的な運動学の判定は行いません。','from the selected diagram. It omits the overall momentum-conserving delta function and uses on-shell external wavefunctions. It does not sum other diagrams, average over spin or color, or test numerical kinematics.')}</p>
      ${calc.conservation?mathRow(calc.conservation):''}
      <h3>${choose('運動量と伝播関数','Momenta and propagators')}</h3>
      <p>${choose('現在は ','The current metric is ')}<b>${doc.metric===1?'Mostly minus (+ − − −)':'Mostly plus (− + + +)'}</b>${choose(' ','. ')}${choose('です。時間成分の符号 s を使い、反変運動量を固定して変換します。','Here s is the sign of the time component. Contravariant momenta stay fixed when switching the metric.')}</p>
      ${mathRow(t`s=${doc.metric===1?'+1':'-1'},\quad g_{\mu\nu}=s\,\mathrm{diag}(1,-1,-1,-1),\quad p^2=s m^2`)}
      ${mathRow(t`e^{-is p\cdot x},\quad\{\gamma^\mu,\gamma^\nu\}=2s g^{\mu\nu},\quad\not\!p=s\gamma^\mu p_\mu`)}
      ${mathRow(t`\Delta_s(q)=\frac{si}{q^2-s m^2+s i\epsilon},\qquad S_s(q)=(\not\!q+m)\Delta_s(q)`)}
      <p>${choose('γ 行列と γ⁵ は共通です。共変ベクトル場と共変偏極ベクトルは符号を変え、同じ物理的な極を保つよう iε の符号も変えます。添字は、選択した計量で上下します。','The γ matrices and γ⁵ stay fixed. Covariant vector fields and polarization vectors change sign. The iε prescription changes sign to preserve the physical poles. Indices are raised and lowered with the selected metric.')}</p>
      <p>${choose('頂点の運動量はすべて入射として扱います。内部線の向きは「計算過程」の矢印で指定し、フェルミオンの分子は粒子の矢印の向きにそろえます。W の矢印は正電荷の流れです。光子・グルーオンはファインマンゲージ、W・Z はユニタリーゲージです。','All momenta at a vertex are incoming. The arrows in Steps specify the internal line orientations. Fermion numerators follow the particle arrows. The W arrow denotes positive charge flow. Photons and gluons use Feynman gauge, and W and Z bosons use unitary gauge.')}</p>
      <h3>${choose('重力相互作用','Gravitational interactions')}</h3>
      ${mathRow(t`G_{\mu\nu}=g_{\mu\nu}+\kappa h_{\mu\nu},\quad\kappa^2=32\pi G_N,\quad\mathcal L_{\mathrm{EH}}=-\frac{2s}{\kappa^2}\sqrt{-\det G}\,R[G]`)}
      <p>${choose('4次元の平坦時空まわりの摂動で、線形 de Donder ゲージを選びます。重力モデルの h は重力子です。計量を反転すると h も反転します。実スカラーと光子は重力子2本、ディラック場は重力子1本までの結合と光子を含む混合頂点、重力子の自己相互作用は4点までです。','The expansion is about four-dimensional flat spacetime in linear de Donder gauge. Here h is the graviton and changes sign with the metric. The model includes couplings of real scalars and photons to up to two gravitons, Dirac couplings to one graviton including mixed photon vertices, and graviton self-interactions up to four points.')}</p>
      <p>${choose('多重力子・光子の頂点は有限和で表します。定義は「計算過程」とコピー用 LaTeX に含まれます。曲率は ','Vertices with multiple gravitons or photons use finite sums defined in Steps and in the copied LaTeX. The curvature convention is ')}${math(t`R^\rho{}_{\sigma\mu\nu}=\partial_\mu\Gamma^\rho_{\nu\sigma}-\partial_\nu\Gamma^\rho_{\mu\sigma}+\cdots`)} ${choose('の規約です。','.')}</p>
      <h3>${choose('標準模型と拡張','Standard Model and extensions')}</h3>
      <p>${math(t`P_L=(1-\gamma^5)/2,\quad s_W=\sin\theta_W,\quad c_W=\cos\theta_W,\quad e=g s_W>0`)}${choose('。','.')}
      ${choose('CKM は ','The CKM elements are ')}${math('V_{ij}')} ${choose('と書き、ニュートリノ質量はゼロ。外部の色は自由添字として残し、表示されるスピノルの種類は対応する外線で決まります。','and neutrinos are massless. External color indices remain free. Each external leg determines the corresponding spinor species.')}</p>
      <p>${choose('ヒッグスポータルは ','The Higgs portal uses ')}${math(t`-\lambda_{HS} S^2 H^\dagger H/2-\lambda_S S^4/4!`)} ${choose('を採用。真空期待値由来の質量補正は ','. The mass shift from the vacuum expectation value is included in ')}${math('m_S')} ${choose('に含めます。','.')}</p>
      <h3>${choose('符号とループ','Signs and loops')}</h3>
      <p>${choose('外部の矢印の終点を運動量番号順に並べ、各フェルミオン線を矢印に逆らってたどります。始点側の番号の置換の偶奇と、閉じたフェルミオンループ1本ごとの負号を掛けます。外部状態の順序に依存する全体位相はこの規約で固定します。','Order the external arrowheads by momentum index, then trace each fermion line against the flow. The sign comes from the parity of the resulting permutation of arrow tails and a minus sign per closed fermion loop. This fixes the overall phase for the chosen external state ordering.')}</p>
      <p>${choose('対称因子はラベル付き外線を固定した図の自己同型から計算します。ループは4次元の形式的な被積分式のみです。ゲージ理論の完全なループ補正、ゴースト、反項、積分の評価は対象外です。','The symmetry factor counts diagram automorphisms that fix the labeled external legs. Loops are given as formal four-dimensional integrands. Full gauge-theory loop corrections, ghosts, counterterms and integral evaluation are outside the scope of the calculation.')}</p>
      <h3>${choose('発散次数','UV degree of divergence')}</h3>
      <p>${choose('独立なループを含む1粒子既約部分図について、外線の波動関数を除いた紫外発散の上限を求めます。奇関数の積分、保存電流の2点関数、色トレースなど、構造から確認できる制約を反映します。図の和に対する条件は別に表示します。組合せによる対称因子 1/S と発散次数の低下は別の量です。','UV bounds apply to one-particle-irreducible subgraphs containing independent loops, with external wavefunctions removed. The calculation accounts for identifiable constraints from odd integrands, conserved-current two-point functions and color traces. Reductions that require a sum of diagrams appear separately. The combinatorial symmetry factor 1/S is distinct from the reduction in degree.')}</p>
      <h3>${choose('参照した規約','References')}</h3>
      <p><a href="https://arxiv.org/abs/gr-qc/0112032" target="_blank" rel="noopener noreferrer">${choose('重力と物質の頂点','Gravity and matter vertices')}</a>${choose('、',',')}
      <a href="https://arxiv.org/abs/1702.00319" target="_blank" rel="noopener noreferrer">${choose('重力の有効場理論','Effective field theory of gravity')}</a>${choose('、',',')}
      <a href="https://www.staff.uni-mainz.de/jkopp/qft1-2016-material/lecture-notes.pdf#page=166" target="_blank" rel="noopener noreferrer">${choose('QED の発散次数','Power counting in QED')}</a>${choose('、',',')}
      <a href="https://www.sns.ias.edu/~haehl/files/QFT2.pdf#page=117" target="_blank" rel="noopener noreferrer">${choose('QCD の横波条件','Transversality in QCD')}</a>${choose('。','.')}</p>
      <p><a href="https://arxiv.org/abs/1209.6213" target="_blank" rel="noopener noreferrer">Romão &amp; Silva, §§4–5</a> ${choose('の','with')} ${math(t`\eta_e=-1,\ \eta=\eta_Z=\eta_s=+1`)} ${choose('を使用。','.')}
      <a href="https://davidtong.org/teaching/quantum-field-theory/qfthtml/S5" target="_blank" rel="noopener noreferrer">Tong, Quantum Field Theory §5</a>${choose(' も参照。','.')}</p>`,btn('close','閉じる'),true);
  }
  function help() {
    showDialog('Feynman Studio の使い方',`
      <div class="helpnote">${choose('最初の「スカラー散乱」で、中央の破線をクリックして「切り離す」を選びます。現れたオレンジの端点をもう一方に重ねると、振幅が元に戻ります。','In the initial Scalar scattering example, click the middle dashed line and select Disconnect. Drag the orange endpoint onto the other endpoint to restore the amplitude.')}</div>
      <p>${choose('リンクを新しく開くと実スカラー場で始まります。前回の編集を続けるには「ファイル」→「前回の図を開く」を選びます。編集すると自動保存が更新されます。','A fresh link opens the real scalar model. Use File → Resume last diagram to pick up where you left off. Editing a diagram updates the autosave.')}</p>
      ${/^https?:$/.test(location.protocol)?`<p><a href="Feynman%20Studio.html?v=1.3" download="Feynman Studio.html">${choose('オフライン版を保存','Download offline app')}</a>　<a href="作例100.zip?v=1.2" download>${choose('作例100件を保存','Download 100 examples (ZIP, Japanese)')}</a>　<a href="https://github.com/grad31415/feynman-studio" target="_blank" rel="noopener noreferrer">${choose('GitHub・使い方','GitHub and guide')}</a></p>
      <p>${choose('公開ページとオフライン版の間で図を移すには、元の画面で「JSON に保存」を選び、移行先で「ファイルを開く」を使います。','To move a diagram between the web and offline versions, choose Save as JSON in one and Open file in the other.')}</p>`:''}
      <p>${choose('右上の「English」で英語表示に切り替えられます。「日本語」を押すと戻ります。言語を変えても、編集中の図・計量・履歴はそのままです。','Use the language button in the header to switch between English and Japanese. Your diagram, metric and edit history stay in place.')}</p>
      <h3>${choose('手で組み立てる','Build a diagram')}</h3>
      <ol><li>${choose('モデルを選んで「ラグランジアン」で相互作用を設定します。式を直接入力できるのは実スカラー場です。','Choose a theory and select interactions under Lagrangian. You can enter a custom polynomial for real scalar fields.')}</li>
      <li>${choose('「ファイル」から新規作成し、左の頂点をドラッグまたはクリックして置きます。次の頂点を緑に光る端点へ直接ドロップすると、その場で接続できます。黒い点をつかむと頂点を移動できます。','Choose File → New diagram. Click or drag a vertex from the palette. Drop the next vertex on a green endpoint to connect it. Drag a black dot to move a vertex.')}</li>
      <li>${choose('「伝播関数」で線だけを追加できます。両端に頂点をドロップするか、端点をクリックして頂点を選びます。既存の頂点の脚を選んで同種の伝播関数を追加し、もう一端を別の脚につなぐこともできます。','Choose Propagators to add a line on its own. Drop vertices on its endpoints, or click an endpoint and select a vertex. You can also select a vertex leg, add a matching propagator and attach the free end to another leg.')}</li>
      <li>${choose('白い端点は接続できる位置です。ドラッグすると接続できる端点が緑に光ります。端点を順番に2回クリックしてもつながります。矢印は粒子の流れを表し、入射・出射とは区別されます。','White endpoints are available for connections. Drag one to highlight compatible endpoints in green, or click two endpoints in sequence. The arrows indicate particle flow independently of whether a leg is incoming or outgoing.')}</li>
      <li>${choose('外線を選ぶと入射・出射や番号を変更できます。内部線をドラッグすると曲がります。同じ頂点や同じ頂点対の複数の脚をつなぐとループになります。','Select an external leg to change its direction or momentum index. Drag an internal line to bend it. Join legs on the same vertex, or connect a pair of vertices more than once, to form a loop.')}</li>
      <li>${choose('数式と図にマウスを重ねて対応を確認します。右上の表示設定で「内部線の運動量」と「運動量の矢印」をオンにすると、灰色の矢印が運動量の向きを示します。内部線の運動量は「計算過程」で確認できます。','Hover over a factor or a line to see its counterpart. Turn on Internal momenta and Momentum arrows in Display settings to show gray momentum arrows. See Steps for the momentum assignments.')}</li></ol>
      <h3>${choose('外線から振幅を列挙する','List amplitudes from external states')}</h3>
      <p>${choose('右上の「振幅を列挙」で理論、入射・出射粒子、ループ数を指定します。「現在の図から」で外線を読み込めます。初期設定の「散乱用」は外脚補正と1点部分図を除きます。「連結図すべて」ではそれらも数えます。振幅を見比べ、「図を開く」で編集できます。もう一度「振幅を列挙」を押すと一覧に戻れます。','Choose List amplitudes (List on small screens) and specify a theory, incoming and outgoing particles, and loop order. Use From diagram to import the external legs. Scattering excludes external-leg corrections and one-point subgraphs. All connected includes them. Compare the amplitudes, then select Open diagram to edit one. Choose List amplitudes again to return to the results.')}</p>
      <p>${choose('同じ外線番号を保った同型図は1件です。反粒子やループの矢印は区別します。数えるのは有効な頂点で作れる図で、相殺する図も含みます。「総数のみ」では図を生成せずに数えられます。','Isomorphic diagrams with identical external labels count once. Antiparticles and loop orientations are distinguished. Counts cover diagrams built from the enabled vertices, including contributions that cancel. Choose Count only to get the total without generating the list.')}</p>
      <h3>${choose('作例と計算','Examples and calculations')}</h3>
      <p>${choose('「作例」で分野とループ数を絞れます。「計算過程」から同じ外線を持つ別の図に移れます。計量は左上でいつでも変換でき、モバイルではキャンバス左上の符号でも変更できます。「発散次数」の内部線や部分図にマウスを合わせると対象が光ります。','Filter Examples by topic and loop order. In Steps, compare diagrams with the same external states. Change the metric in the sidebar or use the sign button on a phone. Hover over internal lines and subgraphs in UV degree to highlight them on the canvas.')}</p>
      <h3>${choose('保存と出力','Save and export')}</h3>
      <p>${choose('このブラウザに最後の図を自動保存します。履歴は開いている間だけ残ります。大切な図は「ファイル」から JSON に保存してください。「LaTeX」の式は amsmath を読み込んだ文書の数式環境に貼り付けます。TikZ のコード先頭には必要なライブラリのコメントがあります。単独でコンパイルする場合は「エクスポート」から TikZ 文書を保存します。','This browser autosaves the last diagram. Undo history lasts until you close the page. Save important diagrams as JSON from File. Paste the LaTeX into a math environment in a document that loads amsmath. TikZ comments list the required libraries. To compile the diagram on its own, choose Export → Save TikZ document.')}</p>
      <div class="keys">${[['元に戻す','Ctrl + Z'],['やり直す','Ctrl + Y'],['複製','Ctrl + D'],['削除・切り離し','Delete'],['頂点を回転','R'],['パーツ検索','/'],['全体を表示','F'],['画面移動','Space + ドラッグ'],['保存','Ctrl + S'],['選択解除','Esc']].map(([a,b])=>`<p>${tr(a)}<kbd>${tr(b)}</kbd></p>`).join('')}</div>
      <p>Feynman Studio 1.3 · ${choose('数式表示','Math rendering by')} KaTeX (MIT License)</p>`,btn('conventions','計算規約','book')+btn('close','閉じる','','primary'),true);
  }


  // Edits are recorded once on release, including the whole drag.
  function select(obj) {
    current=obj;near=null;
    armed=obj?.kind==='end'?parseRef(obj.id):null;
    draw();
  }
  function setMode(next) {
    mode=next;act('pointer').classList.toggle('on',next==='pointer');act('hand').classList.toggle('on',next==='hand');
    select(null);
  }
  function toggleParts(show=!document.body.classList.contains('parts')) {document.body.classList.toggle('parts',show);}
  function placeWire(field,point,dock) {
    toggleParts(false);hideTip();
    if (mode==='hand') setMode('pointer');
    if (!point&&armed&&!G.wireAt(graph,armed.node)) dock=armed;
    let x=point?.x??view.x,y=point?.y??view.y;
    if (!point&&!dock&&hasParts()) {
      const bounds=A.draw(model,graph).bounds;
      y=Math.max(...bounds.map(p=>p.y))+117;
      x=A.box(bounds,0).x;
    }
    const count=graph.wires?.length||0;
    edit(()=>G.insertWire(model,graph,field,snap(x),snap(y),dock),{fit:true});
    if (graph.wires?.length>count) toast('伝播関数の端点を頂点の脚につなぎます。頂点を端点に置いても接続できます。',false,3600);
  }
  function place(type,point,dock) {
    if (type.startsWith('line-')) {placeWire(type.slice(5),point,dock);return;}
    if (!point&&armed&&G.wireAt(graph,armed.node)) dock=armed;
    if (graph.nodes.length>=80) {toast('頂点は80個まで配置できます。',true);return;}
    toggleParts(false);hideTip();
    if (mode==='hand') setMode('pointer');
    if (dock) {
      edit(()=>G.attach(model,graph,type,dock),{fit:true});
      return;
    }
    const objects=[...graph.nodes,...(graph.wires||[]).flatMap(w=>w.ends)];
    const vacant=p=>objects.every(n=>dist(n,p)>175);
    let x=point?.x??view.x,y=point?.y??view.y;
    if (!point&&objects.length) {
      const center=A.box(objects,0);
      const candidates=[];
      for (let i=1;i<=graph.nodes.length+2;i++) {
        for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
          candidates.push({x:center.x+a*300*i,y:center.y+b*233*i});
        }
      }
      ({x,y}=candidates.find(vacant)||candidates.at(-1));
    }
    x=snap(x);y=snap(y);
    if (graph.nodes.some(n=>dist(n,{x,y})<30)) {x+=55;y+=44;}
    const mirror=graph.nodes.length>0&&x>A.box(graph.nodes,0).x;
    edit(()=>{G.insert(model,graph,type,x,y,mirror,true);},{fit:!point});
    if (point) {
      const bounds=A.draw(model,graph).bounds;
      if (bounds.some(p=>Math.abs(p.x-view.x)*scale()>board.clientWidth/2-15||Math.abs(p.y-view.y)*scale()>board.clientHeight/2-16)) {
        fitGraph(bounds,false);camera();
      }
    }
    if (graph.nodes.length===2&&!graph.edges.length) toast('同じ粒子の端点をつないでください');
  }
  function onObjectClick(obj) {
    if (!obj) {select(null);return;}
    if (obj.kind==='leg') obj={kind:'end',id:obj.id};
    if (obj.kind==='end'&&armed) {
      const b=parseRef(obj.id);
      if (G.same(armed,b)) {select(null);return;}
      const error=G.mismatch(model,graph,armed,b);
      if (error) {toast(error,true);select(obj);return;}
      edit(()=>G.connect(model,graph,armed,b));
    } else select(obj);
  }
  function deleteItem() {
    if (!current) return;
    if (chosenWire()) edit(()=>G.dropWire(graph,chosenWire().id));
    else if (current.kind==='node') edit(()=>G.remove(graph,current.id));
    else if (current.kind==='edge') edit(()=>G.disconnect(graph,current.id));
    else toast('外線は頂点の一部です。黒い点を選ぶと頂点を削除できます。');
  }
  function transformNode(kind) {
    if (current?.kind!=='node') return;
    const n=G.nodeAt(graph,current.id);
    if (kind==='duplicate') {
      if (graph.nodes.length>=80) {toast('頂点は80個までです。',true);return;}
      edit(()=>{
        const b=G.insert(model,graph,n.type,n.x+65,n.y+75);
        b.ends=structuredClone(n.ends).map(e=>({...e,x:e.x+65,y:e.y+75,number:0}));
        G.renumber(graph);
        current={kind:'node',id:b.id};
      },{fit:true,keep:true});
    } else edit(()=>{
      if (kind==='rotate') G.rotate(n,Math.PI/4);
      else n.ends.forEach(e=>e.x=2*n.x-e.x);
    },{keep:true});
  }
  function gestureStart(e,kind,extra={}) {
    if (gesture) return;
    closeMenu();hideTip();
    gesture={kind,id:e.pointerId,sx:e.clientX,sy:e.clientY,s:scale(),before:serialize(),moved:false,...extra};
  }
  function cancelGesture() {
    if (!gesture) return;
    gesture.ghost?.remove();
    doc=JSON.parse(gesture.before);gesture=null;current=armed=near=null;
    update();
  }
  function nearest(ref,xy) {
    let best=null,dBest=35/scale();
    for (const r of G.tips(graph)) if (!G.same(r,ref)&&!(G.wireAt(graph,r.node)&&G.wireAt(graph,ref.node))) {
      const d=dist(G.end(graph,r),xy);
      if (d<dBest) {dBest=d;best=r;}
    }
    return best;
  }
  function previewDock(g,point) {
    let pick=null,best=32/scale();
    for (const r of g.compatible) {
      const d=dist(point,G.end(graph,r));
      if (d<best) {pick=r;best=d;}
    }
    g.dock=pick;
    scene.querySelectorAll('.end.snap').forEach(el=>el.classList.remove('snap'));
    if (pick) scene.querySelector('.end[data-id="'+G.key(pick)+'"]')?.classList.add('snap');
    g.ghost.classList.toggle('snap',!!pick);
  }
  shelf.addEventListener('pointerdown',e=>{
    const part=e.target.closest('.part');
    if (!part||e.target.closest('[data-detail]')||e.button!==0) return;
    gestureStart(e,'part',{part});
  });
  shelf.addEventListener('click',e=>{
    const badge=e.target.closest('[data-detail]');
    if (badge) vertexDialog(badge.dataset.detail);
    else if (e.detail===0&&e.target.closest('.part')) place(e.target.closest('.part').dataset.type);
  });
  $('#splitter').addEventListener('pointerdown',e=>{
    if (e.button===0) gestureStart(e,'resize',{height:$('#inspector').clientHeight});
  });
  canvas.addEventListener('pointerdown',e=>{
    if (gesture||e.button>1) return;
    e.preventDefault();
    const el=e.target.closest('.obj');
    const obj=el?{kind:el.dataset.kind,id:el.dataset.id}:null;
    if (!obj||mode==='hand'||space||e.button===1) {
      gestureStart(e,'pan',{ox:view.x,oy:view.y});return;
    }
    if (obj.kind==='wire') {
      const wire=G.wireAt(graph,obj.id);
      gestureStart(e,'wire',{obj,wire,original:structuredClone(wire.ends)});
    } else if (obj.kind==='node') {
      const node=G.nodeAt(graph,obj.id);
      gestureStart(e,'node',{obj,node,ox:node.x,oy:node.y});
    } else if (obj.kind==='edge') {
      const edge=graph.edges.find(l=>l.id===obj.id);
      const a=G.nodeAt(graph,edge.a.node),b=G.nodeAt(graph,edge.b.node),len=dist(a,b)||1;
      gestureStart(e,'edge',{obj,edge,bend:edge.bend,nx:(a.y-b.y)/len,ny:(b.x-a.x)/len});
    } else {
      const ref=parseRef(obj.id),end=G.end(graph,ref);
      gestureStart(e,'end',{obj,ref,end,ox:end.x,oy:end.y});
    }
  });
  window.addEventListener('pointermove',e=>{
    const g=gesture;if (!g||e.pointerId!==g.id) return;
    const dx=e.clientX-g.sx,dy=e.clientY-g.sy;
    if (!g.moved&&Math.hypot(dx,dy)<4) return;
    if (!g.moved) {
      g.moved=true;selection.hidden=true;
      if (g.kind==='part') {
        g.ghost=document.createElement('div');g.ghost.className='ghost';g.ghost.innerHTML=g.part.innerHTML;
        document.body.append(g.ghost);toggleParts(false);
        const v=model.vertices.find(v=>v.id===g.part.dataset.type);
        g.compatible=v?G.tips(graph).filter(r=>v.legs.some(l=>!G.match(G.leg(model,graph,r),l))):
          G.visible(graph).filter(r=>G.leg(model,graph,r).field===g.part.dataset.type.slice(5));
        for (const r of g.compatible) scene.querySelector('.end[data-id="'+G.key(r)+'"]')?.classList.add('target');
      }
      if (['node','end','edge','wire'].includes(g.kind)) {current=null;armed=g.ref||null;}
    }
    if (g.kind==='resize') {
      $('#inspector').style.height=limit(g.height-dy,122,$('#workspace').clientHeight*.72)+'px';
      expanded=false;act('expand').innerHTML=icon('expand',17);setToolTitle('expand',tr('表示を広げる'));
    } else if (g.kind==='part') {
      g.ghost.style.left=e.clientX+'px';g.ghost.style.top=e.clientY+'px';
      previewDock(g,toWorld(e.clientX,e.clientY));
    } else if (g.kind==='pan') {
      view.x=g.ox-dx/g.s;view.y=g.oy-dy/g.s;camera();
    } else {
      const x=snap(g.ox+dx/g.s),y=snap(g.oy+dy/g.s);
      if (g.kind==='node') G.translate(g.node,x,y);
      if (g.kind==='wire') g.original.forEach((p,i)=>{
        if (g.wire.anchor&&i===g.wire.port) return;
        g.wire.ends[i]={x:snap(p.x+dx/g.s),y:snap(p.y+dy/g.s)};
      });
      if (g.kind==='end') {
        const pos=g.obj.kind==='leg'?toWorld(e.clientX,e.clientY):{x,y};
        near=nearest(g.ref,pos);
        const target=near?G.end(graph,near):pos;
        g.end.x=target.x;g.end.y=target.y;
      }
      if (g.kind==='edge') g.edge.bend=limit(g.bend+2*(dx*g.nx+dy*g.ny)/g.s,-1600,1600);
      draw();
    }
  });
  window.addEventListener('pointerup',e=>{
    const g=gesture;if (!g||e.pointerId!==g.id) return;
    gesture=null;
    if (g.kind==='part') {
      g.ghost?.remove();
      scene.querySelectorAll('.target,.snap').forEach(el=>el.classList.remove('target','snap'));
      const b=board.getBoundingClientRect();
      if (!g.moved) place(g.part.dataset.type);
      else if (e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom)
        place(g.part.dataset.type,toWorld(e.clientX,e.clientY),g.dock);
      else locateSelection();
      return;
    }
    if (g.kind==='resize'||g.kind==='pan') {
      if (!g.moved&&g.kind==='pan') select(null);else camera();
      return;
    }
    if (!g.moved) {onObjectClick(g.obj);return;}
    if (g.kind==='end') {
      const target=near;
      if (target) {
        const error=G.mismatch(model,graph,g.ref,target);
        g.end.x=g.ox;g.end.y=g.oy;
        if (error) toast(error,true);
        else G.connect(model,graph,g.ref,target);
      } else {
        const w=G.wireAt(graph,g.ref.node),origin=w?G.wirePoint(graph,w,1-g.ref.port):G.nodeAt(graph,g.ref.node);
        if (dist(g.end,origin)<26) {g.end.x=g.ox;g.end.y=g.oy;}
      }
    }
    commit(g.before);
  });
  window.addEventListener('pointercancel',cancelGesture);
  window.addEventListener('blur',()=>{space=false;cancelGesture();camera();});
  board.addEventListener('wheel',e=>{
    if (gesture||e.target.closest('#selection')) return;
    e.preventDefault();
    zoom(Math.exp(-limit(e.deltaY,-170,170)*.0016),toWorld(e.clientX,e.clientY));
  },{passive:false});
  document.addEventListener('pointerdown',e=>{
    if (!menu.hidden&&!menu.contains(e.target)&&!menuAnchor?.contains(e.target)) closeMenu();
    if (!tip.hidden) hideTip();
  });
  window.addEventListener('resize',()=>{closeMenu();hideTip();});


  function rename() {
    showDialog('名前を変更',`<input type="text" id="newName" maxlength="80" aria-label="${tr('図の名前')}">`,btn('close','キャンセル')+btn('renameAccept','変更する','','primary'));
    const el=$('#newName');el.value=displayTitle(doc);el.focus();el.select();
    el.addEventListener('keydown',e=>{if (e.key==='Enter'&&!e.isComposing) renameAccept();});
  }
  function renameAccept() {
    const value=$('#newName').value.trim();
    if (!value) {$('#newName').focus();return;}
    modal.close();if (value!==displayTitle(doc)) edit(()=>{doc.title=value;});
  }
  const generator=FDSearch.create({modal,showDialog,math,setDoc,changeMetric:()=>actions.toggleMetric(),download});
  function switchLanguage() {
    const top=shelf.scrollTop,scroll=result.scrollTop,left=result.scrollLeft;
    const openBlocks=$$('#result details[open]').map(el=>el.dataset.uvEdges);
    toggleLanguage();
    $('.toast').hidden=true;
    renderNames();renderSaved();renderShelf();renderLegend();renderSelection();
    refreshResult();historyButtons();
    for (const el of $$('#result details')) if (openBlocks.includes(el.dataset.uvEdges)) el.open=true;
    shelf.scrollTop=top;result.scrollTop=scroll;result.scrollLeft=left;
  }
  const actions={
    language:switchLanguage,
    enumerate:()=>generator.open(doc,model,calc),
    rename,renameAccept,help,conventions,metricInfo:conventions,notes:conventions,applyModel,examples:examplesDialog,
    toggleMetric:()=>edit(()=>{doc.metric=-doc.metric;},{keep:true}),
    uv:()=>setTab('uv'),tensor:()=>showDialog('重力頂点の定義',tensorHelp(calc.definitions),btn('close','閉じる'),true),
    wireInfo:()=>lineDialog(chosenWire()?.field||G.leg(model,graph,findEdge().a).field),
    flipWire:()=>edit(()=>{chosenWire().ends.reverse();current={kind:'wire',id:chosenWire().id};},{keep:true}),
    custom:()=>lagrangian(true),preset:()=>lagrangian(false),lagrangian:()=>lagrangian(),
    close:()=>modal.close(),parts:()=>toggleParts(),allTerms:()=>{$$('.ruleRow input').forEach(el=>el.checked=true);termCount();},
    defaultText:()=>{$('#customSource').value=M.defaultText;previewScalar();},
    customGuide:()=>{$('#customGuide').hidden=!$('#customGuide').hidden;},
    undo:()=>historyMove(undo,redo),redo:()=>historyMove(redo,undo),
    clear:()=>{
      if (chosenWire()||['node','edge'].includes(current?.kind)) return deleteItem();
      if (hasParts()) {edit(()=>{doc.graph=G.empty();delete doc.exampleId;doc.title='無題のダイアグラム';},{fit:true});toast('キャンバスを空にしました。Ctrl+Z で元に戻せます。');}
    },
    resume:()=>{
      if (!previousDoc) return;
      setDoc(previousDoc);previousDoc=null;
    },
    new:()=>setDoc({...doc,exampleId:undefined,graph:G.empty(),title:'無題のダイアグラム'}),
    save:()=>download(serialize(),'.feynman.json','application/json'),open:()=>$('#loadFile').click(),
    export:()=>{},texFile:()=>download(X.document(model,graph,opts()),'.tex','application/x-tex'),
    svg:()=>download(graphic(),'.svg','image/svg+xml'),png,
    copy:()=>copy(copyText(),tab==='tikz'?'TikZ':'LaTeX'),
    copyLatex:()=>copy(calc.latex,'LaTeX'),copyTikz:()=>copy(X.tikz(model,graph,opts()),'TikZ'),
    pointer:()=>setMode('pointer'),hand:()=>setMode('hand'),
    plus:()=>zoom(1.18),minus:()=>zoom(1/1.18),actual:()=>{view.zoom=1;camera();},
    fit:()=>{fitGraph(A.draw(model,graph).bounds);camera();},expand:toggleExpand,
    searchClear:()=>{search.value='';search.focus();renderShelf();},
    resetFilter:()=>{search.value=group='';renderShelf();},
    deselect:()=>select(null),delete:deleteItem,duplicate:()=>transformNode('duplicate'),
    rotate:()=>transformNode('rotate'),mirror:()=>transformNode('mirror'),
    rule:()=>vertexDialog(G.nodeAt(graph,current.kind==='end'?parseRef(current.id).node:current.id).type),
    reverse:()=>edit(()=>{const e=G.end(graph,parseRef(current.id));e.incoming=!e.incoming;},{keep:true}),
    straight:()=>edit(()=>{findEdge().bend=0;},{keep:true})
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');
    if (!b||b.disabled) return;
    const [name,arg]=b.dataset.action.split(':');
    if (menuActions[name]) {menuActions[name](b);return;}
    closeMenu();
    if (name==='model') {
      if (arg!==doc.modelId) switchModel(arg);
    } else if (name==='example') setDoc(G.example(arg,doc.metric));
    else if (name==='metric'&&+arg!==doc.metric) actions.toggleMetric();
    else if (name==='palette') {palette=arg;group=search.value='';renderShelf();}
    else if (name==='lineCopy') {modal.close();copy(E.lineRule(model,arg),'LaTeX');}
    else if (name==='filter') {group=arg;renderShelf();}
    else if (name==='insert') {modal.close();place(arg);}
    else if (name==='allGroup'||name==='noneGroup') {
      b.closest('details').querySelectorAll('input').forEach(el=>el.checked=name==='allGroup');termCount();
    } else if (actions[name]) actions[name]();
  });
  document.addEventListener('keydown',e=>{
    if (modal.open||e.isComposing) return;
    const key=e.key.toLowerCase();
    if (key==='escape') {
      if (gesture) cancelGesture();
      else if (!menu.hidden) closeMenu();
      else if (document.body.classList.contains('parts')) toggleParts(false);
      else if (e.target===search) {search.value='';search.blur();renderShelf();}
      else select(null);
      return;
    }
    if (gesture||e.target.closest('input,textarea,select,[contenteditable]')) return;
    let name;
    if (e.ctrlKey||e.metaKey) name=({z:e.shiftKey?'redo':'undo',y:'redo',d:'duplicate',s:'save',o:'open',n:'new'})[key];
    else if (key===' '&&e.target.tagName!=='BUTTON') {space=true;camera();e.preventDefault();return;}
    else if (key==='/') {
      e.preventDefault();if (window.matchMedia('(max-width:800px)').matches) toggleParts(true);
      search.focus();search.select();return;
    } else name=({v:'pointer',h:'hand',f:'fit',delete:'delete',backspace:'delete',r:'rotate','?':'help','+':'plus','-':'minus'})[key];
    if (name) {e.preventDefault();closeMenu();actions[name]();}
  });
  document.addEventListener('keyup',e=>{if (e.key===' ') {space=false;camera();}});
  $$('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,+(el.dataset.size||18)));
  $$('button[title]').forEach(b=>{if (!b.textContent.trim()) b.setAttribute('aria-label',b.title);});
  const toggleLanguage=FDLocale.bind(document.body);
  $('#emptyIcon').innerHTML=icon('branch',42);
  update(true);
  document.fonts.ready.then(fitFormula);
  if (storageError) toast(storageError,true);
  else if (previousDoc) renderSaved();
  else save(false);
})();
