'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const katex=require('../vendor/katex/katex.min');
for (const f of ['models','scalar','graph','engine','art','export','panels','enumerate','layout','search']) require('../'+f);
const G=FDGraph,E=FDEngine,L=FDAutoLayout,Gen=FDGenerate,P=FDPanels;
const phi3=['phi4','phi6'],phi4=['phi3','phi6'];
const many=(field,n)=>Array(n).fill(field).join(' ');
const factorial=n=>n<2?1n:BigInt(n)*factorial(n-1);
function setup(id,input,output,loops=0,{mode='scatter',disabled=[],noSelf=false,text,metric=1}={}) {
  const doc={...G.blank(id,text),metric,disabled},model=G.resolve(doc);
  const legs=(line,incoming)=>line?line.split(' ').map(x=>({field:x.replace('~',''),anti:x[0]==='~',incoming})):[];
  const request={states:legs(input,true).concat(legs(output,false)),loops,mode,noSelf};
  return {doc,model,request};
}
function run(id,a,b,l,opts={}) {
  const o=setup(id,a,b,l,opts);
  return {...o,...Gen.enumerate(o.model,o.request,{limit:opts.limit??100})};
}
const checkMath=tex=>katex.renderToString(tex,{throwOnError:true,strict:'error'});
const amplitude=(q,spec)=>E.calculate(q.model,L.diagram(q.model,q.request,spec));
test('labelled trees and photon rings agree with closed formulas well beyond safe integers',()=>{
  for(let n=3;n<=24;n++) {
    const r=run('scalar','phi phi',many('phi',n-2),0,{disabled:phi3,limit:3});
    const v=BigInt(n-2);
    assert.equal(r.count,factorial(2*n-4)/(2n**v*factorial(n-2)));
    assert.equal(r.samples.length,n===3?1:3);
    const s=run('scalar','phi phi',many('phi',n-2),0,{disabled:phi4,limit:0});
    const k=(n-2)/2;
    assert.equal(s.count,n%2?0n:factorial(3*k)/(factorial(k)*6n**BigInt(k)));
  }
  for(const n of [2,3,4,5,6,10,12,20,25]) {
    const q=run('qed','A',many('A',n-1),1,{limit:2});
    assert.equal(q.count,3n*factorial(n-1));
    assert.equal(q.samples.length,2);
    assert.equal(amplitude(q,q.samples[0]).uv.blocks[0].cancel,n%2===1);
  }
  assert.equal(run('qed','A A','A A',1,{disabled:['mmA','tautauA']}).count,6n);
  assert.equal(run('qed','e A','e A',0,{mode:'1pi'}).count,0n);
  assert.equal(run('qed','e ~e','m ~m',1,{limit:0}).count,7n);
  assert.equal(run('qed','e ~e','m ~m',2,{limit:0}).count,89n);
  assert.equal(run('qed','e ~e','m m',2).count,0n);
  assert.equal(run('qed','e A','m A',1).count,0n);
  assert.equal(run('qed','','',0).count,0n);
});
test('vacuum, self-energy, four-point and scalar interaction filters',()=>{
  const counts=(ls,a,b,opts)=>ls.map(l=>Number(run('scalar',a,b,l,{...opts,limit:0}).count));
  assert.deepEqual(counts([2,3,4,5],'','',{disabled:phi3,mode:'connected'}),[2,5,17,71]);
  assert.deepEqual(counts([2,3,4,5,6],'','',{disabled:phi4,mode:'connected'}),[1,2,4,10,28]);
  assert.deepEqual(counts([0,1,2,3],'phi phi','phi phi',{disabled:phi4,mode:'connected'}),[1,7,42,255]);
  assert.deepEqual(counts([0,1,2,3],'phi phi','phi phi',{disabled:phi4,mode:'1pi',noSelf:true}),[1,3,9,40]);
  assert.deepEqual(counts([0,1,2],'phi phi','phi phi',{disabled:phi4}),[1,3,12]);
  assert.deepEqual(counts([0,1,2],'phi','phi',{disabled:phi4,noSelf:true}),[0,0,1]);
  const text='fields: phi, chi\n-kappa/4 phi^2 chi^2';
  assert.equal(run('custom','phi phi','chi chi',0,{text}).count,1n);
  assert.equal(run('custom','phi phi','phi chi',1,{text}).count,0n);
  assert.equal(run('custom','phi phi','phi phi',1,{text}).count,3n);
});
test('crossing, Fermi signs, metric choice, graph restoration, channel names and numbering',()=>{
  const t=run('qed','e e','e e',0,{metric:-1});
  assert.deepEqual(t.samples.map(s=>amplitude(t,s).sign).sort(),[-1,1]);
  const q=run('scalar','phi phi','phi phi',1,{disabled:phi4,metric:-1});
  assert.deepEqual(q.samples.map(s=>L.caption(q.model,q.request,s)[0]).sort(),['s','t','u']);
  for (const [i,spec] of q.samples.entries()) {
    const doc=L.toDoc(q.doc,q.request,spec,i+1);
    assert.deepEqual(G.read(JSON.stringify(doc)),doc);
    assert.equal(doc.metric,-1);
    assert.deepEqual(L.statesOf(q.model,doc.graph),q.request.states);
    const r=amplitude(q,spec);
    assert.equal(r.symmetry,2);
    const eq=FDSearch.numbered(r,i+1);
    assert(eq.includes('i\\mathcal{M}_{'+(i+1)+'}'));
    assert.match(eq,/-i\\epsilon/);checkMath(eq);
    assert.match(FDSearch.exportItem(r,i+1,q.model,doc.graph),/\\Delta D_\{\\mathrm\{sym\}\}=0/);
  }
  for(const [id,a,b,count] of [['qed','e A','e A',2n],['sm','e ~e','m ~m',3n],['sm','e ~e','W ~W',4n],
    ['qcd','G G','G G',4n],['gravity','phi grav','phi grav',4n],['gravity','grav grav','grav grav',4n]]) {
    const p=run(id,a,b);assert.equal(p.count,count);
    for(const s of p.samples)assert.equal(amplitude(p,s).process,L.process(p.model,p.request.states));
  }
  const vac=run('scalar','','',2,{mode:'connected',disabled:phi4});
  const r=amplitude(vac,vac.samples[0]);assert.equal(r.symmetry,8);
  checkMath(FDSearch.numbered(r,1));checkMath(FDSearch.sumTex(vac.request,vac.count));
});
test('cutoff estimates separate fixed momenta, symmetry, cancellation and subdivergences',()=>{
  const get=id=>{const doc=G.example(id),r=E.calculate(G.resolve(doc),doc.graph);
    const tex=P.uvLatex(r.uv,doc.graph);checkMath(tex);
    return {...r.uv.blocks[0],tex};};
  const vp=get('vp-insert'),box=get('light'),gr=get('gr-box'),furry=get('furry');
  assert.deepEqual([vp.raw,vp.symmetryDrop,vp.degree,vp.sumDrop],[2,2,0,0]);
  assert.match(vp.tex,/i\\mathcal M&\\sim \\log\(\\Lambda\/\\mu\)/);
  assert.match(vp.tex,/\\Delta D_\{\\mathrm\{sym\}\}=-2/);
  assert.deepEqual([gr.raw,gr.fixed,gr.symmetryDrop,gr.degree],[4,4,0,0]);
  assert.deepEqual([box.degree,box.symmetryDrop,box.sumDrop,box.combined],[0,0,4,-4]);
  assert.match(box.tex,/UV,div/);assert.match(box.tex,/sym,tot\}\}=-4/);
  assert.equal(furry.cancel,true);assert.match(furry.tex,/Furry/);
  assert.equal(get('e-self').symmetryDrop,1);
  assert.match(get('sunset').tex,/\\sim \\Lambda\^\{2\}/);
  assert.match(get('double-bubble').tex,/\\log\^\{2\}/);
  assert.match(get('gr-loop').tex,/\\sim \\Lambda\^\{4\}/);
  assert.match(get('phi-box').tex,/UV,div/);
  assert.equal(get('sunset').subgraphs.length,3);
});

