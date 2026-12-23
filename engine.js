(() => {
  'use strict';
  const G=globalThis.FDGraph;
  const T=String.raw;
  const p=n=>`p_{${n}}`, ell=n=>`\\ell_{${n}}`;
  // Momentum codes are positive for external momenta and negative for loop variables.
  const single=(code,sign=1)=>new Map([[code,sign]]);
  function add(a,b,sign=1) {
    const r=new Map(a);
    for (const [i,c] of b) {
      const k=(r.get(i)||0)+sign*c;
      if (k) r.set(i,k);
      else r.delete(i);
    }
    return r;
  }
  const negate=a=>add(new Map(),a,-1);
  function expr(vec,slash=false) {
    return [...vec].sort(([a],[b])=>a-b).map(([i,c],j)=>
      (c<0?'-':j?'+':'')+(Math.abs(c)===1?'':Math.abs(c))+(slash?'\\not\\!':'')+(i>0?p(i):ell(-i))).join('')||'0';
  }
  // Build a spanning tree and solve from the leaves. Chords carry independent
  // integration variables, including the case of an edge joining a node to itself.
  function route(graph,states) {
    const adj=new Map(graph.nodes.map(n=>[n.id,[]]));
    for (const e of graph.edges) {
      adj.get(e.a.node).push([e,e.b.node]);adj.get(e.b.node).push([e,e.a.node]);
    }
    const root=graph.nodes[0].id;
    const parent=new Map([[root,null]]),order=[root],tree=new Set();
    for (const id of order) for (const [edge,other] of adj.get(id)) {
      if (!parent.has(other)) {
        order.push(other);parent.set(other,[edge,id]);tree.add(edge.id);
      }
    }
    if (order.length!==graph.nodes.length) return null;
    const balance=new Map(order.map(id=>[id,new Map()]));
    let total=new Map();
    for (const s of states) {
      const m=single(s.number,s.incoming?1:-1);
      balance.set(s.node,add(balance.get(s.node),m));
      total=add(total,m);
    }
    const momenta=new Map();
    let loops=0;
    for (const e of graph.edges) if (!tree.has(e.id)) {
      const q=single(-++loops);
      momenta.set(e.id,q);
      balance.set(e.a.node,add(balance.get(e.a.node),q,-1));
      balance.set(e.b.node,add(balance.get(e.b.node),q));
    }
    const cost=m=>[...m].reduce((acc,[i,c])=>acc+Math.abs(c)*(1000+Math.max(i,0)),0);
    for (const child of order.slice(1).reverse()) {
      const [e,up]=parent.get(child),m=balance.get(child);
      balance.set(up,add(balance.get(up),m));
      // Choose between equivalent expressions using overall momentum conservation.
      const best=[m,add(m,total),add(m,total,-1)].sort((a,b)=>cost(a)-cost(b))[0];
      momenta.set(e.id,child===e.a.node?best:negate(best));
    }
    return {momenta,loops};
  }

  // Symmetry factor for fixed, individually labelled external legs. Repeated
  // oriented lines and repeated unoriented lines form different classes.
  function symmetryFactor(model,graph,states) {
    if (graph.edges.length<graph.nodes.length) return 1;
    const fixed=new Set(states.map(s=>s.node)),ids=graph.nodes.map(n=>n.id);
    const count=new Map(),links=new Map(ids.map(id=>[id,new Map()]));
    let factor=1;
    const record=(a,b,k)=>{
      const m=links.get(a); m.set(b,[...(m.get(b)||[]),k].sort());
    };
    for (const e of graph.edges) {
      const a=e.a.node,b=e.b.node,l=G.leg(model,graph,e.a);
      const [x,y]=l.flow?(l.flow>0?[a,b]:[b,a]):[a,b].sort();
      const key=[x,y,l.field].join(':');
      count.set(key,(count.get(key)||0)+1);
      factor*=count.get(key);
      if (x===y&&!l.flow) factor*=2;
      record(a,b,l.field+'/'+l.flow);record(b,a,l.field+'/'+(-l.flow));
    }
    if (!Number.isSafeInteger(factor)) return null;
    const signature=(a,b)=>(links.get(a).get(b)||[]).join(',');
    const choices=new Map(graph.nodes.map(a=>[a.id,fixed.has(a.id)?[a.id]:
      graph.nodes.filter(b=>!fixed.has(b.id)&&a.type===b.type&&signature(a.id,a.id)===signature(b.id,b.id)).map(b=>b.id)]));
    const order=[],pending=new Set(ids);
    // Explore mapped neighbours first to reduce the branching factor.
    while (pending.size) {
      const rank=x=>choices.get(x).length-100*order.filter(y=>links.get(x).has(y)).length;
      const id=[...pending].sort((a,b)=>rank(a)-rank(b))[0];order.push(id);pending.delete(id);
    }
    let permutations=0,visits=0;
    const mapping=new Map(),taken=new Set();
    function visit(depth) {
      if (depth===order.length) {permutations++;return;}
      const a=order[depth];
      for (const b of choices.get(a)) {
        if (++visits>100000) return;
        if (taken.has(b)) continue;
        let ok=true;
        for (const [x,y] of mapping) if (signature(a,x)!==signature(b,y)) {ok=false;break;}
        if (!ok) continue;
        mapping.set(a,b);taken.add(b);visit(depth+1);
        mapping.delete(a);taken.delete(b);
      }
    }
    visit(0);
    return visits>100000||!Number.isSafeInteger(permutations*factor)?null:permutations*factor;
  }
  function denominator(q,mass,sign) {
    const k=expr(q).startsWith('-')?negate(q):q;
    const s=k.size>1?'('+expr(k)+')':expr(k);
    return s+'^2'+(mass==='0'?'':(sign===1?'-':'+')+mass+'^2')+(sign===1?'+':'-')+'i\\epsilon';
  }
  function propagator(a,b,q,sign=1) {
    const {kind,mass,color}=a.field;
    const delta=color?(kind==='gluon'?`\\delta^{${a.C} ${b.C}}`:`\\delta_{${a.C} ${b.C}}`):'';
    let top=sign===1?'i':'-i';
    if (kind==='fermion') {
      const arrow=a.flow===1?q:negate(q);
      top+=delta+'\\big('+expr(arrow,true)+(mass==='0'?'':'+'+mass)+'\\big)';
    } else if (kind==='graviton') {
      const g=(i,j)=>`g_{${i} ${j}}`;
      top+=T`\big[${g(a.L,b.L)}${g(a.R,b.R)}+${g(a.L,b.R)}${g(a.R,b.L)}-${g(a.L,a.R)}${g(b.L,b.R)}\big]`;
      return T`\frac{${top}}{2\big[${denominator(q,mass,sign)}\big]}`;
    } else if (kind!=='scalar') {
      const metric=`g_{${a.L} ${b.L}}`;
      top='-i'+delta;
      if (mass==='0') top+=metric;
      else {
        const k=expr(q).startsWith('-')?expr(negate(q)):expr(q);
        top+=T`\big[${metric}${sign===1?'-':'+'}\frac{(${k})_{${a.L}}(${k})_{${b.L}}}{${mass}^2}\big]`;
      }
    }
    return T`\frac{${top}}{${denominator(q,mass,sign)}}`;
  }
  function lineRule(model,fieldId) {
    const field=model.fields[fieldId],adjoint=field.kind==='gluon',h=field.kind==='graviton';
    const a={field,flow:1,L:'\\mu',R:'\\nu',C:adjoint?'a':'i'};
    const b={field,L:h?'\\rho':'\\nu',R:'\\sigma',C:adjoint?'b':'j'};
    return propagator(a,b,single(1),model.metric).replaceAll('p_{1}','q');
  }
  function external(s) {
    const arg='('+p(s.number)+')';
    if (s.field.kind==='scalar') return '1';
    if (s.field.kind==='fermion') {
      const name=s.flow===1?(s.incoming?'\\bar v':'\\bar u'):(s.incoming?'u':'v');
      return name+arg;
    }
    return T`\varepsilon_{${s.L}${s.R?' '+s.R:''}}${s.incoming?'':'^{*}'}${arg}`;
  }
  const lorentz=['\\mu','\\nu','\\rho','\\sigma','\\alpha','\\beta','\\lambda','\\tau','\\xi','\\zeta'];
  function prepare(model,graph) {
    const ports=new Map(),states=[],pairs=new Map(),byNode=new Map(),rules=new Map();
    let li=0,ci=0,ai=0;
    for (const e of graph.edges) {
      pairs.set(G.key(e.a),{edge:e,other:e.b,sign:-1});
      pairs.set(G.key(e.b),{edge:e,other:e.a,sign:1});
    }
    for (const n of graph.nodes) {
      const v=G.vertex(model,n);
      const list=v.legs.map((leg,port)=>{
        const ref={node:n.id,port},key=G.key(ref),pair=pairs.get(key);
        const field=model.fields[leg.field],e=n.ends[port];
        const slot={...ref,...leg,field,pair,key};
        if (!['fermion','scalar'].includes(field.kind)) slot.L=lorentz[li++]||`\\mu_{${li}}`;
        if (field.kind==='graviton') slot.R=lorentz[li++]||`\\mu_{${li}}`;
        if (field.color) slot.C=field.kind==='gluon'?`a_{${++ai}}`:`i_{${++ci}}`;
        if (!pair) {
          Object.assign(slot,G.particle(field,leg,e),{incoming:e.incoming,number:e.number});
          states.push(slot);
        }
        ports.set(key,slot);
        return slot;
      });
      byNode.set(n.id,list);
    }
    states.sort((a,b)=>a.number-b.number);
    const routing=route(graph,states);
    const res={ports,states,byNode,rules,routing};
    if (!routing) return res;
    for (const s of ports.values()) {
      if (s.pair) {
        const q=routing.momenta.get(s.pair.edge.id);
        s.momentum=s.pair.sign===1?q:negate(q);
      } else s.momentum=single(s.number,s.incoming?1:-1);
    }
    graph.nodes.forEach((n,i)=>{
      const list=byNode.get(n.id);
      const rule=G.vertex(model,n).rule
        .replace(/@L(\d)/g,(_,j)=>list[j].L).replace(/@C(\d)/g,(_,j)=>list[j].C)
        .replace(/@([PS])(\d)-@\1(\d)/g,(_,type,a,b)=>expr(add(list[a].momentum,list[b].momentum,-1),type==='S'))
        .replace(/@R(\d)/g,(_,j)=>list[j].R).replace(/@S(\d)/g,(_,j)=>`(${expr(list[j].momentum,true)})`)
        .replace(/@P(\d)/g,(_,j)=>{
          const m=list[j].momentum;
          return m.size>1||expr(m).startsWith('-')?'('+expr(m)+')':expr(m);
        }).replace(/@D/g,`r_{${i+1}}`);
      rules.set(n.id,rule);
    });
    return res;
  }

  // Keep the plain expression for analysis. In a copied long expression, put
  // breaks between complete factors or between summands inside explicit \big
  // delimiters. No break may bisect an argument, a fraction or a momentum sum.
  function vertexRows(s) {
    const open=s.indexOf('\\big['),close=s.lastIndexOf('\\big]');
    if (s.length<=135||open<0||close<=open) return [s];
    const rows=[];let depth=0,start=0;
    for (let i=open+5;i<close;i++) {
      if ('({['.includes(s[i])) depth++;
      if (')}]'.includes(s[i])) depth--;
      if (!depth&&(s[i]==='+'||s[i]==='-')&&i>open+5) {
        rows.push(s.slice(start,i));start=i;
      }
    }
    rows.push(s.slice(start));return rows;
  }
  function printEquation(result) {
    if (result.equation.length<=193&&!result.definitions.length) return result.equation;
    const rows=[],next=T`\qquad{}\times `;
    let line=result.lhs+' = '+result.prefactor,used=false;
    const push=()=>{rows.push(line);line='';};
    for (const block of result.blocks) {
      const items=[];
      let left='';
      // Parentheses around a vertex travel with the vertex. The spinor chain
      // itself uses size-fixed delimiters, so a product can span several rows.
      for (const x of block) {
        if (typeof x==='string') {
          if (x===')'||x==='\\big]') items.at(-1).text+=' '+x;
          else left+=x+' ';
        } else {
          items.push({kind:x.kind,text:left+x.latex});left='';
        }
      }
      for (const [i,item] of items.entries()) {
        const parts=item.kind==='vertex'?vertexRows(item.text):[item.text];
        if (used&&(parts.length>1||line.length+item.text.length>160)) {
          push();line=next;
        }
        line+=(used&&line!==next&&i===0?'\\, ':' ')+parts[0];used=true;
        for (const part of parts.slice(1)) {
          push();line='\\qquad\\quad{}'+part;
        }
      }
    }
    push();
    const lines=[...rows,...result.definitions];
    return lines.length===1?result.equation:'\\begin{aligned}\n  &'+lines.join(' \\\\\n  &')+'\n\\end{aligned}';
  }
  function calculate(model,graph,{uv=true}={}) {
    const result={errors:[],warnings:[],loops:0,states:[],factors:[],momenta:{},blocks:[],latex:'',tagged:'',sign:1,
      conservation:'',process:'',symmetry:null,fermionLoops:0};
    if (graph.wires?.length) {
      if (graph.nodes.length||graph.wires.length!==1) {
        result.errors.push('組み立て中の伝播関数があります。丸い端点を頂点の脚につなぐと、図全体を計算します。');
      } else {
        result.preview=true;
        result.latex=result.tagged=lineRule(model,graph.wires[0].field);
        result.taggedLines=[result.latex];result.lhs='';result.prefactor='';
      }
      return result;
    }
    if (!graph.nodes?.length) return result;
    try {G.check(model,graph);} catch(e) {result.errors.push(e.message);return result;}
    const {ports,states,byNode,rules,routing}=prepare(model,graph);
    result.states=states;
    const incoming=states.filter(s=>s.incoming),outgoing=states.filter(s=>!s.incoming);
    const names=list=>list.map(s=>s.tex).join('\\,')||'\\varnothing';
    const sum=list=>list.map(s=>p(s.number)).join('+')||'0';
    result.process=names(incoming)+'\\to '+names(outgoing);
    if (!routing) {
      result.errors.push('未接続の頂点があります。同じ粒子の端点をつなぐと振幅が表示されます。');
      return result;
    }
    const charge=list=>list.reduce((c,s)=>c+(s.anti?-1:1)*s.field.charge,0);
    if (Math.abs(charge(incoming)-charge(outgoing))>1e-7) {
      result.errors.push('電荷が保存されていません。');return result;
    }
    result.conservation=sum(incoming)+'='+sum(outgoing);
    const {momenta,loops}=routing;
    result.loops=loops;
    if(uv)result.uv=globalThis.FDUV.analyze(model,graph);
    for (const [id,m] of momenta) result.momenta[id]=expr(m);
    if (!states.length) result.warnings.push('真空図の形式的な寄与です。全体の時空体積を省略しています。');
    else if (!incoming.length||!outgoing.length) result.warnings.push('入射または出射がありません。外線を選んで向きを変更できます。');
    if (loops) result.warnings.push('未評価のループ積分です。正則化・繰り込み、他の図やゴーストの寄与は含みません。');
    if (states.length===2) result.warnings.push('外線を切断した2点関数の因子と外部波動関数を表示しています。');
    const symmetry=symmetryFactor(model,graph,states);
    result.symmetry=symmetry;
    if (symmetry===null) {
      result.errors.push('この図の対称因子の計算量が上限を超えました。');return result;
    }
    const factor=(kind,id,latex,extra={})=>{
      const f={kind,id,key:kind+'-'+id,latex,...extra};result.factors.push(f);return f;
    };
    const nodes=new Map(),edges=new Map(),waves=new Map();
    for (const n of graph.nodes) nodes.set(n.id,factor('vertex',n.id,rules.get(n.id),{title:G.vertex(model,n).label}));
    for (const e of graph.edges) {
      const a=ports.get(G.key(e.a)),b=ports.get(G.key(e.b));
      edges.set(e.id,factor('propagator',e.id,propagator(a,b,momenta.get(e.id),model.metric),{title:a.field.name,momentum:expr(momenta.get(e.id))}));
    }
    for (const s of states) waves.set(s.number,factor('wave',s.number,external(s),{title:s.label,incoming:s.incoming,color:s.C}));
    const visited=new Set(),order=[],chains=[];
    // A matrix product starts at a barred external spinor and follows each
    // continuous arrow backwards. Its unbarred endpoint fixes the permutation.
    function chain(start,closed) {
      const items=[closed?'\\operatorname{tr}_{D}\\big[':'\\big['];
      if (!closed) items.push(waves.get(start.number));
      let cur=start;
      while (!visited.has(cur.node)) {
        visited.add(cur.node);
        items.push('(',nodes.get(cur.node),')');
        const next=byNode.get(cur.node).find(s=>s.field.kind==='fermion'&&s.flow===-1);
        if (!next.pair) {
          items.push(waves.get(next.number));
          order.push(next.number);
          break;
        }
        items.push(edges.get(next.pair.edge.id));
        cur=ports.get(G.key(next.pair.other));
      }
      items.push('\\big]');
      chains.push(items);
    }
    for (const s of states) if (s.field.kind==='fermion'&&s.flow===1) chain(s,false);
    for (const slot of ports.values()) if (slot.field.kind==='fermion'&&slot.flow===1&&!visited.has(slot.node)) {
      result.fermionLoops++;
      chain(slot,true);
    }
    let parity=result.fermionLoops;
    order.forEach((x,i)=>{for (const y of order.slice(i+1)) if (x>y) parity++;});
    result.sign=parity%2?-1:1;
    const blocks=result.blocks;
    let prefix=(result.sign===1?'':'-')+(symmetry>1?`\\frac{1}{${symmetry}}`:'');
    for (let i=1;i<=loops;i++) prefix+=T`\int\!\frac{\mathrm{d}^4${ell(i)}}{(2\pi)^4}`;
    result.prefactor=prefix;
    if (chains.length) blocks.push(chains.shift());
    for (const e of graph.edges) if (ports.get(G.key(e.a)).field.kind!=='fermion') blocks.push([edges.get(e.id)]);
    for (const n of graph.nodes) if (!visited.has(n.id)) {
      const surrounded=graph.nodes.length>1;
      blocks.push(surrounded?['(',nodes.get(n.id),')']:[nodes.get(n.id)]);
    }
    blocks.push(...chains);
    for (const s of states) if (!['fermion','scalar'].includes(s.field.kind)) blocks.push([waves.get(s.number)]);
    result.lhs=states.length?'i\\mathcal{M}':'\\mathcal{A}_{\\mathrm{vac}}';
    const render=(b,mark)=>b.map(x=>typeof x==='string'?x:(mark?T`\htmlData{part=${x.key}}{${x.latex}}`:x.latex)).join(' ');
    const formula=mark=>result.lhs+' = '+prefix+' '+blocks.map(b=>render(b,mark)).join('\\, ');
    result.definitions=globalThis.FDModels.definitions(graph.nodes.map(n=>G.vertex(model,n)),model.metric||1);
    result.equation=formula(false);
    result.latex=printEquation(result);
    result.tagged=formula(true);
    result.lines=blocks.map(b=>render(b,false));
    result.taggedLines=blocks.map(b=>render(b,true));
    return result;
  }
  if (typeof module==='object'&&module.exports) require('./uv.js');
  globalThis.FDEngine={calculate,route,symmetryFactor,expr,lineRule};
})();
