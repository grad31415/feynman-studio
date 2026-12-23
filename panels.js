(()=>{
  'use strict';
  const G=globalThis.FDGraph,A=globalThis.FDArt,{esc}=A;
  const raw=String.raw;
  const minus=n=>String(n).replace('-','−');
  const summary=n=>n<0?'全体は表面的に収束':n===0?'対数発散まで':`${n} 次発散まで`;
  const classify=b=>b.zero?'恒等的にゼロ':summary(b.degree);
  const edgeNames=(graph,ids)=>ids.map(id=>'q'+(graph.edges.findIndex(e=>e.id===id)+1)).join(' · ');
  function countFormula(b) {
    return `4\\cdot${b.loops}-2\\cdot${b.bosons}-${b.fermions}+${b.derivatives}`+
      (b.longitudinal?`+2\\cdot${b.longitudinal}`:'')+`=${b.raw}`;
  }
  function uvLatex(uv,graph) {
    if (!uv?.blocks?.length) return '';
    const rows=[];
    const row=(b,name)=>{
      const edges=graph?b.edges.map(id=>`q_{${graph.edges.findIndex(e=>e.id===id)+1}}`).join(','):'';
      rows.push(`D_{${name}}^{\\mathrm{raw}}&=${countFormula(b)}`+(edges?`\\quad [${edges}]`:''));
      rows.push(`D_{${name}}^{\\mathrm{diag}}&=${b.raw}`+(b.fixed?`-${b.fixed}`:'')+
        (b.degree!==b.power?`-${b.power-b.degree}`:'')+(b.degree!==b.raw?`=${b.degree}`:'')+(b.zero?'\\quad(\\mathcal M=0)':''));
      if (b.combined!==null) rows.push(`D_{${name}}^{\\mathrm{local,sum}}&\\le ${b.combined}`);
      if (b.cancel) rows.push(`\\mathcal M_{${name}}+\\mathcal M_{${name}}^{\\mathrm{rev}}&=0`);
    };
    uv.blocks.forEach((b,i)=>{
      row(b,i+1);b.subgraphs.forEach((sub,j)=>row(sub,`${i+1},${j+1}`));
    });
    if (uv.partial) rows.push('&\\text{Subgraph list incomplete}');
    return '\\begin{aligned}\n  '+rows.join(' \\\\\n  ')+'\n\\end{aligned}';
  }
  function uvPanel(uv,graph,math) {
    const tree='<section class="uvTree"><b>ツリー図なのでループ積分はありません</b><p>運動量が外線だけで決まる内部線は、紫外発散次数の対象外です。</p><div class="examplesLinks"><span>ループ図を試す</span>'+
      [['vp','真空偏極'],['light','光子・光子散乱'],['sunset','サンセット'],['gr-box','重力の箱型図']].map(([id,title])=>`<button class="link" data-action="example:${id}">${title}</button>`).join('')+'</div></section>';
    if (!uv?.blocks?.length) return tree;
    const rule=r=>`<p class="uvRule"><b>${minus(r.from)} → ${minus(r.to)}　(−${r.from-r.to})</b> ${esc(r.reason)}</p>`;
    const header=b=>`<strong class="degree">D = ${b.raw!==b.degree?minus(b.raw)+' → ':''}${minus(b.degree)}</strong> <b>${classify(b)}</b>`+
      (b.subgraphs?.length?`<b class="subCount">部分図 ${b.subgraphs.length} 件</b>`:'')+
      (b.combined!==null?`<b class="sumTag">対称性を満たす和で D ≤ ${minus(b.combined)}</b>`:b.cancel?'<b class="sumTag">逆向きとの和で相殺</b>':'');
    function item(b,title,sub=false) {
      const ids=b.edges.join(' ');
      const loopNames=edgeNames(graph,b.edges);
      const start=`<div class="uvTitle">${header(b)}<span>${title} · ${b.loops} ループ</span></div>`;
      const explanation='<div class="uvBody">'+
        (b.fixed?rule({from:b.raw,to:b.power,reason:`微分 ${b.fixed} 個は外線または固定運動量に作用するため、ループ運動量を増やしません。`}):'')+
        b.rules.map(rule).join('')+
        `<div class="uvCalc">${math('D_0='+countFormula(b))}<span>${b.bosons} ボソン線 · ${b.fermions} フェルミオン線 · ${b.derivatives} 微分</span></div>`+
        `<div class="uvEdges">対象の内部線　${b.edges.map(id=>`<button class="link" data-part="propagator-${id}">${edgeNames(graph,[id])}</button>`).join(' ')}</div>`+
        (b.detail.length?`<div class="uvEdges">各頂点でループに作用する微分　${b.detail.map(d=>`<button class="link" data-part="vertex-${d.node}">頂点 ${d.number}　${d.k}/${d.d}</button>`).join(' ')}</div>`:'')+
        (!b.rules.length&&!b.fixed&&!b.zero?'<p>単独の図について、追加で確定できる差し引きはありません。</p>':'')+
        (b.sums.length?`<div class="uvSum"><b>関連する図を足した場合の局所項</b>${b.sums.map(rule).join('')}</div>`:'')+
        b.notes.map(s=>`<p>${esc(s)}</p>`).join('')+'</div>';
      if (sub) return `<details class="uvSub" data-uv-edges="${ids}"><summary>${title}　${loopNames}　　D = ${minus(b.degree)}　${classify(b)}</summary>${explanation}</details>`;
      return `<section class="uvBlock"><div data-uv-edges="${ids}">${start}${explanation}</div>`+
        (b.subgraphs.length?`<h4>内部の1粒子既約な部分図（${b.subgraphs.length}）</h4>${b.subgraphs.map((s,i)=>item(s,'部分図 '+(i+1),true)).join('')}`:'')+'</section>';
    }
    return uv.blocks.map((b,i)=>item(b,uv.blocks.length>1?'1PI 部分図 '+(i+1):uv.bridges.length?'1PI 部分図':'図全体')).join('')+
      `<div class="uvHelp">${uv.bridges.length?`<p>固定された運動量を運ぶ ${edgeNames(graph,uv.bridges)} は除外しています。</p>`:''}`+
      (uv.partial?'<p class="warn">大きな図のため部分図の探索を途中で止めました。最大の1PI 部分図はすべて表示し、その内部は探索できた範囲を表示しています。</p>':'')+
      `<p>4次元で ${math(raw`D_0=4L-2I_B-I_F+\sum_v d_v+2I_{W,Z}`)}。最後の項はユニタリーゲージの縦成分です。表面的な次数は紫外発散の上限で、係数が非零とは限りません。</p>`+
      '<p>外部波動関数を除き、運動量の平行移動と対称性を保つ正則化を仮定します。和の評価は必要な全図をそろえた場合に限り、図の実際の加算は行いません。内部の部分発散が残る場合があります。赤外発散は別に検討してください。</p></div>';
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
    return `<div class="lesson"><b>作例 ${ex.number}　${esc(ex.note)}</b>　${esc(ex.tip)}`+
      (related.length?`<div class="examplesLinks">同じ外線で比較　${related.map(e=>`<button class="link" data-action="example:${e.id}">${esc(e.note)}</button>`).join('')}</div>`:'')+'</div>';
  }

  const previews=new Map(),labels=new Map();
  const aliases={
    'Møller':'moller メラー モラー','Bhabha':'バーバー バーバ','コンプトン':'compton',
    '真空偏極':'vacuum polarization','サンセット':'sunset','バブル':'bubble','自己エネルギー':'self energy',
    'ヒッグス':'higgs','重力':'gravity graviton GR 重力子','光子':'photon gamma','湯川':'yukawa'
  };
  function gallery({showDialog,math,normalize,modal}) {
    const groups=[...new Set(G.examples.map(e=>e.group))];
    const tools=`<div id="galleryTools"><input aria-label="作例を検索" id="exSearch" type="search" placeholder="過程・粒子・番号で検索">
      <select id="exGroup" aria-label="作例の分野"><option value="">全分野</option>${groups.map(g=>`<option>${esc(g)}</option>`).join('')}</select>
      <select id="exLoops" aria-label="ループ数"><option value="">すべての次数</option><option value="0">ツリー</option><option value="loop">ループあり</option><option value="1">1 ループ</option><option value="2">2 ループ</option></select>
      <span id="exTotal" role="status"></span></div>`;
    const html=G.examples.map(ex=>{
      if(!labels.has(ex.id)) labels.set(ex.id,math(ex.tex));
      return `<button class="example" data-action="example:${ex.id}" title="${esc(ex.tip)}">
        <div class="thumbnail" data-preview="${ex.id}"></div>
        <div class="exMeta"><small>${String(ex.number).padStart(3,'0')}　${ex.group}</small><small>${ex.loops?ex.loops+' loop':'Tree'}</small></div>
        <strong>${ex.title}</strong>${labels.get(ex.id)}<small>${ex.note}</small></button>`;
    }).join('');
    showDialog(`作例を開く　${G.examples.length} 例`,tools+'<div class="dialoggrid">'+html+'</div><p id="exNone" hidden>該当する作例がありません。別の語や分野で検索できます。</p>',
      '<span class="galleryHint">選んだ作例に合わせてモデルを切り替えます。計量はそのままです。</span><button class="btn" id="exReset">絞り込みを解除</button>',true);
    const get=s=>modal.querySelector(s),root=get('.dbody'),search=get('#exSearch'),topic=get('#exGroup'),loops=get('#exLoops');
    const cards=[...modal.querySelectorAll('.example')];
    const entries=G.examples.map(e=>{
      const words=[e.title,e.note,e.tex,e.group,e.modelId,e.reaction,e.names,e.tip].join(' ');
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
      get('#exTotal').textContent=count+' 件';
      get('#exNone').hidden=count!==0;root.scrollTop=0;
    }
    get('#exReset').onclick=()=>{search.value=topic.value=loops.value='';filter();};
    filter();search.oninput=topic.onchange=loops.onchange=filter;
    if (innerWidth>800) search.focus();
  }
  globalThis.FDPanels={uvLatex,uvPanel,lesson,gallery};
})();