test('all 100 examples are recovered, and every distinct generated diagram is editable',()=>{
  const reuse=new Map();let count=0;
  for(const ex of G.examples) {
    const d=G.example(ex.id),m=G.resolve(d);
    const request={states:L.statesOf(m,d.graph),mode:'connected',loops:ex.loops};
    const key=JSON.stringify([request,d.modelId,d.disabled]);
    if(!reuse.has(key)) {
      const r=Gen.enumerate(m,request,{limit:4000});
      const signatures=new Set(r.samples.map(s=>Gen.canonical(s,m)));
      assert.equal(BigInt(signatures.size),r.count,ex.id);
      assert.equal(signatures.size,r.samples.length);
      count+=signatures.size;
      reuse.set(key,signatures);
      for(const spec of r.samples) {
        const graph=L.diagram(m,request,spec);
        G.check(m,graph);
        assert.deepEqual(L.statesOf(m,graph),request.states,ex.id);
        const data=E.calculate(m,graph);
        assert.deepEqual(data.errors,[],ex.id);
        assert.equal(data.loops,ex.loops,ex.id);
        assert.equal(data.process,ex.tex,ex.id);
        assert.equal(data.process,L.process(m,request.states),ex.id);
      }
    }
    assert(reuse.get(key).has(Gen.canonical(L.unpack(d.graph),m)),ex.id);
  }
  assert.equal(count,3032);
});

