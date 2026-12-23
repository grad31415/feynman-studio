(()=>{
  'use strict';
  const G=globalThis.FDGraph,A=globalThis.FDArt,{esc}=A;
  if (typeof module==='object'&&module.exports) require('./locale.js');
  const {tr,choose,english,example}=globalThis.FDLocale;
  const raw=String.raw;
  const minus=n=>String(n).replace('-','−');
  const summary=n=>n<0?tr('表面的に収束'):n===0?tr('対数発散まで'):choose(`${n} 次発散まで`,`At most order Λ${upper(n)}`);
  const classify=b=>b.zero?tr('寄与はゼロ'):summary(b.degree);
  const loopLabel=n=>choose(n+' ループ',n+(n===1?' loop':' loops'));
  const edgeNames=(graph,ids)=>ids.map(id=>'q'+(graph.edges.findIndex(e=>e.id===id)+1)).join(' · ');
  const upper=n=>String(n).split('').map(x=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(x)]).join('');
  const shortUV=b=>b.zero?'0':b.degree<0?tr('表面的に収束'):b.degree===0?'log'+(b.logPower?upper(b.logPower):'')+' Λ':'Λ'+(b.degree===1?'':upper(b.degree));
  function countFormula(b) {
    return `4\\cdot${b.loops}-2\\cdot${b.bosons}-${b.fermions}+${b.derivatives}`+
      (b.longitudinal?`+2\\cdot${b.longitudinal}`:'')+`=${b.raw}`;
  }
  const scale=(power,logs=1)=>power<0?'':power>0?'\\Lambda'+(power===1?'':'^{'+power+'}'):
    '\\log'+(logs>1?'^{'+logs+'}':'')+'(\\Lambda/\\mu)';
  function estimate(lhs,degree,zero,logPower=1) {
    if (zero) return lhs+'=0';
    if (degree<0) return '\\left.'+lhs+'\\right|_{\\mathrm{UV,div}}=0';
    return lhs+'\\sim '+scale(degree,logPower);
  }
  function uvLatex(uv,graph,{summaryOnly=false}={}) {
    if (!uv?.blocks?.length) return '';
    const rows=[];
    const row=(b,name,sub=false)=>{
      const edges=graph?b.edges.map(id=>`q_{${graph.edges.findIndex(e=>e.id===id)+1}}`).join(','):'';
      const lhs=uv.vacuum?'\\mathcal A':'i\\mathcal M';
      const label=sub||uv.blocks.length>1?'_{'+name+'}':'';
      rows.push(`D_{${name}}^{\\mathrm{raw}}&=${countFormula(b)}`+(edges?`\\quad [${edges}]`:''));
      rows.push(`D_{${name}}^{\\mathrm{diag}}&=${b.raw}`+(b.fixed?`-${b.fixed}`:'')+
        (b.symmetryDrop?`-${b.symmetryDrop}`:'')+(b.degree!==b.raw?`=${b.degree}`:'')+
        (b.fixed?`\\quad(\\Delta D_{\\mathrm{fixed}}=-${b.fixed})`:'')+
        (!b.zero?`\\quad\\Delta D_{\\mathrm{sym}}=${-b.symmetryDrop}`:''));
      const write=tex=>rows.push(tex.replace(/\\sim|=/,s=>'&'+s));
      write(estimate(lhs+label,b.degree,b.zero,b.logPower));
      if (b.combined!==null) {
        rows.push(`D_{${name}}^{\\mathrm{local,sum}}&\\le ${b.combined}\\quad(\\Delta D_{\\mathrm{add}}=-${b.sumDrop},\\;\\Delta D_{\\mathrm{sym,tot}}=-${b.power-b.combined})`);
        write(estimate('\\sum '+lhs+label,b.combined,false));
      }
      if (b.cancel) rows.push(`\\sum ${lhs}${label}&=0\\quad(\\mathrm{Furry})`);
    };
    uv.blocks.forEach((b,i)=>{
      row(b,i+1);
      if(!summaryOnly)b.subgraphs.forEach((sub,j)=>row(sub,`${i+1},${j+1}`,true));
    });
    if (uv.partial) rows.push('&\\text{Subgraph list incomplete}');
    return '\\begin{aligned}\n  '+rows.join(' \\\\\n  ')+'\n\\end{aligned}';
  }
  function uvPanel(uv,graph,math) {
    const tree=`<section class="uvTree"><b>${choose('ツリー図なのでループ積分はありません','Tree diagrams have no loop integrals')}</b><p>${choose('運動量が外線だけで決まる内部線は、紫外発散次数の対象外です。','Internal lines whose momenta are fixed by the external legs do not contribute to UV power counting.')}</p><div class="examplesLinks"><span>${choose('ループ図を試す','Try a loop diagram')}</span>`+
      [['vp','真空偏極'],['light','光子・光子散乱'],['sunset','サンセット'],['gr-box','重力の箱型図']].map(([id,title])=>`<button class="link" data-action="example:${id}">${tr(title)}</button>`).join('')+'</div></section>';
    if (!uv?.blocks?.length) return tree;
    const rule=r=>`<p class="uvRule"><b>${esc(tr(r.label))}　${minus(r.from)} → ${minus(r.to)}（−${r.from-r.to}）</b>${esc(tr(r.reason))}</p>`;
    function headline(b,title,sub) {
      const part=sub||uv.blocks.length>1;
      const lhs=uv.vacuum&&!part?'\\mathcal A_{\\mathrm{vac}}':'i\\mathcal M'+(part?'_{\\mathrm{sub}}':'');
      const grade=b.zero?choose('対称性で消失','Vanishes by symmetry'):
        choose(b.symmetryDrop?'対称性で '+b.symmetryDrop+' 次低下':'対称性による低下 0 次',
          'Symmetry reduction '+(b.symmetryDrop?'−'+b.symmetryDrop:'0'));
      const shown=estimate(lhs,b.degree,b.zero,b.logPower);
      const more=b.cancel||b.combined!==null;
      const linked=more?estimate('\\sum '+lhs,b.combined,b.cancel):'';
      const note=more?b.cancel?choose('逆向きとの和で相殺','Cancels with reversed flow'):
        choose(`さらに ${b.sumDrop} 次低下 · 計 ${b.power-b.combined} 次`,`Additional reduction −${b.sumDrop} · Total −${b.power-b.combined}`):'';
      return `<div class="uvHead${more?' hasSum':''}"><div class="uvBand">
        <div class="uvLabel">${title} · ${loopLabel(b.loops)} <span>${classify(b)}</span></div>
        <div class="uvEstimate">${math(shown)}</div>
        <div class="uvDelta"><b>${grade}${!b.zero&&b.rules.length?choose('（',' (')+b.rules.map(r=>esc(tr(r.label))).join(choose('・',', '))+choose('）',')'):''}</b>${b.fixed?`<span>${choose('固定運動量で −'+b.fixed+' 次','Fixed momenta −'+b.fixed)}</span>`:''}
        <span>D = ${!b.zero&&b.raw!==b.degree?minus(b.raw)+' → ':''}${minus(b.degree)}</span></div></div>`+
        (more?`<div class="uvBand uvWhen"><div class="uvLabel">${choose('対称性に必要な図の和','Sum required by symmetry')} <span>${b.cancel?choose('Furry の定理','Furry’s theorem'):summary(b.combined)}</span></div>
          <div class="uvEstimate">${math(linked)}</div><div class="uvDelta"><b>${note}</b>${b.cancel?'':'<span>D ≤ '+minus(b.combined)+'</span>'}</div></div>`:'')+'</div>';
    }
    const key=`<div class="uvKey">${choose('Λ はカットオフ、μ は基準尺度。∼ は紫外発散の上限の目安です。',
      'Λ is the cutoff and μ the reference scale. ∼ indicates an upper bound on UV growth.')}${uv.blocks.length>1?choose(
        '固定運動量の線で分かれるため、各部分図を個別に表示しています。',
        ' Lines with fixed momenta separate the subgraphs, so each is shown individually.'):''}</div>`;
    function item(b,title,sub=false) {
      const ids=b.edges.join(' ');
      const loopNames=edgeNames(graph,b.edges);
      const hazardous=b.subgraphs?.filter(s=>!s.zero&&s.degree>=0).length;
      const explanation=headline(b,title,sub)+(b===uv.blocks[0]?key:'')+'<div class="uvBody">'+
        (hazardous?`<p class="uvAlert">${b.logPower?
          choose(`独立な対数積分 ${b.logPower} 個の積を表示しています。`,`The estimate is a product of ${b.logPower} independent logarithmic integrals.`):
          choose(`発散し得る部分図が ${hazardous} 件あります。上の式は全ループ運動量を同時に大きくした場合の目安で、部分発散が別に残り得ます。`,
            `Potentially divergent subgraphs: ${hazardous}. The estimate scales all loop momenta together. Subdivergences may remain.`)}</p>`:'')+
        (b.fixed?rule({from:b.raw,to:b.power,label:'固定運動量',reason:choose(
          `微分 ${b.fixed} 個は外線や固定された運動量に作用します。対称性の分とは別に引きます。`,
          `Derivatives on external legs or fixed momenta: ${b.fixed}. These are subtracted separately from symmetry reductions.`)}):'')+
        b.rules.map(rule).join('')+b.sums.map(rule).join('')+
        b.notes.map(s=>`<p>${esc(tr(s))}</p>`).join('')+
        `<div class="uvCalc">${math('D_0='+countFormula(b))}<span>${choose(`${b.bosons} ボソン線 · ${b.fermions} フェルミオン線 · ${b.derivatives} 微分`,`Boson lines ${b.bosons} · Fermion lines ${b.fermions} · Derivatives ${b.derivatives}`)}</span></div>`+
        `<div class="uvEdges">${choose('対象の内部線','Internal lines')}　${b.edges.map(id=>`<button class="link" data-part="propagator-${id}">${edgeNames(graph,[id])}</button>`).join(' ')}</div>`+
        (b.detail.length?`<div class="uvEdges">${choose('各頂点でループに作用する微分','Derivatives carrying loop momentum')}　${b.detail.map(d=>`<button class="link" data-part="vertex-${d.node}">${choose('頂点','Vertex')} ${d.number}　${d.k}/${d.d}</button>`).join(' ')}</div>`:'')+
        '</div>';
      if (sub) return `<details class="uvSub" data-uv-edges="${ids}"><summary>${title}　${loopNames}　 D = ${minus(b.degree)}　${classify(b)}　${math(estimate('i\\mathcal M_{\\rm sub}',b.degree,b.zero))}</summary>${explanation}</details>`;
      return `<section class="uvBlock"><div data-uv-edges="${ids}">${explanation}</div>`+
        (b.subgraphs.length?`<h4>${choose('内部の1粒子既約な部分図','Proper 1PI subgraphs')} (${b.subgraphs.length})</h4>${b.subgraphs.map((s,i)=>item(s,choose('部分図 ','Subgraph ')+(i+1),true)).join('')}`:'')+'</section>';
    }
    return uv.blocks.map((b,i)=>item(b,uv.blocks.length>1?tr('1PI 部分図')+' '+(i+1):tr(uv.bridges.length?'1PI 部分図':'図全体'))).join('')+
      `<div class="uvHelp">${uv.bridges.length?`<p>${choose('固定された運動量を運ぶ','Excluded lines with fixed momenta —')} ${edgeNames(graph,uv.bridges)}${choose(' は除外しています。','.')}</p>`:''}`+
      (uv.partial?`<p class="warn">${choose('大きな図のため部分図の探索を途中で止めました。最大の1PI 部分図はすべて表示し、その内部は探索できた範囲を表示しています。','The subgraph search reached its limit. All maximal 1PI subgraphs are shown, with a partial list of their subgraphs.')}</p>`:'')+
      `<p>${choose('4次元で ','In four dimensions, ')}${math(raw`D_0=4L-2I_B-I_F+\sum_v d_v+2I_{W,Z}`)}${choose('。最後の項はユニタリーゲージの縦成分です。','. The last term accounts for longitudinal modes in unitary gauge. For ')}${math('D<0')} ${choose('では全体の局所発散がなく、有限部分は一般に残ります。','there is no overall local divergence. A finite part generally remains.')}</p>`+
      `<p>${choose('外部波動関数を除き、運動量の平行移動と対称性を保つ正則化を仮定します。「低下 0 次」はこの図で確定した低下分がないという意味です。和の評価には必要な全図がそろうことが条件です。係数、追加の相殺、赤外発散は別に検討してください。','External wavefunctions are excluded. The regulator must preserve momentum shifts and symmetries. A reduction of zero means no reduction was established for this diagram. The bound on a sum requires all relevant diagrams. Coefficients, further cancellations and infrared divergences need separate checks.')}</p></div>`;
  }
  function signature(d) {
    if (!d||d.graph.wires?.length) return '';
    return JSON.stringify([d.modelId,d.modelId==='custom'?d.text:'',d.graph.nodes.map(n=>[n.type,n.ends.map(e=>e.number?(e.incoming?e.number:-e.number):0)]),
      d.graph.edges.map(e=>[G.key(e.a),G.key(e.b)])]);
  }
  const originals=new Map();
  function selectedExample(doc) {
    const ex=G.examples.find(e=>e.id===doc.exampleId);
    if(!ex) return;
    if(!originals.has(ex.id)) originals.set(ex.id,signature(G.example(ex.id)));
    if(signature(doc)===originals.get(ex.id)) return ex;
  }
  function lesson(doc) {
    const ex=selectedExample(doc);
    if(!ex) return '';
    const related=G.examples.filter(e=>e.id!==ex.id&&e.reaction===ex.reaction&&
      (e.modelId==='gravity')===(ex.modelId==='gravity'));
    return `<div class="lesson"><b>${choose('作例','Example')} ${ex.number}　${esc(example(ex).note)}</b>　${esc(example(ex).tip)}`+
      (related.length?`<div class="examplesLinks">${choose('同じ外線で比較','Compare the same external states')}　${related.map(e=>`<button class="link" data-action="example:${e.id}">${esc(example(e).note)}</button>`).join('')}</div>`:'')+'</div>';
  }

  const previews=new Map(),labels=new Map();
  const aliases={
    'Møller':'moller メラー モラー','Bhabha':'バーバー バーバ','コンプトン':'compton',
    '真空偏極':'vacuum polarization','サンセット':'sunset','バブル':'bubble','自己エネルギー':'self energy',
    'ヒッグス':'higgs','重力':'gravity graviton GR 重力子','光子':'photon gamma','湯川':'yukawa'
  };
  function gallery({showDialog,math,normalize,modal}) {
    const groups=[...new Set(G.examples.map(e=>e.group))];
    const tools=`<div id="galleryTools"><input aria-label="${choose('作例を検索','Search examples')}" id="exSearch" type="search" placeholder="${choose('過程・粒子・番号で検索','Process, particle or number')}">
      <select id="exGroup" aria-label="${choose('作例の分野','Topic')}"><option value="">${choose('全分野','All topics')}</option>${groups.map(g=>`<option value="${esc(g)}">${esc(tr(g))}</option>`).join('')}</select>
      <select id="exLoops" aria-label="${choose('ループ数','Loop order')}"><option value="">${choose('すべての次数','All orders')}</option><option value="0">${choose('ツリー','Tree')}</option><option value="loop">${choose('ループあり','With loops')}</option><option value="1">${choose('1 ループ','1 loop')}</option><option value="2">${choose('2 ループ','2 loops')}</option></select>
      <span id="exTotal" role="status"></span></div>`;
    const html=G.examples.map(ex=>{
      if(!labels.has(ex.id)) labels.set(ex.id,math(ex.tex));
      return `<button class="example" data-action="example:${ex.id}" title="${esc(example(ex).tip)}">
        <div class="thumbnail" data-preview="${ex.id}"></div>
        <div class="exMeta"><small>${String(ex.number).padStart(3,'0')}　${tr(ex.group)}</small><small>${ex.loops?choose(ex.loops+' loop',loopLabel(ex.loops)):'Tree'}</small></div>
        <strong>${esc(example(ex).title)}</strong>${labels.get(ex.id)}<small>${esc(example(ex).note)}</small></button>`;
    }).join('');
    showDialog(choose('作例を開く　'+G.examples.length+' 例',G.examples.length+' examples'),tools+'<div class="dialoggrid">'+html+`</div><p id="exNone" hidden>${choose('該当する作例がありません。別の語や分野で検索できます。','No examples match. Try a different search or topic.')}</p>`,
      `<span class="galleryHint">${choose('選んだ作例に合わせてモデルを切り替えます。計量はそのままです。','Opening an example switches the theory and keeps your metric.')}</span><button class="btn" id="exReset">${tr('絞り込みを解除')}</button>`,true);
    const get=s=>modal.querySelector(s),root=get('.dbody'),search=get('#exSearch'),topic=get('#exGroup'),loops=get('#exLoops');
    const cards=[...modal.querySelectorAll('.example')];
    const entries=G.examples.map(e=>{
      const en=FDEnglish.examples[e.id];
      const words=[e.title,e.note,e.tex,e.group,e.modelId,e.reaction,e.names,e.tip,en.title,en.note,en.tip,english(e.group)].join(' ');
      return normalize(words+' '+Object.keys(aliases).filter(k=>words.includes(k)).map(k=>aliases[k]).join(' '));
    });
    function show(item) {
      if (item.childElementCount) return;
      const id=item.dataset.preview;
      if (!previews.has(id)) {
        const d=G.example(id);
        previews.set(id,A.svg(G.resolve(d),d.graph,{labels:false,momenta:false}));
      }
      item.innerHTML=previews.get(id);
    }
    const observer=new IntersectionObserver(items=>items.forEach(({target,isIntersecting})=>{
      if (isIntersecting) {show(target);observer.unobserve(target);}
    }),{root,rootMargin:'170px'});
    for(const el of modal.querySelectorAll('.thumbnail')) observer.observe(el);
    modal.addEventListener('close',()=>observer.disconnect(),{once:true});
    function filter() {
      let count=0;
      const tokens=search.value.trim().split(/\s+/).map(normalize);
      cards.forEach((card,i)=>{
        const ex=G.examples[i],l=loops.value;
        const match=tokens.every(t=>/^\d+$/.test(t)?ex.number===+t:entries[i].includes(t));
        card.hidden=!(match&&(!topic.value||topic.value===ex.group)&&(!l||(l==='loop'?ex.loops>0:ex.loops===+l)));
        if (!card.hidden) count++;
      });
      get('#exTotal').textContent=count+choose(' 件',count===1?' result':' results');
      get('#exNone').hidden=count!==0;root.scrollTop=0;
    }
    get('#exReset').onclick=()=>{search.value=topic.value=loops.value='';filter();};
    filter();search.oninput=topic.onchange=loops.onchange=filter;
    if (innerWidth>800) search.focus();
  }
  globalThis.FDPanels={uvLatex,uvPanel,lesson,gallery,shortUV,estimate};
})();
