(()=>{
  'use strict';
  const G=globalThis.FDGraph;
  const ink={fermion:'#285bdd',photon:'#e58916',vector:'#8653d8',gluon:'#109481',scalar:'#db4471',graviton:'#176c92'};
  const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
  const rnd=x=>+x.toFixed(2);
  const pt=p=>`${rnd(p.x)},${rnd(p.y)}`;
  const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  const shift=(p,d,n)=>({x:p.x+d*p.tx-n*p.ty,y:p.y+d*p.ty+n*p.tx});
  function curve(a,b,bend=0,loop=0) {
    if (a===b) {
      const r=50+Math.floor(loop/2)*24,side=loop%2?1:-1;
      const at=t=>{
        const angle=2*Math.PI*t;
        return {x:a.x+side*r*Math.sin(angle),y:a.y+side*r*(1-Math.cos(angle)),tx:side*Math.cos(angle),ty:side*Math.sin(angle)};
      };
      return {length:2*Math.PI*r,at,side:-1};
    }
    const length=dist(a,b)||1,ux=(b.x-a.x)/length,uy=(b.y-a.y)/length;
    const at=t=>{
      const s=2*t*(1-t)*bend,h=2*(1-2*t)*bend;
      const dx=ux*length-uy*h,dy=uy*length+ux*h,d=Math.hypot(dx,dy)||1;
      return {x:a.x+length*t*ux-uy*s,y:a.y+length*t*uy+ux*s,tx:dx/d,ty:dy/d};
    };
    return {length:Math.hypot(length,1.1*bend),at,side:Math.sign(bend)||(ux>0||(ux===0&&uy>0)?-1:1)};
  }
  function line(c,kind,flow,small=false,mono=false) {
    const color=mono?'#19243b':ink[kind];
    const mid=c.at(.5),start=c.at(0),end=c.at(1);
    const w=small?2.05:3.2;
    if (kind==='graviton') {
      const count=Math.min(200,Math.max(1,Math.round(c.length/(small?13:28))));
      const samples=count*22,amp=Math.min(c.length/8,small?2.5:5);
      return [-1,1].map(side=>{
        const points=Array.from({length:samples+1},(_,i)=>{
          const t=i/samples,offset=Math.min(1,t*count*3,(1-t)*count*3)*(small?2.1:3.8);
          return pt(shift(c.at(t),0,offset*side+amp*Math.sin(count*2*Math.PI*t)));
        });
        return `<polyline points="${points.join(' ')}" stroke="${color}" fill="none" stroke-width="${w*.72}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }).join('');
    }
    let coords,arrow='';
    if (kind==='photon'||kind==='vector'||kind==='gluon') {
      const curl=kind==='gluon';
      const count=Math.min(220,Math.max(1,Math.round(c.length/(small?(curl?7.3:9.5):(curl?13.6:21)))));
      const samples=count*24;
      const amp=Math.min(c.length/5,small?(curl?4.9:3.1):(curl?8.3:6.9));
      const points=[];
      for (let i=0;i<=samples;i++) {
        const t=i/samples,angle=count*2*Math.PI*t;
        const bump=curl?Math.sin(angle)*(small?3.6:6.7):0;
        const side=curl?amp*(Math.cos(angle)-1+Math.min(1,t*count*2,(1-t)*count*2)):amp*Math.sin(angle);
        points.push(shift(c.at(t),bump,side));
      }
      coords=points.map(pt).join(' ');
    } else if (dist(start,end)<c.length-.1) {
      coords=Array.from({length:81},(_,i)=>pt(c.at(i/80))).join(' ');
    } else coords=pt(start)+' '+pt(end);
    if (flow) {
      const d=Math.min(c.length*.19,small?4:9.3);
      const v=[shift(mid,d*flow,0),shift(mid,-d*flow,d*.88),shift(mid,-d*.74*flow,0),shift(mid,-d*flow,-d*.88)];
      arrow=`<polygon points="${v.map(pt).join(' ')}" fill="${color}" stroke="${color}" stroke-width=".6" stroke-linejoin="round"/>`;
    }
    const dash=kind==='scalar'?` stroke-dasharray="${small?'4 4':'9 8'}"`:'';
    return `<polyline points="${coords}" stroke="${color}" fill="none" stroke-width="${kind==='gluon'?w*.84:w}" stroke-linecap="round" stroke-linejoin="round"${dash}/>${arrow}`;
  }
  const hit=c=>`<polyline points="${Array.from({length:41},(_,i)=>pt(c.at(i/40))).join(' ')}" fill="none" stroke="transparent" stroke-width="26" pointer-events="stroke"/>`;
  function mini(model,v) {
    const hub={x:50,y:29},n=v.legs.length;
    const offsets=n===3?[[-32,21],[-32,-21],[38,0]]:n===4?[[-32,-21],[-32,21],[32,-21],[32,21]]:
      G.offsets(n).map(([x,y])=>[x*.29,y*.18]);
    const lines=offsets.map(([x,y],i)=>{
      const leg=v.legs[i];
      return line(curve(hub,{x:50+x,y:29+y}),model.fields[leg.field].kind,leg.flow,true);
    });
    return `<svg viewBox="0 0 100 58" class="mini" aria-hidden="true">${lines.join('')}<circle cx="50" cy="29" r="3.7" fill="#18233b"/></svg>`;
  }
  function symbol(text,x,y,size=26,color='#142340',anchor='middle') {
    let lab=String(text),over=lab.includes('̅');
    lab=lab.replaceAll('̅','');
    const charge=lab.match(/[⁺⁻]$/)?.[0];
    const sub=lab.startsWith('ν')?lab.slice(1):lab.split('_')[1];
    const main=sub?(lab.startsWith('ν')?'ν':lab.split('_')[0]):lab.replace(/[⁺⁻]$/,'');
    const sup=charge?`<tspan class="roman" dy="-${rnd(size*.42)}" font-size="${rnd(size*.65)}">${charge==='⁺'?'+':'−'}</tspan>`:'';
    const index=sub?`<tspan dy="${rnd(size*.18)}" font-size="${rnd(size*.63)}">${esc(sub)}</tspan>`:'';
    return `<text class="symbol" x="${rnd(x)}" y="${rnd(y+size*.26)}" font-size="${size}" fill="${color}" text-anchor="${anchor}"><tspan${over?' style="text-decoration:overline"':''}>${esc(main)}</tspan>${sup}${index}</text>`;
  }
  const dot=(p,r,extra)=>`<circle cx="${rnd(p.x)}" cy="${rnd(p.y)}" r="${r}" ${extra}/>`;
  function momentumArrow(c,side,reverse,large,mono) {
    const p=c.at(.5),dir=reverse?-1:1,z=side*16*large;
    const d=Math.min(19*large,c.length*.21)*dir;
    const start=shift(p,-d,z),finish=shift(p,d,z);
    const a=shift(p,d-6*large*dir,z-3.4*large),b=shift(p,d-6*large*dir,z+3.4*large);
    return `<path d="M${pt(start)} L${pt(finish)} M${pt(a)} L${pt(finish)} L${pt(b)}" fill="none" stroke="${mono?'#19243b':'#677995'}" stroke-width="${1.45*large}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function draw(model,graph,options={}) {
    const {labels=true,momenta=true,mono=false,clean=false,select,active,near,large=1,arrows=false,internal=false}=options;
    const layers=[[],[],[],[]],loops=new Map(),bounds=[];
    const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
    const base=active?G.leg(model,graph,active):null;
    function group(layer,kind,id,mark,content,extra='') {
      if (clean) {layers[layer].push(content);return;}
      const selected=select?.kind===kind&&select.id===id;
      layers[layer].push(`<g class="obj ${kind}${selected?' selected':''} ${extra}" data-kind="${kind}" data-id="${esc(id)}" data-mark="${mark}">${content}</g>`);
    }
    for (const [i,e] of graph.edges.entries()) {
      const a=nodes.get(e.a.node),b=nodes.get(e.b.node);
      const leg=G.leg(model,graph,e.a),field=model.fields[leg.field];
      const k=loops.get(a)||0;
      if (a===b) loops.set(a,k+1);
      const c=curve(a,b,e.bend,k),mid=c.at(.5);
      const pos=shift(mid,0,c.side*(field.kind==='gluon'?32:28)*large);
      bounds.push(mid,pos);
      if (a===b) bounds.push(c.at(.25),c.at(.75));
      let label=labels?symbol(field.id==='W'?'W':field.label,pos.x,pos.y,25*large):'';
      if (internal) {
        const s=-c.side;
        const q=shift(mid,0,s*(arrows?33:26)*large);
        bounds.push(q);
        label+=symbol('q_'+(i+1),q.x,q.y,20*large,'#526683');
        if (arrows) label+=momentumArrow(c,s,false,large,mono);
      }
      group(0,'edge',e.id,'propagator-'+e.id,(clean?'':hit(c))+line(c,field.kind,leg.flow,false,mono)+label);
    }
    for (const w of graph.wires||[]) {
      const field=model.fields[w.field],a=G.wirePoint(graph,w,0),b=G.wirePoint(graph,w,1);
      const c=curve(a,b),mid=c.at(.5),pos=shift(mid,0,28*c.side*large);
      const name=labels?symbol(field.id==='W'?'W':field.label,pos.x,pos.y,25*large):'';
      const q=momenta||internal?symbol('q',mid.x*2-pos.x,mid.y*2-pos.y,20*large,'#526683'):'';
      bounds.push(a,b,pos,{x:mid.x*2-pos.x,y:mid.y*2-pos.y});
      group(0,'wire',w.id,'draft-'+w.id,(clean?'':hit(c))+line(c,field.kind,field.antiTex?1:0,false,mono)+name+q);
      if (!clean) for (const [port,p] of [a,b].entries()) {
        if (w.anchor&&port===w.port) continue;
        const ref={node:w.id,port},chosen=active&&G.same(active,ref),snap=near&&G.same(near,ref);
        const ok=active&&!G.mismatch(model,graph,active,ref),ring=ok||chosen?'#109672':snap?'#d23f56':mono?'#19243b':ink[field.kind];
        const halo=dot(p,(snap?21:15)*large,`fill="${ring}" opacity="${ok||chosen||snap?.16:0}" class="halo"`);
        const d=dot(p,(chosen||snap?8:6.6)*large,`fill="${chosen?ring:'white'}" stroke="${ring}" stroke-width="${2.55*large}"`);
        group(2,'end',G.key(ref),'draft-'+w.id,halo+d+dot(p,15*large,'fill="transparent"'),ok?'ready':'');
      }
    }
    const free=G.visible(graph);
    for (const ref of free) {
      const a=nodes.get(ref.node),b=a.ends[ref.port],leg=G.leg(model,graph,ref),field=model.fields[leg.field];
      const c=curve(a,b),id=G.key(ref),mark='wave-'+b.number;
      const col=mono?'#19243b':ink[field.kind];
      const dx=b.x-a.x,dy=b.y-a.y;
      const tight=Math.abs(dy)<.35*Math.abs(dx)&&free.some(r=>{
        if (r===ref) return false;
        const other=G.end(graph,r);
        return dist(b,other)<115*large&&Math.abs(b.y-other.y)<40*large;
      });
      const anchor=tight||Math.abs(dx)<Math.abs(dy)*.32?'middle':dx>0?'start':'end';
      const x=b.x+(anchor==='middle'?0:(dx>0?19:-19))*large;
      const y=b.y+(tight?(dx>0?30:-30):anchor==='middle'?Math.sign(dy)*29:Math.sign(dy)*5)*large;
      const particle=G.particle(field,leg,b);
      bounds.push(b,{x:x+(anchor==='start'?34:anchor==='end'?-34:0),y});
      let content=line(c,field.kind,leg.flow,false,mono);
      if (labels) content+=symbol(particle.label,x,y,28*large,'#15223e',anchor);
      if (momenta||arrows) {
        const side=(dx>=0?1:-1)*(dy>0?1:-1);
        const pos=shift(c.at(arrows?.5:tight?.44:.58),0,side*(arrows?33:field.kind==='fermion'?24:28)*large);
        if (momenta) content+=symbol('p_'+b.number,pos.x,pos.y,20*large,'#526683');
        if (arrows) content+=momentumArrow(c,side,b.incoming,large,mono);
      }
      const chosen=base&&G.same(ref,active),ok=base&&!chosen&&!G.match(base,leg);
      group(0,'leg',id,mark,(clean?'':hit(c))+content);
      if (!clean) {
        const snap=near&&G.same(near,ref);
        const ring=ok||chosen?'#109672':snap?'#d23f56':col;
        const join=snap||chosen||ok;
        const halo=dot(b,(snap?21:15)*large,`fill="${ring}" opacity="${join?.16:0}" class="halo"`);
        const d=dot(b,(chosen||snap?8:5.7)*large,`fill="${chosen?ring:'white'}" stroke="${ring}" stroke-width="${2.55*large}"`);
        group(2,'end',id,mark,halo+d+dot(b,15*large,'fill="transparent"'),ok?'ready':'');
      }
    }
    for (const n of graph.nodes) {
      bounds.push(n);
      const d=dot(n,8.3*large,'fill="#14213c" stroke="#fff" stroke-width="1.65"');
      group(3,'node',n.id,'vertex-'+n.id,(clean?'':dot(n,18*large,'class="halo" fill="#285bdd" opacity="0"'))+d+(clean?'':dot(n,18*large,'fill="transparent"')));
    }
    return {html:layers.flat().join(''),bounds};
  }
  function box(points,pad=26) {
    if (!points.length) return {x:0,y:0,w:700,h:300};
    const x=points.map(p=>p.x),y=points.map(p=>p.y);
    return {x:(Math.min(...x)+Math.max(...x))/2,y:(Math.min(...y)+Math.max(...y))/2,
      w:Math.max(...x)-Math.min(...x)+2*pad,h:Math.max(...y)-Math.min(...y)+2*pad};
  }
  const font=`.symbol{font-family:"KaTeX_Math","Times New Roman",serif;font-style:italic}.roman{font-family:"KaTeX_Main","Times New Roman",serif;font-style:normal}`;
  function svg(model,graph,options) {
    const art=draw(model,graph,{...options,clean:true});
    const {x,y,w,h}=box(art.bounds,40);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x-w/2} ${y-h/2} ${w} ${h}" width="${Math.ceil(w)}" height="${Math.ceil(h)}"><style>${font}</style>${art.html}</svg>`;
  }
  globalThis.FDArt={esc,ink,draw,mini,line,curve,box,svg,dist};
})();