// Deliberately independent of the kernel decomposition and canonicalizer.
// Exhaust all small vertex multisets, attach external labels, pair remaining
// stubs and try every relabelling of the vertices. Directly cut each edge.
function* permutations(ids) {
  if (!ids.length) {yield [];return;}
  for(const id of ids)for(const rest of permutations(ids.filter(k=>k!==id)))yield [id,...rest];
}
function brute({model,request:{states,loops}}) {
  const out=new Map(),vertices=model.vertices;
  const external=states.map(s=>({field:s.field,flow:model.fields[s.field].antiTex?(s.incoming?-1:1)*(s.anti?-1:1):0}));
  function vertexSets(budget,min,vs) {
    if(budget===0){if(vs.length)attach(vs);return;}
    for(let i=min;i<vertices.length;i++) {
      const cost=vertices[i].legs.length-2;
      if(cost<=budget)vertexSets(budget-cost,i,vs.concat(vertices[i]));
    }
  }
  function attach(vs) {
    const ids=vs.map((_,i)=>i),relabel=[...permutations(ids)];
    const legs=vs.map(v=>v.legs.slice()),ends=[],edges=[];
    function eachMatch(field,flow,f) {
      for(const i of ids) {
        const j=legs[i].findIndex(l=>l.field===field&&l.flow===flow);
        if(j===-1)continue;
        const [l]=legs[i].splice(j,1);f(i);legs[i].splice(j,0,l);
      }
    }
    function assign(k) {
      if(k===external.length){pair();return;}
      const {field,flow}=external[k];
      eachMatch(field,flow,i=>{ends.push(i);assign(k+1);ends.pop();});
    }
    function pair() {
      const i=legs.findIndex(row=>row.length);
      if(i<0){accept();return;}
      const l=legs[i].pop();
      eachMatch(l.field,-l.flow,j=>{
        edges.push([i,j,l.field,l.flow]);pair();edges.pop();
      });
      legs[i].push(l);
    }
    function component(skip) {
      const reach=new Set([0]);
      for(const i of reach)for(const edge of edges) {
        if(edge===skip)continue;
        const [u,v]=edge;
        if(i===u)reach.add(v);
        if(i===v)reach.add(u);
      }
      return reach;
    }
    function accept() {
      if(component().size!==vs.length)return;
      let word;
      for(const p of relabel) {
        const v=[],e=[];
        ids.forEach(i=>{v[p[i]]=vs[i].id;});
        for(const [a,b,f,s] of edges) {
          const swap=s<0||!s&&p[a]>p[b];
          e.push(f+p[swap?b:a]+'-'+p[swap?a:b]);
        }
        const k=[v.join(','),ends.map(i=>p[i]).join(','),e.sort().join(',')].join('/');
        if(!word||word>k)word=k;
      }
      if(out.has(word))return;
      const entry={connected:true,scatter:true,'1pi':true,self:edges.some(([u,v])=>u===v)};
      for (const edge of edges) {
        const reach=component(edge);
        if(reach.size===vs.length)continue;
        entry['1pi']=false;
        const n=ends.filter(i=>reach.has(i)).length;
        if(n<2||ends.length-n<2)entry.scatter=false;
      }
      out.set(word,entry);
    }
    assign(0);
  }
  vertexSets(states.length+2*loops-2,0,[]);
  return [...out.values()];
}
test('counts agree with direct Wick pairings and deletion of each edge in all six filter combinations',()=>{
  const cases=[
    ['scalar','phi','phi',2],['scalar','phi phi','phi phi',1],['scalar','','',3],
    ['qed','A','A',2],['qed','e ~e','m ~m',1],['qed','e A','e A',1],['qed','','',3],
    ['yukawa','psi phi','psi phi',1],['yukawa','phi','phi',2],
    ['custom','phi chi','phi chi',1,{text:'fields: phi, chi\n-g/2 phi^2 chi -a/2 phi chi^2 -k/4 phi^2 chi^2'}]
  ];
  for(const args of cases) {
    const q=setup(...args),reference=brute(q);
    assert(reference.length>0);
    for(const mode of ['connected','scatter','1pi'])for(const noSelf of [false,true]) {
      const request={...q.request,mode,noSelf};
      const expected=reference.filter(d=>d[mode]&&(!noSelf||!d.self)).length;
      const result=Gen.enumerate(q.model,request,{limit:expected+1});
      assert.equal(result.count,BigInt(expected),args.slice(0,4).join('/')+' '+mode+' '+noSelf);
      assert.equal(new Set(result.samples.map(x=>Gen.canonical(x,q.model))).size,expected);
    }
  }
});
