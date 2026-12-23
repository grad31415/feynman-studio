(()=>{
  'use strict';
  const G=globalThis.FDGraph;

  // On a multigraph an edge is a bridge iff deleting it separates its two
  // ends. Use edge identity (not parent vertex identity) for parallel lines.
  function split(edges) {
    const adj=new Map(),discovery=new Map(),low=new Map(),bridges=new Set();
    const add=(a,b,e)=>{if (!adj.has(a)) adj.set(a,[]);adj.get(a).push([b,e]);};
    for (const e of edges) {add(e.a.node,e.b.node,e);add(e.b.node,e.a.node,e);}
    function visit(id,parent) {
      const d=discovery.size;discovery.set(id,d);low.set(id,d);
      for (const [other,e] of adj.get(id)) {
        if (parent===e) continue;
        if (!discovery.has(other)) {
          visit(other,e);
          if (low.get(other)>d) bridges.add(e);
          low.set(id,Math.min(low.get(id),low.get(other)));
        } else low.set(id,Math.min(low.get(id),discovery.get(other)));
      }
    }
    for (const id of adj.keys()) if (!discovery.has(id)) visit(id);
    const groups=new Map();
    for (const start of adj.keys()) if (!groups.has(start)) {
      const queue=[start];groups.set(start,start);
      for (const id of queue) for (const [other,e] of adj.get(id)) {
        if (!bridges.has(e)&&!groups.has(other)) {groups.set(other,start);queue.push(other);}
      }
    }
    const blocks=new Map();
    for (const e of edges) if (!bridges.has(e)) {
      const root=groups.get(e.a.node);
      if (!blocks.has(root)) blocks.set(root,[]);
      blocks.get(root).push(e);
    }
    return {blocks:[...blocks.values()],bridges:[...bridges]};
  }
  function count(model,graph,edges) {
    const ports=new Set(),ids=new Set(),index=new Map(graph.nodes.map((n,i)=>[n.id,i+1]));
    let bosons=0,fermions=0,longitudinal=0,derivatives=0,fixed=0;
    for (const e of edges) {
      for (const r of [e.a,e.b]) {ports.add(G.key(r));ids.add(r.node);}
      const f=model.fields[G.leg(model,graph,e.a).field];
      if (f.kind==='fermion') fermions++;
      else {
        bosons++;
        if (f.kind==='vector'&&f.mass!=='0') longitudinal++;
      }
    }
    const loops=edges.length-ids.size+1,external=[],vertices=[],detail=[];
    for (const id of ids) {
      const node=G.nodeAt(graph,id),v=G.vertex(model,node);
      vertices.push(v);
      const inside=i=>ports.has(G.key({node:id,port:i}));
      v.legs.forEach(({field},i)=>{if(!inside(i)) external.push(field);});
      // Mass terms and terms differentiated only on fixed legs cannot increase
      // the large-momentum degree. Use a maximum, not a sum over tensor terms.
      let d=0,k=0;
      if (v.derivative==='scalar'||v.derivative==='photon') {
        d=2;k=Number(inside(0))+Number(inside(1));
      } else if (v.derivative==='fermion') {
        d=1;k=Number(inside(0)||inside(1));
      } else d=k=v.derivative||(['GGG','WWA','WWZ'].includes(v.id)?1:0);
      derivatives+=d;fixed+=d-k;
      if (d) detail.push({node:id,number:index.get(id),label:v.label,d,k});
    }
    const raw=4*loops-2*bosons-fermions+derivatives+2*longitudinal;
    const power=raw-fixed;
    let degree=power,combined=null,zero=false,cancel=false;
    const rules=[],sums=[],notes=[];
    const lower=(by,label,reason)=>{
      if (by>0) {rules.push({from:degree,to:degree-by,label,reason});degree-=by;}
    };
    const sumRule=(to,label,reason)=>{
      if (to<degree) {combined=to;sums.push({from:degree,to,label,reason});}
    };
    const num=id=>external.filter(x=>x===id).length;
    const photons=num('A'),gluons=num('G'),gravitons=num('grav');
    const gravity=vertices.some(v=>v.gravity);
    const pureGravity=gravity&&vertices.every(v=>v.legs.every(l=>l.field==='grav'));
    const pureYM=vertices.every(v=>['GGG','GGGG'].includes(v.id)||v.legs[2]?.field==='G'&&model.fields[v.legs[0].field].kind==='fermion');
    const em=vertices.every(v=>v.legs.length===3&&v.legs[2].field==='A'&&model.fields[v.legs[0].field].kind==='fermion');
    const ring=loops===1&&!bosons&&vertices.every(v=>v.legs.length===3&&
      v.legs[0].field===v.legs[1].field&&model.fields[v.legs[0].field].kind==='fermion'&&
      ['A','G','h','phi','grav'].includes(v.legs[2].field));
    const neutralRing=ring&&gluons===0;
    if (ring&&gluons===1) {
      zero=true;
      notes.push('色のトレース tr(Tᵃ) = 0 により、この閉じたクォーク線の寄与はゼロです。');
    }
    if (ring&&photons+gluons===2&&external.length===2&&(photons===2||gluons===2)) {
      lower(2,'Ward 恒等式','保存ベクトル電流の2点関数には横波のテンソル (q²g − q ⊗ q) が必要です。局所項に外部運動量が2個現れます。');
    }
    // In a symmetric regulator the leading homogeneous term of odd degree
    // integrates to zero under simultaneous reversal of all hard momenta.
    if (degree>0&&degree%2===1) {
      lower(1,'積分の反転対称性',external.length===2&&external.every(id=>model.fields[id].kind==='fermion')?
        'ループ運動量を一斉に反転すると、最高次の分子が奇関数になります。自己エネルギーには外部運動量または質量が残ります。':
        'ループ運動量の一斉反転に対し最高次の項が奇関数になるため、対称な積分で消えます。');
    }
    if ((neutralRing||em&&photons===external.length)&&photons%2===1) {
      const single=ring&&external.length===1;
      if (single) zero=true;
      else cancel=true;
      notes.push(single?'電荷共役対称性により、光子の1点関数はゼロです。':
        'Furry の定理により、電荷共役で逆向きに回るフェルミオン線の寄与を含めると相殺します。');
    }
    if (!cancel&&!zero) {
      if (photons>0&&(neutralRing&&!gravity||em&&photons===external.length)) {
        sumRule(power-photons,'Ward 恒等式','光子の挿入順序をすべて含むゲージ不変な和では、各光子は局所項に少なくとも1個の外部運動量を要求します。奇関数の条件と重複する分は引きません。');
      } else if (pureYM&&gluons===2&&external.length===2) {
        sumRule(power-2,'Slavnov–Taylor 恒等式','グルーオン自己エネルギーはゴーストなどを含む完全な和で横波になります。質量項は禁止されます。');
      } else if (ring&&gluons===2&&num('h')>0&&gluons+num('h')===external.length) {
        sumRule(power-2,'グルーオンの横波条件','クォークループの全順序を足した色一重項の振幅では、2つのグルーオンに対する横波条件が外部運動量を2個要求します。');
      }
    }
    if (longitudinal) notes.push(`ユニタリーゲージの W・Z ${longitudinal} 本は縦成分が高運動量で定数のため、1本につき +2 を含めました。完全な電弱振幅での相殺は未判定です。`);
    if (gravity) {
      if (pureGravity) {
        notes.push('Einstein 項の各頂点には微分が2個あります。4次元では D = 2 + 2L となります。一般座標不変性だけで外部重力子ごとに2を引くことはできません。');
        if (loops===1) notes.push('4次元・宇宙項なしの純粋 Einstein 重力では、ゴーストを含む完全な1ループの紫外発散は運動方程式と Gauss–Bonnet 項を除き、真空オンシェルで消えます。個々の図やオフシェル部分図には適用しません。');
        if (loops===2) notes.push('2ループでは曲率の3次の局所項が許され、1ループと同じ消失は仮定できません。');
      } else {
        notes.push('重力と物質を含む部分図です。微分が外線に作用する分は除外済みです。一般座標不変な局所項や接触図との相殺は、単一の図から決定できません。');
      }
    }
    return {loops,edges:edges.map(e=>e.id),nodes:[...ids],external,gravitons,bosons,fermions,longitudinal,
      detail,derivatives,fixed,raw,power,degree,combined,zero,cancel,rules,sums,notes,
      symmetryDrop:power-degree,sumDrop:combined===null?0:degree-combined};
  }

  // Every proper connected 1PI edge subset survives removing at least one
  // omitted edge and splitting at bridges. Memoization avoids duplicate counts.
  function analyze(model,graph) {
    const {blocks,bridges}=split(graph.edges);
    const result={blocks:[],bridges:bridges.map(e=>e.id),partial:false,vacuum:!G.available(graph).length};
    let todo=1800,budget=250;
    for (const edges of blocks) {
      const block=count(model,graph,edges);
      result.blocks.push(block);block.subgraphs=[];
      if (block.loops===1) continue;
      const queue=[edges],seen=new Set();
      outer: for (const set of queue) {
        for (const drop of set) {
          if (--todo<0||budget<=0) {result.partial=true;break outer;}
          for (const sub of split(set.filter(e=>e!==drop)).blocks) {
            const key=sub.map(e=>e.id).join(',');
            if (seen.has(key)) continue;
            seen.add(key);
            const info=count(model,graph,sub);
            block.subgraphs.push(info);
            if (info.loops>1) queue.push(sub);
            budget--;
          }
        }
      }
      block.subgraphs.sort((a,b)=>b.degree-a.degree||b.loops-a.loops);
      // Independent scalar bubbles sharing a non-derivative articulation
      // vertex have separate radial integrals. Never infer log^L from L alone.
      const parts=block.subgraphs.filter(s=>s.loops===1);
      if (!result.partial&&block.degree===0&&parts.length===block.loops&&
          parts.every(s=>s.degree===0&&!s.zero&&!s.derivatives)&&
          parts.reduce((k,s)=>k+s.edges.length,0)===edges.length&&
          new Set(parts.flatMap(s=>s.edges)).size===edges.length&&
          edges.every(e=>model.fields[G.leg(model,graph,e.a).field].kind==='scalar'))
        block.logPower=block.loops;
    }
    return result;
  }
  globalThis.FDUV={analyze};
})();
