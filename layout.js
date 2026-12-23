(() => {
  'use strict';
    const G=globalThis.FDGraph;
  if (typeof module==='object'&&module.exports) require('./locale.js');
  const {choose}=globalThis.FDLocale;
  const pi=Math.PI,tau=2*pi;
  const round=n=>Math.round(n*100)/100;
  const point=(x,y)=>({x:round(x),y:round(y)});
  const offset=(a,angle,r)=>point(a.x+r*Math.cos(angle),a.y+r*Math.sin(angle));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const sq=x=>x*x;
  const pair=(a,b)=>a<b?[a,b]:[b,a];
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const regular=(n,i)=>tau*i/n;
  function statesOf(model,graph) {
    if(graph.wires?.length)return [];
    return G.available(graph).sort((a,b)=>G.end(graph,a).number-G.end(graph,b).number).map(r=>{
      const l=G.leg(model,graph,r),e=G.end(graph,r);
      return {field:l.field,anti:!!G.particle(model.fields[l.field],l,e).anti,incoming:e.incoming};
    });
  }
  function unpack(graph) {
    const idx=new Map(graph.nodes.map((v,i)=>[v.id,i]));
    const ends=G.available(graph).sort((a,b)=>G.end(graph,a).number-G.end(graph,b).number)
      .map(r=>[idx.get(r.node),r.port]);
    return {types:graph.nodes.map(v=>v.type),ends,edges:graph.edges.map(e=>[idx.get(e.a.node),e.a.port,idx.get(e.b.node),e.b.port])};
  }
  function geometry(spec,states) {
    const ids=spec.types.map((_,i)=>i),n=ids.length;
    const adj=ids.map(()=>new Set()),links=[],bundles=new Map(),locals=ids.map(()=>[]);
    const desired=ids.map(()=>({x:0,y:0})),pref=[];
    for(const side of [true,false]) {
      const list=states.map((s,i)=>s.incoming===side?i:-1).filter(i=>i!==-1);
      list.forEach((i,j)=>{
        const v=spec.ends[i][0],da=(j-(list.length-1)/2)*Math.min(.98,2.42/Math.max(1,list.length-1));
        const a=side?pi-da:da;
        desired[v].x+=Math.cos(a);desired[v].y+=Math.sin(a);pref[i]=a;
      });
    }
    spec.edges.forEach(([a,,b],i)=>{
      if(a===b){locals[a].push(i);return;}
      const code=pair(a,b).join(':');
      if(!bundles.has(code)){bundles.set(code,[]);links.push(pair(a,b));}
      bundles.get(code).push(i);adj[a].add(b);adj[b].add(a);
    });
    const bends=spec.edges.map(()=>0);
    for(const group of bundles.values())if(group.length>1)group.forEach((e,i)=>{
      const [a,,b]=spec.edges[e];
      bends[e]=(i-(group.length-1)/2)*(a<b?1:-1)*(group.length===2?200:118);
    });
    const norm=i=>Math.hypot(desired[i].x,desired[i].y)||1;
    const target=ids.map(i=>point(desired[i].x/norm(i),desired[i].y/norm(i)));
    let pts;
    if(n===1)pts=[point(0,0)];
    else if(n===2) {
      const x=desired[1].x-desired[0].x,y=desired[1].y-desired[0].y;
      const crossed=states.map(s=>Number(s.incoming)).join('')==='1100'&&
        spec.ends[0][0]!==spec.ends[1][0]&&spec.ends[0][0]===spec.ends[3][0]&&spec.ends[1][0]===spec.ends[2][0];
      if(crossed&&locals.every(a=>!a.length)) {
        // Draw the u channel with p4 above p3, preserving both labels.
        pts=ids.map(i=>point(0,i===spec.ends[0][0]?-106:106));
        [pref[2],pref[3]]=[pref[3],pref[2]];
      } else if(Math.abs(x)<.3&&Math.abs(y)>.1&&locals.every(a=>!a.length))
        pts=ids.map(i=>point(0,(i?1:-1)*Math.sign(y)*106));
      else pts=ids.map(i=>point((i?1:-1)*(x<-.01?-1:1)*125,0));
    } else if(adj.every(x=>x.size===2)) {
      // A cycle in circular order, rotated and reflected so incoming legs
      // favour the left and outgoing legs the right.
      const cycle=[0];
      while(cycle.length<n)cycle.push([...adj[cycle.at(-1)]].find(i=>!cycle.includes(i)));
      let best=Infinity;
      for(const sign of [1,-1])for(let j=0;j<2*n;j++) {
        const cand=ids.map(i=>{
          const a=sign*regular(n,cycle.indexOf(i))+pi*j/n;
          const r=102/Math.sin(pi/n);
          return point(1.18*r*Math.cos(a),r*Math.sin(a));
        });
        const cost=sumBy(ids,i=>-cand[i].x*desired[i].x-cand[i].y*desired[i].y);
        if(cost<best) {best=cost;pts=cand;}
      }
    } else if(adj.every(a=>a.size<=2)&&links.length===n-1&&
      ids.filter(i=>adj[i].size===2).every(i=>Math.abs(desired[i].x)<.1)) {
      const ends=ids.filter(i=>adj[i].size===1).sort((a,b)=>desired[a].x-desired[b].x);
      const chain=[ends[0]];
      while(chain.length<n)chain.push([...adj[chain.at(-1)]].find(i=>i!==chain.at(-2)));
      pts=ids.map(i=>point((chain.indexOf(i)-(n-1)/2)*211,0));
    } else {
      // Stress layout for a general core and its tree attachments. Try multiple
      // independent starts. The distance matrix and tie breaks are deterministic.
      const dist=ids.map(i=>{
        const d=ids.map(()=>Infinity),q=[i];d[i]=0;
        for(const a of q)for(const b of adj[a])if(d[b]===Infinity){q.push(b);d[b]=d[a]+1;}
        return d;
      });
      const r=106*Math.sqrt(n);
      let best=Infinity;
      for(let seed=0;seed<(n>24?1:3);seed++) {
        const pos=ids.map(i=>{
          const a=regular(n,i*(seed===2?3:1))+seed*1.31;
          return {x:Math.cos(a)*r+r*target[i].x,y:Math.sin(a)*r*.84+r*target[i].y};
        });
        for(let iter=0;iter<70;iter++) {
          const force=ids.map(i=>({x:.12*(r*target[i].x-pos[i].x),y:.1*(r*target[i].y-pos[i].y)}));
          for(let i=0;i<n;i++)for(let j=i+1;j<n;j++) {
            const dx=pos[i].x-pos[j].x,dy=pos[i].y-pos[j].y,d=Math.hypot(dx,dy)||.01;
            const len=dist[i][j],rest=211*Math.pow(len,.83);
            const q=(d-rest)/(d*len*len);
            force[i].x-=q*dx;force[j].x+=q*dx;
            force[i].y-=q*dy;force[j].y+=q*dy;
          }
          for(const i of ids) {
            const q=Math.min(.37/Math.max(1,adj[i].size),52/(Math.hypot(force[i].x,force[i].y)||1));
            pos[i].x+=force[i].x*q;pos[i].y+=force[i].y*q;
          }
        }
        const score=sumBy(ids,i=>.1*sq(distance(pos[i],{x:target[i].x*r,y:target[i].y*r})))+
          sumBy(links,([a,b])=>sq(distance(pos[a],pos[b])-211)+
            sumBy(ids,i=>i===a||i===b?0:10*sq(Math.max(0,108-segment(pos[i],pos[a],pos[b])))));
        if(score<best){best=score;pts=pos.map(p=>point(p.x,p.y));}
      }
    }
    function segment(p,a,b) {
      const dx=b.x-a.x,dy=b.y-a.y;
      const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
      return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
    }
    function sumBy(array,f) {return array.reduce((s,i)=>s+f(i),0);}
    // Place external legs around real curves (including tadpoles), not just
    // around a chord. Keep their momentum numbers attached to the input order.
    const obstacles=[];
    for(const [i,[a,,b]] of spec.edges.entries()) {
      const curve=FDArt.curve(pts[a],pts[b],bends[i],locals[a].indexOf(i));
      const m=Math.min(26,Math.ceil(curve.length/24));
      for(let j=1;j<m;j++)obstacles.push(curve.at(j/m));
    }
    const external=[],old=[];
    const order=states.map((_,i)=>i).sort((i,j)=>adj[spec.ends[j][0]].size-adj[spec.ends[i][0]].size);
    for(const i of order) {
      const v=spec.ends[i][0],origin=pts[v];
      let best=Infinity,chosen;
      for(let j=0;j<56;j++) {
        const ang=pref[i]+(j%2?-1:1)*Math.ceil(j/2)*tau/56;
        let score=24*(1-Math.cos(ang-pref[i]));
        if(score>=best)continue;
        const tip=offset(origin,ang,156),middle=offset(origin,ang,66);
        for (const x of pts) if(x!==origin)score+=.04*sq(Math.max(0,119-segment(x,middle,tip)));
        for (const x of old) {
          score+=.045*sq(Math.max(0,130-distance(x.tip,tip)));
          score+=.06*sq(Math.max(0,73-segment(x.tip,middle,tip)));
          score+=.06*sq(Math.max(0,73-segment(tip,x.from,x.tip)));
          score+=.04*sq(Math.max(0,64-distance(middle,x.from)));
        }
        if(score>=best)continue;
        for(const p of obstacles) {
          score+=.013*sq(Math.max(0,51-segment(p,middle,tip)));
          if(score>=best)break;
        }
        if(score<best){best=score;chosen={tip,from:middle};}
      }
      old.push(chosen);external[i]=chosen.tip;
    }
    return {pts,bends,external};
  }
  function diagram(model,request,spec,{layout=true}={}) {
    const {states}=request;
    const {pts,bends,external}=layout?geometry(spec,states):{
      pts:spec.types.map((_,i)=>point(150*i,0)),bends:spec.edges.map(()=>0),external:states.map((_,i)=>point(i*80,-125))};
    const definitions=new Map(model.vertices.map(v=>[v.id,v]));
    const nodes=spec.types.map((type,i)=>({
      type,id:'v'+(i+1),...pts[i],
      ends:G.offsets(definitions.get(type).legs.length).map(([dx,dy])=>({
        ...point(pts[i].x+dx,pts[i].y+dy),incoming:dx<0,number:0}))
    }));
    const edges=spec.edges.map(([a,p,b,q],i)=>({id:'l'+(i+1),a:{node:nodes[a].id,port:p},
      b:{node:nodes[b].id,port:q},bend:bends[i]}));
    spec.ends.forEach(([v,k],i)=>{
      Object.assign(nodes[v].ends[k],external[i],{incoming:states[i].incoming,number:i+1});
    });
    return {nodes,edges};
  }
  function caption(model,request,spec) {
    const types=new Map(model.vertices.map(v=>[v.id,v]));
    const names=spec.edges.map(([a,j])=>{
      const f=model.fields[types.get(spec.types[a]).legs[j].field];
      return f.id==='W'&&f.antiLabel?'W':f.label;
    });
    if(!names.length)return choose('接触項','Contact term');
    const freq=new Map();
    for(const f of names)freq.set(f,(freq.get(f)||0)+1);
    const lines=[...freq].map(([f,n])=>n===1?f:f+' × '+n).join(choose('、',', '));
    if(spec.types.length===2&&spec.ends.length===4&&request.states.map(s=>Number(s.incoming)).join('')==='1100'&&
        spec.edges.every(([a,,b])=>a!==b)) {
      const a=spec.ends[0][0],other=spec.ends.findIndex(([v],i)=>i!==0&&v===a);
      if(other>0&&spec.ends.filter(([v])=>v===a).length===2)
        return ['','s','t','u'][other]+choose(' チャネル · ',' channel · ')+lines+(names.length===1?choose(' 交換',' exchange'):'');
    }
    return (spec.edges.some(([a,,b])=>a===b)?choose('自己ループ · ','Self-loop · '):choose('内部線　','Internal · '))+lines;
  }
  function process(model,states,tex=true) {
    const side=incoming=>states.filter(s=>s.incoming===incoming).map(({field,anti})=>{
      const f=model.fields[field];
      return tex?(anti?f.antiTex:f.tex):(anti?f.antiLabel:f.label);
    }).join(tex?'\\,':' ')||(tex?'\\varnothing':'∅');
    return side(true)+(tex?'\\to ':' → ')+side(false);
  }
  function toDoc(base,request,spec,number) {
    const model=G.resolve(base);
    const title=process(model,request.states,false).slice(0,72)+'　'+(request.loops?request.loops+' loop':'Tree')+'　#'+number;
    return {...base,disabled:base.disabled.slice(),title,graph:diagram(model,request,spec)};
  }
  globalThis.FDAutoLayout={statesOf,unpack,diagram,caption,process,toDoc};
})();
