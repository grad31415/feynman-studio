(()=>{
  'use strict';
  const registry = globalThis.FDModels;
  const empty=()=>({nodes:[],edges:[]});
  function resolve(doc,unfiltered=false) {
    const base=doc.modelId==='custom'?registry.parseScalar(doc.text):registry.models.find(m=>m.id===doc.modelId);
    if (!base) throw Error('この理論モデルは読み込めません。');
    const model=registry.forMetric(base,doc.metric);
    if (unfiltered||!doc.disabled?.length) return model;
    return {...model,vertices:model.vertices.filter(v=>!doc.disabled.includes(v.id))};
  }
  function blank(modelId='sm',text=registry.defaultText) {
    return {version:1,title:'無題のダイアグラム',modelId,metric:1,text,disabled:[],graph:empty()};
  }
  const key=({node,port})=>node+':'+port;
  const occupied=graph=>new Set(graph.edges.flatMap(e=>[key(e.a),key(e.b)]));
  const nodeAt=(graph,id)=>graph.nodes.find(n=>n.id===id);
  const vertex=(model,node)=>model.vertices.find(v=>v.id===node.type);
  const leg=(model,graph,ref)=>wireAt(graph,ref.node)?wireLeg(model,wireAt(graph,ref.node),ref.port):vertex(model,nodeAt(graph,ref.node)).legs[ref.port];
  const end=(graph,ref)=>(wireAt(graph,ref.node)||nodeAt(graph,ref.node)).ends[ref.port];
  const same=(a,b)=>a.node===b.node&&a.port===b.port;
  function available(graph) {
    const hidden=occupied(graph);
    return graph.nodes.flatMap(n=>n.ends.map((_,i)=>({node:n.id,port:i}))).filter(r=>!hidden.has(key(r)));
  }
  function particle(field,leg,point) {
    const anti=leg.flow===(point.incoming?1:-1);
    return {anti,tex:anti&&field.antiTex?field.antiTex:field.tex,label:anti&&field.antiLabel?field.antiLabel:field.label};
  }
  function match(a,b) {
    if (a.field!==b.field) return '粒子の種類が異なります。同じ場の端点を選んでください。';
    if (a.flow+b.flow!==0) return '矢印が同じ向きです。矢印が連続する端点を選んでください。';
    return '';
  }
  function renumber(graph,sort=false) {
    const free=available(graph).map(r=>end(graph,r));
    free.sort((a,b)=>Number(b.incoming)-Number(a.incoming)||
      (!sort&&((a.number||Infinity)-(b.number||Infinity)))||a.y-b.y||a.x-b.x);
    free.forEach((e,i)=>e.number=i+1);
    const hidden=occupied(graph);
    graph.nodes.forEach(n=>n.ends.forEach((e,i)=>{if(hidden.has(key({node:n.id,port:i}))) e.number=0;}));
  }
  const next=(items,prefix)=>{
    let i=1;
    while (items.some(n=>n.id===prefix+i)) i++;
    return prefix+i;
  };

  // Unfinished propagators are editor objects, never additional two-point
  // interaction vertices. The second attachment produces one ordinary edge.
  const wireAt=(graph,id)=>graph.wires?.find(w=>w.id===id);
  const freeFields=model=>[...new Set(model.vertices.flatMap(v=>v.legs.map(l=>l.field)))];
  const wireLeg=(model,w,i)=>({field:w.field,flow:model.fields[w.field].antiTex?(i?1:-1):0});
  const wirePoint=(graph,w,i)=>w.anchor&&w.port===i?nodeAt(graph,w.anchor.node):w.ends[i];
  function visible(graph) {
    const fixed=new Set((graph.wires||[]).filter(w=>w.anchor).map(w=>key(w.anchor)));
    return available(graph).filter(r=>!fixed.has(key(r)));
  }
  function tips(graph) {
    return visible(graph).concat((graph.wires||[]).flatMap(w=>[0,1].filter(i=>!w.anchor||i!==w.port).map(port=>({node:w.id,port}))));
  }
  function mismatch(model,graph,a,b) {
    if (wireAt(graph,a.node)&&wireAt(graph,b.node)) return '伝播関数の端には相互作用の頂点をつないでください。';
    return match(leg(model,graph,a),leg(model,graph,b));
  }
  function dropWire(graph,id) {
    graph.wires=graph.wires.filter(w=>w.id!==id);
    if (!graph.wires.length) delete graph.wires;
  }
  function insertWire(model,graph,field,x,y,dock) {
    if (!freeFields(model).includes(field)) throw Error('選択中の理論にこの場がありません。');
    const wires=graph.wires??=[];
    if (wires.length>=80) throw Error('組み立て中の伝播関数は80本までです。');
    const w={id:next(wires,'w'),field,ends:[{x:x-110,y},{x:x+110,y}]};
    if (dock) {
      if (wireAt(graph,dock.node)||!visible(graph).some(r=>same(r,dock))||leg(model,graph,dock).field!==field)
        throw Error('同じ場の頂点の端点を選んでください。');
      const n=nodeAt(graph,dock.node),p=end(graph,dock),theta=Math.atan2(p.y-n.y,p.x-n.x);
      w.port=leg(model,graph,dock).flow===-1?1:0;
      const length=Math.max(Math.hypot(p.x-n.x,p.y-n.y)+92,216);
      w.ends[w.port]={x:n.x,y:n.y};
      w.ends[1-w.port]={x:n.x+length*Math.cos(theta),y:n.y+length*Math.sin(theta)};
      w.anchor={...dock};
    }
    wires.push(w);
    return w;
  }
  function bind(model,graph,w,port,r) {
    if (w.anchor&&w.port===port) throw Error('接続済みの端点です。');
    if (w.anchor) {
      const a=w.anchor;
      dropWire(graph,w.id);
      return connect(model,graph,a,r);
    }
    w.anchor={...r};w.port=port;
    // attach() initializes new legs without numbers. They are provisional
    // external states until the other endpoint closes this internal line.
    renumber(graph);
    return w;
  }
  function validateWires(model,graph,mark,xy) {
    if (!Array.isArray(graph.wires)||graph.wires.length>80) throw Error('伝播関数の一覧が不正です。');
    const valid=freeFields(model),open=new Set(available(graph).map(key));
    for (const w of graph.wires) {
      mark(w.id);
      if (!/^w\d+$/.test(w.id)||!valid.includes(w.field)||!Array.isArray(w.ends)||w.ends.length!==2||!w.ends.every(xy))
        throw Error('伝播関数の場または端点が不正です。');
      if (w.anchor&&(![0,1].includes(w.port)||!Number.isInteger(w.anchor.port)||!open.delete(key(w.anchor))||
        match(wireLeg(model,w,w.port),leg(model,graph,w.anchor)))) throw Error('伝播関数の接続が不正です。');
    }
  }
  function offsets(n) {
    if (n===3) return [[-103,78],[-103,-78],[130,0]];
    if (n===4) return [[-98,-84],[-98,84],[98,-84],[98,84]];
    return Array.from({length:n},(_,i)=>{
      const theta=2*Math.PI*i/n+Math.PI/n;
      return [Math.round(130*Math.cos(theta)),Math.round(130*Math.sin(theta))];
    });
  }
  function insert(model,graph,type,x,y,mirror=false,spaceArms=false) {
    const n={id:next(graph.nodes,'v'),type,x,y};
    const v=vertex(model,n);
    n.ends=offsets(v.legs.length).map(([dx,dy])=>{
      if (mirror) {dx=-dx;dy=-dy;}
      return {x:x+dx,y:y+dy,incoming:dx<0,number:0};
    });
    // Facing arms should leave enough room to select either free end.
    const open=spaceArms?available(graph):[];
    for (const e of n.ends) for (const ref of open) {
      const other=end(graph,ref),base=nodeAt(graph,ref.node);
      if (Math.hypot(e.x-other.x,e.y-other.y)>60) continue;
      const distance=Math.hypot(x-base.x,y-base.y);
      if (distance<120) continue;
      const r=(e.x-x)*(base.x-x)+(e.y-y)*(base.y-y);
      const s=(other.x-base.x)*(x-base.x)+(other.y-base.y)*(y-base.y);
      if (Math.min(r,s)<.32*distance**2) continue;
      for (const [pt,c] of [[other,base],[e,n]]) {
        const k=Math.min(1,.35*distance/Math.hypot(pt.x-c.x,pt.y-c.y));
        pt.x=c.x+(pt.x-c.x)*k;pt.y=c.y+(pt.y-c.y)*k;
      }
    }
    graph.nodes.push(n);renumber(graph);
    return n;
  }
  function translate(n,x,y) {
    for (const e of n.ends) {e.x+=x-n.x;e.y+=y-n.y;}
    n.x=x;n.y=y;
  }
  function rotate(n,angle) {
    const c=Math.cos(angle),s=Math.sin(angle);
    n.ends.forEach(e=>{
      const dx=e.x-n.x,dy=e.y-n.y;
      e.x=n.x+dx*c-dy*s;e.y=n.y+dy*c+dx*s;
    });
  }
  function parallel(graph,a,b) {
    if (a===b) return;
    const edges=graph.edges.filter(e=>(e.a.node===a&&e.b.node===b)||(e.a.node===b&&e.b.node===a));
    if (edges.length===1) edges[0].bend=0;
    else edges.forEach((e,i)=>{e.bend=(i-(edges.length-1)/2)*(edges.length>2?110:216)*(e.a.node===a?1:-1);});
  }
  function connect(model,graph,a,b) {
    if (same(a,b)) throw Error('別の端点を選んでください。');
    const used=occupied(graph);
    if (used.has(key(a))||used.has(key(b))) throw Error('接続済みです。');
    const remaining=new Set(tips(graph).map(key));
    if (![a,b].every(r=>remaining.has(key(r)))) throw Error('接続済みの端点です。');
    const error=mismatch(model,graph,a,b);
    if (error) throw Error(error);
    for (const [r,t] of [[a,b],[b,a]]) {
      const w=wireAt(graph,r.node);
      if (w) return bind(model,graph,w,r.port,t);
    }
    const edge={id:next(graph.edges,'l'),a:{...a},b:{...b},bend:0};
    graph.edges.push(edge);
    parallel(graph,a.node,b.node);
    renumber(graph);
    return edge;
  }
  // Snap a new vertex to a free external end. Face the connected slot back
  // towards the original vertex while keeping every other slot editable.
  function attach(model,graph,type,r) {
    const w=wireAt(graph,r.node),original=w?wirePoint(graph,w,1-r.port):nodeAt(graph,r.node),p=end(graph,r),l=leg(model,graph,r);
    const v=model.vertices.find(item=>item.id===type);
    const possible=v.legs.map((other,i)=>match(l,other)?-1:i).filter(i=>i>=0);
    if (!possible.length) throw Error('その端点には、この頂点を接続できません。');
    const dx=p.x-original.x,dy=p.y-original.y;
    const theta=Math.atan2(dy,dx),length=w?Math.max(60,Math.hypot(dx,dy)):Math.max(173,Math.hypot(dx,dy)+68);
    let x=original.x+length*Math.cos(theta),y=original.y+length*Math.sin(theta);
    let distance=length;
    while (graph.nodes.some(n=>Math.hypot(n.x-x,n.y-y)<70)) {
      distance+=130;x=original.x+distance*Math.cos(theta);y=original.y+distance*Math.sin(theta);
    }
    const n=insert(model,graph,type,x,y);
    const offsetsToOrigin=i=>{
      const angle=theta+Math.PI-Math.atan2(n.ends[i].y-n.y,n.ends[i].x-n.x);
      return Math.atan2(Math.sin(angle),Math.cos(angle));
    };
    const port=possible.sort((a,b)=>Math.abs(offsetsToOrigin(a))-Math.abs(offsetsToOrigin(b)))[0];
    rotate(n,offsetsToOrigin(port));
    n.ends.forEach(e=>{e.number=0;e.incoming=e.x-n.x < -1;});
    connect(model,graph,r,{node:n.id,port});
    return n;
  }
  function disconnect(graph,id) {
    const e=graph.edges.find(e=>e.id===id);
    if (!e) return;
    graph.edges=graph.edges.filter(edge=>edge!==e);
    // A cut edge exposes two free ends along its actual path, even if the
    // attached vertices have been moved since the edge was assembled.
    const a=nodeAt(graph,e.a.node),b=nodeAt(graph,e.b.node);
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    if (len>124) {
      const step=Math.min(.31,124/len);
      for (const [t,ref] of [[step,e.a],[1-step,e.b]]) {
        const s=2*t*(1-t)*e.bend/len,pt=end(graph,ref);
        pt.x=a.x+t*(b.x-a.x)-s*(b.y-a.y);
        pt.y=a.y+t*(b.y-a.y)+s*(b.x-a.x);
      }
    }
    parallel(graph,e.a.node,e.b.node);
    renumber(graph);
  }
  function remove(graph,id) {
    graph.edges=graph.edges.filter(e=>e.a.node!==id&&e.b.node!==id);
    for (const w of graph.wires||[]) if (w.anchor?.node===id) {
      const {x,y}=nodeAt(graph,id);w.ends[w.port]={x,y};delete w.anchor;delete w.port;
    }
    graph.nodes=graph.nodes.filter(n=>n.id!==id);
    renumber(graph);
  }
  function check(model,graph) {
    if (!Array.isArray(graph?.nodes)||!Array.isArray(graph.edges)||graph.nodes.length>80||graph.edges.length>320)
      throw Error('図の形式が不正か、頂点数が80を超えています。');
    const unique=new Set(),used=new Set(),numbers=new Set();
    const mark=id=>{
      if (typeof id!=='string'||!/^[a-z][0-9]{1,6}$/.test(id)||unique.has(id)) throw Error('部品の識別子が不正です。');
      unique.add(id);
    };
    const coord=a=>Number.isFinite(a)&&Math.abs(a)<1e6;
    const xy=p=>coord(p.x)&&coord(p.y);
    for (const n of graph.nodes) {
      mark(n.id);
      if (!xy(n)||!Array.isArray(n.ends)||vertex(model,n)?.legs.length!==n.ends.length||
          !n.ends.every(e=>xy(e)&&typeof e.incoming==='boolean'&&Number.isInteger(e.number)))
        throw Error('頂点の種類または脚の配置がモデルと一致しません。');
    }
    for (const e of graph.edges) {
      mark(e.id);
      if (!coord(e.bend)||Math.abs(e.bend)>5000) throw Error('内部線の曲率が不正です。');
      for (const ref of [e.a,e.b]) {
        if (!Number.isInteger(ref?.port)||!nodeAt(graph,ref.node)?.ends[ref.port]||used.has(key(ref)))
          throw Error('内部線の接続を確認してください。');
        used.add(key(ref));
      }
      const error=match(leg(model,graph,e.a),leg(model,graph,e.b));
      if (error) throw Error(error);
    }
    const free=available(graph);
    for (const r of free) {
      const i=end(graph,r).number;
      if (i<1||i>free.length||numbers.has(i)) throw Error('外線の運動量番号に重複または欠落があります。');
      numbers.add(i);
    }
    if (graph.wires!==undefined) validateWires(model,graph,mark,xy);
    return true;
  }
  function read(text) {
    const data=JSON.parse(text);
    if (data?.version!==1||typeof data.title!=='string'||data.title.length>120||typeof data.text!=='string'||
       data.text.length>3000||!Array.isArray(data.disabled)||data.disabled.length>100)
      throw Error('Feynman Studio v1 の保存ファイルを指定してください。');
    const {version,title,modelId,text:source,disabled,graph,metric=1}=data;
    if (![1,-1].includes(metric)) throw Error('計量の符号が不正です。');
    const doc={version,title,modelId,metric,text:source,disabled,graph};
    if (typeof data.exampleId==='string'&&globalThis.FDGraph.examples?.some(ex=>ex.id===data.exampleId)) doc.exampleId=data.exampleId;
    const base=resolve(doc,true);
    if (!disabled.every(id=>base.vertices.some(v=>v.id===id))||!resolve(doc).vertices.length) throw Error('相互作用の一覧が不正です。');
    check(resolve(doc),graph);
    return doc;
  }
  // Keep a diagram when the user merely changes a coupling, changes the field
  // declaration order, or converts a scalar preset into an editable polynomial.
  function changeModel(doc,modelId,disabled=[],text=doc.text) {
    const before=resolve(doc);
    const next={...doc,modelId,text,disabled,graph:structuredClone(doc.graph)};
    const after=resolve(next);
    const missing=[];
    for (const node of next.graph.nodes) {
      if (vertex(after,node)) continue;
      const old=vertex(before,node);
      const isScalar=(m,v)=>v.legs.every(l=>m.fields[l.field].kind==='scalar'&&!l.flow);
      const signature=v=>v.legs.map(l=>l.field).sort().join(',');
      const target=(before.id==='custom'||after.id==='custom')&&isScalar(before,old)&&
        after.vertices.find(v=>isScalar(after,v)&&signature(v)===signature(old));
      if (!target) {missing.push(node.id);continue;}
      const remaining=old.legs.map((l,i)=>({field:l.field,i}));
      const order=target.legs.map(l=>remaining.splice(remaining.findIndex(s=>s.field===l.field),1)[0].i);
      node.ends=order.map(i=>node.ends[i]);
      node.type=target.id;
      for (const edge of next.graph.edges) for (const ref of [edge.a,edge.b])
        if (ref.node===node.id) ref.port=order.indexOf(ref.port);
      for (const w of next.graph.wires||[]) if(w.anchor?.node===node.id) w.anchor.port=order.indexOf(w.anchor.port);
    }
    missing.forEach(id=>remove(next.graph,id));
    for (const w of next.graph.wires||[]) if (!freeFields(after).includes(w.field)) {
      dropWire(next.graph,w.id);missing.push(w.id);
    }
    if (missing.length&&!next.graph.nodes.length) next.title='無題のダイアグラム';
    check(after,next.graph);
    return {doc:next,removed:missing.length};
  }
  globalThis.FDGraph={blank,resolve,read,check,changeModel,empty,key,occupied,nodeAt,vertex,leg,end,same,
    available,visible,tips,wireAt,wirePoint,insertWire,dropWire,freeFields,mismatch,particle,match,renumber,insert,rotate,translate,connect,attach,disconnect,remove,offsets};
  // Node scripts historically load graph.js to get the complete diagram API.
  if (typeof module==='object'&&module.exports) require('./examples.js');
})();
