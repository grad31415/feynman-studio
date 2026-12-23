'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const katex=require('../vendor/katex/katex.min');
for (const f of ['models','scalar','graph','engine','art','export','panels']) require('../'+f);
const G=FDGraph,E=FDEngine,M=FDModels;
const calculate=d=>E.calculate(G.resolve(d),d.graph);
const example=(id,s=1)=>calculate(G.example(id,s));
const block=id=>example(id).uv.blocks[0];
const math=s=>{
  assert(s&&!/@[LRPCSD]|undefined|NaN|\\htmlData/.test(s),s?.slice(0,155));
  katex.renderToString(s,{throwOnError:true,strict:'error'});
};
const ref=(n,i)=>({node:n.id,port:i});
const roundtrip=d=>assert.deepEqual(G.read(JSON.stringify(d)),d);

test('100 distinct diagrams in both signatures have well-formed labels, spinor chains, tensors, TeX and UV output',()=>{
  assert.equal(G.examples.length,100);
  assert.equal(new Set(G.examples.map(x=>x.id)).size,100);
  assert.equal(G.examples.filter(x=>x.group==='重力').length,16);
  assert.deepEqual([0,1,2].map(n=>G.examples.filter(x=>x.loops===n).length),[79,19,2]);
  const unique=new Set();
  for (const ex of G.examples) {
    const reference=example(ex.id);
    assert.equal(reference.process,ex.tex,ex.id);
    // External spinors share the same notation across flavours.
    const key=reference.process+'|'+reference.equation;
    assert(!unique.has(key),ex.id+' duplicates the same process and amplitude');
    unique.add(key);
    for (const s of [1,-1]) {
      const d=G.example(ex.id,s),r=calculate(d),model=G.resolve(d);
      roundtrip(d);
      assert.deepEqual(r.errors,[],ex.id);
      assert.deepEqual(r.uv,reference.uv);
      assert.deepEqual(r.momenta,reference.momenta);
      if(r.latex.startsWith('\\begin{aligned}')) {
        const rows=r.latex.split('\n').slice(1,-1).map(s=>s.replace(/^\s*&/,'').replace(/ \\\\$/,''));
        const count=rows.length-r.definitions.length;
        assert.deepEqual(rows.slice(count),r.definitions);
        const flat=s=>s.replace(/\\qquad(?:\\quad)?\{\}(?:\\times )?|\\,|\s/g,'');
        assert.equal(flat(rows.slice(0,count).join('')),flat(r.equation),ex.id+' line break lost a factor');
      }
      assert.equal(r.sign,reference.sign);
      assert.equal(r.symmetry,reference.symmetry);
      assert.equal(r.loops,ex.loops);
      assert.equal(r.uv.blocks.reduce((k,b)=>k+b.loops,0),r.loops);
      assert.equal(r.uv.partial,false);
      if (r.loops) math(FDPanels.uvLatex(r.uv));
      for(const p of [r.latex,r.equation,r.process,...r.definitions]) math(p);
      for (const f of r.factors) {
        math(f.latex);
        if(f.kind==='propagator') assert(f.latex.includes(s===1?'+i\\epsilon':'-i\\epsilon'),f.latex);
      }
      const tikz=FDExport.tikz(model,d.graph,{arrows:true,internal:true,colors:true});
      const svg=FDArt.svg(model,d.graph,{arrows:true,internal:true});
      assert(!/undefined|NaN/.test(tikz+svg));
      assert.equal(tikz.match(/\\fill \(v\d+\)/g).length,d.graph.nodes.length);
    }
  }
});
test('Vertices and propagators use the selected mostly-minus / mostly-plus convention. Legacy files use mostly minus.',()=>{
  const old=G.example('ann');delete old.metric;delete old.exampleId;
  assert.equal(G.read(JSON.stringify(old)).metric,1);
  for(const value of [null,0,2,'+','__proto__']) assert.throws(()=>G.read(JSON.stringify({...old,metric:value})));
  for(const base of M.models) for(const s of [1,-1]) {
    const model=M.forMetric(base,s);
    for(const v of model.vertices) {
      math(v.term);math(M.displayRule(v));
      const g=G.empty();G.insert(model,g,v.id,0,0);math(E.calculate(model,g).latex);
    }
    for(const f of G.freeFields(model)) {
      const rule=E.lineRule(model,f);
      math(rule);
      assert(rule.includes(s===1?'+i\\epsilon':'-i\\epsilon'));
      const field=model.fields[f];
      if(field.mass!=='0') assert(rule.includes('q^2'+(s===1?'-':'+')+field.mass+'^2'),rule);
      if(field.kind==='vector') assert(rule.includes('g_{\\mu \\nu}'+(s===1?'-':'+')+'\\frac'));
      if(field.kind==='fermion'||field.kind==='scalar'||field.kind==='graviton')
        assert(rule.startsWith('\\frac{'+(s===1?'':'-')+'i'),rule);
      else assert(rule.startsWith('\\frac{-i'),rule);
    }
  }
  const rule=(name,s)=>G.resolve(G.example('ann',s)).vertices.find(v=>v.id===name).rule;
  for (const id of ['eeA','eeZ','hWW','hhZZ','uuG','neeW']) assert.equal(rule(id,-1).replace(/^-/,'') ,rule(id,1).replace(/^-/,''));
  assert.equal(rule('eeA',1),'-i e\\gamma^{@L2}');assert.equal(rule('eeA',-1),'i e\\gamma^{@L2}');
  assert(rule('hWW',-1).startsWith('-'));
  for (const id of ['WWA','GGG','WWZZ','GGGG','hhhh','eeh']) assert.equal(rule(id,1),rule(id,-1));
  assert.equal(example('gr-newton',-1).factors[0].latex.includes('p_{1}\\cdot (-p_{3})-m_\\phi^2'),true);
});
test('Power counting distinguishes individual graphs, symmetry constraints and full gauge-invariant sums',()=>{
  assert.deepEqual(example('ann').uv.blocks,[]);
  const cases=[
    ['bubble',0,0,0],['tadpole',2,2,2],['phi-box',-4,-4,-4],['e-self',1,1,0],['vp',2,2,0],
    ['vp-insert',2,2,0],['vertex-qed',0,0,0],['light',0,0,0,-4],['gg-quark',2,2,0],['gg-loop',2,2,2,0],
    ['h-aa',1,1,0,-1],['gg-h',1,1,0,-1],['gr-loop',4,4,4],['gr-scalar-loop',4,4,4],
    ['gr-box',4,0,0],['gr-bubble',4,0,0],['gr-triangle',4,0,0]
  ];
  for(const [id,raw,power,degree,combined=null] of cases) {
    const b=block(id);
    assert.deepEqual([b.raw,b.power,b.degree,b.combined],[raw,power,degree,combined],id);
  }
  assert(block('furry').cancel);assert.equal(block('furry').zero,false);
  assert.equal(example('vp-insert').uv.bridges.length,2);
  assert.equal(block('vp-insert').edges.length,2);
  assert.equal(block('sunset').degree,2);
  assert.deepEqual(block('sunset').subgraphs.map(s=>s.degree),[0,0,0]);
  assert.equal(new Set(block('sunset').subgraphs.map(s=>s.edges.join())).size,3);
  assert.deepEqual(block('double-bubble').subgraphs.map(s=>s.degree),[0,0]);
  const d=G.blank('sm'),g=d.graph,m=G.resolve(d),v=G.insert(m,g,'WWAA',0,0);
  G.connect(m,g,ref(v,0),ref(v,1));
  const w=calculate(d).uv.blocks[0];
  assert.equal(w.longitudinal,1);assert.equal(w.degree,4);
  const a=G.blank('qcd'),q=G.resolve(a),qq=G.insert(q,a.graph,'uuG',0,0);
  G.connect(q,a.graph,ref(qq,0),ref(qq,1));
  assert(calculate(a).uv.blocks[0].zero);
});
test('Free propagators can be saved, attached in either order or removed, and never count as extra vertices',()=>{
  for(const base of M.models) for(const field of G.freeFields(base)) for(const first of [0,1]) {
    const d=G.blank(base.id),g=d.graph,w=G.insertWire(base,g,field,0,0);
    roundtrip(d);
    assert.equal(E.lineRule(base,field),calculate(d).latex);
    assert(!/undefined|NaN/.test(FDExport.tikz(base,g)+FDArt.svg(base,g)));
    let canFinish=true;
    for(const port of [first,1-first]) {
      const r=ref(w,port);
      const v=base.vertices.find(v=>v.legs.some(l=>!G.match(G.leg(base,g,r),l)));
      if(!v) {canFinish=false;break;}
      G.attach(base,g,v.id,r);
      roundtrip(d);
      if(port===first) {
        assert.equal(g.wires.length,1);assert.equal(g.edges.length,0);
        assert.equal(calculate(d).latex,'');assert.equal(calculate(d).errors.length,1);
      }
    }
    assert(canFinish,field);
    assert(!g.wires);assert.equal(g.nodes.length,2);assert.equal(g.edges.length,1);
    const result=calculate(d);
    assert.deepEqual(result.errors,[]);assert.equal(result.factors.filter(f=>f.kind==='propagator').length,1);
    assert.equal(result.loops,0);assert.equal(result.uv.blocks.length,0);
  }
});
test('Draft lines validate the field, charge orientation and occupied ports. Editing the Lagrangian preserves valid attachments.',()=>{
  const d=G.blank('sm'),g=d.graph,m=G.resolve(d);
  const a=G.insert(m,g,'eeA',-140,0),b=G.insert(m,g,'mmA',140,0,true);
  assert.throws(()=>G.insertWire(m,g,'G',0,0,ref(a,2)));
  const w=G.insertWire(m,g,'A',0,0,ref(a,2));roundtrip(d);
  assert.throws(()=>G.connect(m,g,ref(a,2),ref(b,2)));
  assert.throws(()=>G.connect(m,g,ref(w,1),ref(b,1)));
  assert.throws(()=>G.connect(m,g,ref(w,0),ref(w,1)));
  for(const corrupt of [w=>w.anchor.port=0,w=>w.port=3,w=>w.field='bad',w=>w.ends=[{}],w=>w.ends[0].y=NaN,w=>w.id='v1']) {
    const bad=structuredClone(d);corrupt(bad.graph.wires[0]);assert.throws(()=>G.read(JSON.stringify(bad)));
  }
  const modified=G.changeModel(d,'sm',['eeA']).doc;
  assert(!modified.graph.wires[0].anchor);roundtrip(modified);
  assert(!G.changeModel(d,'scalar').doc.graph.wires);
  G.connect(m,g,ref(w,1),ref(b,2));roundtrip(d);
  assert.equal(calculate(d).latex,example('ann').latex);
  const u=G.blank('custom','fields: phi, chi\n-y/2 phi chi^2'),um=G.resolve(u),n=G.insert(um,u.graph,um.vertices[0].id,0,0);
  G.insertWire(um,u.graph,'phi',0,0,ref(n,0));
  const moved=G.changeModel(u,'custom',[],'fields: chi, phi\n-z/2 chi^2 phi').doc;
  assert.equal(moved.graph.wires[0].anchor.port,2);roundtrip(moved);
});
test('Two UV blocks joined by a bridge are counted separately and self-loops survive decomposition',()=>{
  const d=G.blank('scalar'),m=G.resolve(d),g=d.graph;
  const [a,b]=[-1,1].map(x=>G.insert(m,g,'phi4',155*x,0));
  for (const v of [a,b]) G.connect(m,g,ref(v,0),ref(v,1));
  G.connect(m,g,ref(a,2),ref(b,2));
  const {uv}=calculate(d);
  assert.deepEqual(uv.blocks.map(b=>b.degree),[2,2]);assert.equal(uv.bridges.length,1);
  const big=G.empty();
  const chain=Array.from({length:13},(_,i)=>G.insert(m,big,'phi4',85*i,0));
  for(let i=0;i<chain.length-1;i++) {
    for(let k=0;k<2;k++) G.connect(m,big,ref(chain[i],k+2),ref(chain[i+1],k));
  }
  const large=FDUV.analyze(m,big);
  assert.equal(large.blocks[0].loops,12);assert.equal(large.blocks[0].degree,0);
  assert(large.blocks[0].subgraphs.length>30);
});
