(() => {
  'use strict';
  // Pure enumerator shared by the background worker, the portable HTML file
  // and the node tests. All counts are integers, even above 2^53.
  function createEnumerator() {
    'use strict';
    const compare=(a,b)=>a-b;
    const sorted=a=>a.sort(compare);
    const list=n=>Array.from({length:n},(_,i)=>i);
    const key=a=>a.join('.');
    const distinct=a=>[...new Set(a)];
    const sum=a=>a.reduce((s,n)=>s+n,0);
    const remove=(a,b)=>{
      const copy=a.slice();
      for (const x of b) {
        const i=copy.indexOf(x);
        if (i<0) return null;
        copy.splice(i,1);
      }
      return copy;
    };
    const repeat=(items,n)=>Array.from({length:n},()=>items).flat();
    const factorial=n=>{let x=1n;for(let i=2;i<=n;i++)x*=BigInt(i);return x;};
    function* selections(items,n,start=0,chosen=[]) {
      if (!n) {yield chosen;return;}
      for(let j=start;j<=items.length-n;j++) {
        if(j!==start&&items[j]===items[j-1])continue;
        yield* selections(items,n-1,j+1,chosen.concat(items[j]));
      }
    }
    // The input consists of ordered, physical incoming/outgoing species.
    // Each three consecutive codes is a field with flows -1, 0, +1.
    function catalog(model) {
      const names=Object.keys(model.fields),codes=new Map(names.map((x,i)=>[x,i*3+1]));
      const flip=x=>x+2*(1-x%3);
      const code=l=>codes.get(l.field)+l.flow;
      const vertices=model.vertices.map(v=>({id:v.id,slots:v.legs.map(code),ports:sorted(v.legs.map(code))}));
      const byId=new Map(vertices.map(v=>[v.id,v]));
      function external(s) {
        const f=Object.hasOwn(model.fields,s.field)&&model.fields[s.field];
        if (!f||s.anti&&!f.antiTex||typeof s.incoming!=='boolean') throw Error('外線の種類または向きを確認してください。');
        return codes.get(s.field)+(f.antiTex?(s.incoming?-1:1)*(s.anti?-1:1):0);
      }
      return {names,codes,flip,code,vertices,byId,external};
    }
    // Isomorphisms of a small uncoloured multigraph. The kernel has at most
    // 2L-2 vertices. Parallel copies are represented by their multiplicity.
    const rowKey=row=>sorted(row.slice()).join('.');
    const fingerprint=a=>a.map((row,i)=>row[i]+'|'+rowKey(row));
    function* isomorphisms(a,b) {
      const aa=fingerprint(a),bb=fingerprint(b),ids=list(a.length);
      const targets=aa.map(k=>ids.filter(j=>bb[j]===k));
      if (targets.some(t=>!t.length))return;
      const order=[],unseen=new Set(ids);
      while(unseen.size) {
        const score=i=>5*sum(order.map(j=>a[i][j]))-targets[i].length;
        const i=[...unseen].sort((i,j)=>score(j)-score(i))[0];
        unseen.delete(i);order.push(i);
      }
      const p=[],taken=new Set();
      function* go(k) {
        if (k===ids.length) {yield p.slice();return;}
        const i=order[k];
        for (const j of targets[i]) {
          if(taken.has(j))continue;
          let ok=true;
          for (let h=0;h<k;h++) {
            const l=order[h];
            if(a[i][l]!==b[j][p[l]]){ok=false;break;}
          }
          if(!ok)continue;
          p[i]=j;taken.add(j);yield* go(k+1);taken.delete(j);
        }
      }
      yield* go(0);
    }
    function connected(a) {
      const seen=new Set([0]);
      for(const i of seen)for(let j=0;j<a.length;j++) if(a[i][j])seen.add(j);
      return seen.size===a.length;
    }
    // Remove trees, then suppress every degree-two vertex. In this kernel
    // sum(deg-2)=2L-2, and every vertex has degree at least three.
    function* kernels(loops,max,extra,n,tick) {
      const known=new Map();
      function* degrees(rest,hi,allowed,arr) {
        if(!rest){yield arr;return;}
        for(let d=Math.min(rest+2,hi);d>=3;d--)if(extra[d]<=allowed)
          yield* degrees(rest-d+2,d,allowed-extra[d],arr.concat(d));
      }
      for(const ds of degrees(2*loops-2,max,n,[])) {
        const h=ds.length,free=ds.slice(),a=list(h).map(()=>Array(h).fill(0));
        function* row(i) {
          tick();
          if (i===h) {
            if(!connected(a))return;
            const fingerprintKey=fingerprint(a).sort().join(';');
            const others=known.get(fingerprintKey)||[];
            if(others.some(b=>!isomorphisms(a,b).next().done))return;
            const copy=a.map(v=>v.slice());
            others.push(copy);known.set(fingerprintKey,others);
            const groups=[];
            for(let x=0;x<h;x++)for(let y=x;y<h;y++)if(a[x][y])groups.push([x,y,a[x][y]]);
            yield {h,ds,groups,autos:[...isomorphisms(a,a)]};
            return;
          }
          function* col(j,left) {
            if(j===h){if(!left)yield* row(i+1);return;}
            let upper=Math.min(left,free[j]);
            // Columns still indistinguishable after the previous rows can be
            // sorted at this row without losing any isomorphism class.
            if(j>i+1&&ds[j]===ds[j-1]) {
              let tied=true;
              for(let k=0;k<i;k++)if(a[k][j]!==a[k][j-1]){tied=false;break;}
              if(tied)upper=Math.min(upper,a[i][j-1]);
            }
            for(let q=upper;q>=0;q--) {
              a[i][j]=a[j][i]=q;free[j]-=q;
              yield* col(j+1,left-q);free[j]+=q;
            }
          }
          for(let q=0;2*q<=free[i];q++) {
            a[i][i]=q;yield* col(i+1,free[i]-2*q);
          }
        }
        yield* row(0);
      }
    }
    const pair=(i,j)=>i<=j?i+':'+j:j+':'+i;
    function pairs(lines) {
      const bins=new Map();
      for(const [i,j] of lines) {
        const k=pair(i,j);
        if(!bins.has(k))bins.set(k,[Math.min(i,j),Math.max(i,j),0]);
        bins.get(k)[2]++;
      }
      return [...bins.values()];
    }
    // Reinsert paths in kernel edges, modulo permutations of parallel edges
    // and vertex automorphisms. A degree-two vertex must support at least one
    // numbered external leg, so a symmetry moving it cannot fix a diagram.
    function* cores(loops,n,sizes,noSelf,tick) {
      const max=Math.max(...sizes);
      const extra=list(max+1).map(i=>Math.min(...sizes.filter(v=>v>=i).map(v=>v-i)));
      if(loops===1) {
        for(let count=noSelf?2:1;count*extra[2]<=n;count++) {
          const ids=list(count);
          yield {degrees:ids.map(()=>2),groups:pairs(ids.map(i=>[i,(i+1)%count])),
            autos:BigInt(count<3?count:2*count),fixed:[ids]};
        }
        return;
      }
      for(const {h,ds,groups,autos} of kernels(loops,max,extra,n,tick)) {
        const index=new Map(groups.map(([i,j],k)=>[pair(i,j),k]));
        const actions=autos.map(p=>({p,map:groups.map(([i,j])=>index.get(pair(p[i],p[j])))}));
        const lengths=groups.map(([,,m])=>new Array(m));
        function* fill(g,slot,left) {
          if(g<groups.length) {
            const [a,b,m]=groups[g];
            if(slot===m){yield* fill(g+1,0,left);return;}
            const lo=slot?lengths[g][slot-1]:Number(noSelf&&a===b);
            for(let k=lo;k*(m-slot)<=left;k++) {
              lengths[g][slot]=k;yield* fill(g,slot+1,left-k);
            }
            return;
          }
          tick();
          const stable=[],labels=lengths.map(key);
          for (const {p,map} of actions) {
            const x=map.findIndex((j,i)=>labels[j]!==labels[i]);
            if (x<0)stable.push(p);
            else if(labels[map[x]]<labels[x])return;
          }
          const lines=[],degrees=ds.slice();
          let symmetry=BigInt(stable.length);
          groups.forEach(([a,b],g)=>{
            let copies=0,previous=-1;
            for(const k of lengths[g]) {
              if (k>0) {
                copies=k===previous?copies+1:1;previous=k;
                symmetry*=BigInt(copies);
                if(a===b&&k>1)symmetry*=2n;
              }
              let i=a;
              for(let z=0;z<k;z++) {
                const j=degrees.length;degrees.push(2);lines.push([i,j]);i=j;
              }
              lines.push([i,b]);
            }
          });
          const fixed=stable.filter(p=>groups.every(([a,b],i)=>{
            const k=lengths[i].at(-1);
            return !k||p[a]===a&&p[b]===b||k===1&&p[a]===b&&p[b]===a;
          })).map(p=>p.concat(list(degrees.length-h).map(i=>i+h)));
          yield {degrees,groups:pairs(lines),autos:symmetry,fixed};
        }
        yield* fill(0,0,Math.floor((n-sum(ds.map(x=>extra[x])))/extra[2]));
      }
    }
    // A bridge separates two sides. Requiring two external legs in each
    // terminal bridge component is equivalent to this for every bridge.
    function bridgeLeaves(core) {
      const {degrees,groups}=core,ids=list(degrees.length),adj=ids.map(()=>[]);
      groups.forEach(([a,b,m],i)=>{if(a!==b){adj[a].push([b,i,m]);adj[b].push([a,i,m]);}});
      const seen=[],low=[],cuts=new Set();let clock=0;
      function walk(a,parent) {
        seen[a]=low[a]=++clock;
        for(const [b,i,m] of adj[a]) {
          if (i===parent)continue;
          if(!seen[b]) {
            walk(b,i);low[a]=Math.min(low[a],low[b]);
            if(m===1&&low[b]>seen[a])cuts.add(i);
          } else low[a]=Math.min(low[a],seen[b]);
        }
      }
      walk(0,-1);
      if(!cuts.size)return [];
      const left=new Set(ids),leaves=[];
      for(const root of left) {
        const part=[root];let bridges=0;left.delete(root);
        for(const i of part)for(const [j,id] of adj[i]) {
          if(cuts.has(id))bridges++;
          else if(left.delete(j))part.push(j);
        }
        if(bridges===1)leaves.push(part);
      }
      return leaves;
    }
    // Burnside's lemma on ordered vertex positions of the core. Each orbit
    // of parallel-edge bundles carries one multiset of directed species.
    // If an orbit returns with interchanged ends it must be self-conjugate.
    function transfer(core,p,leaves) {
      const units=[],unit=[],seen=new Set(),byPair=new Map();
      core.groups.forEach(([a,b],i)=>byPair.set(pair(a,b),i));
      for(let a=0;a<p.length;a++)if(unit[a]===undefined) {
        const sites=[];let b=a;
        do{sites.push(b);unit[b]=units.length;b=p[b];}while(b!==a);
        units.push({sites,v:a,d:core.degrees[a],size:sites.length,
          terminal:sites.length===1?leaves.findIndex(l=>l.includes(a)):-1,local:[],out:[],incoming:0});
      }
      for(const [id,[a,b,m]] of core.groups.entries()) {
        if(seen.has(id))continue;
        let i=a,j=b,k=0;
        do {
          seen.add(byPair.get(pair(i,j)));i=p[i];j=p[j];k++;
        } while(pair(i,j)!==pair(a,b));
        const u=units[unit[a]],v=units[unit[b]];
        if(u===v) {
          const kind=a===b?'loop':i!==a?'reverse':'pair';
          u.local.push({kind,m,r:(kind==='reverse'?2*k:k)/u.size});
        } else {
          u.out.push({kind:'edge',m,r:k/u.size,s:k/v.size,other:v});
          v.out.push({kind:'edge',m,r:k/v.size,s:k/u.size,other:u});
        }
      }
      const order=[],remaining=new Set(units);
      while(remaining.size) {
        const score=u=>10*u.incoming+3*u.local.length+(u.terminal!==-1?2:0)-u.d;
        const u=[...remaining].sort((x,y)=>score(y)-score(x))[0];
        u.index=order.length;order.push(u);remaining.delete(u);
        u.out=u.out.filter(e=>remaining.has(e.other));
        for(const e of u.out)e.other.incoming+=e.s*e.m;
        u.parts=u.local.concat(u.out);
        u.signature=[u.d,Number(u.size>1),...u.parts.map(e=>[e.kind,e.m,e.r,e.s].join(','))].join('|');
      }
      return order;
    }
    // Refine coloured neighbourhoods and individualize remaining ties. This
    // canonical form is used for emitted diagrams only, never for counting.
    function canonical(spec,modelOrCatalog) {
      const c=modelOrCatalog.byId?modelOrCatalog:catalog(modelOrCatalog);
      const {types,edges,ends}=spec,ids=list(types.length);
      const legs=types.map(id=>c.byId.get(id).slots);
      const ext=ids.map(()=>[]),adj=ids.map(()=>[]);
      ends.forEach(([v],i)=>ext[v].push(i));
      for(const [a,i,b,j] of edges) {
        adj[a].push([legs[a][i],b]);adj[b].push([legs[b][j],a]);
      }
      const base=types.map((type,i)=>type+'/'+key(ext[i]));
      function split(keys) {
        const lookup=new Map(distinct(keys).sort().map((k,i)=>[k,i]));
        return {colors:keys.map(x=>lookup.get(x)),n:lookup.size};
      }
      function refine(partition) {
        while(partition.n<ids.length) {
          const colors=partition.colors,tags=ids.map(i=>colors[i]+'|'+adj[i].map(([x,j])=>x+'@'+colors[j]).sort().join(','));
          const next=split(tags);
          if (next.n===partition.n)break;
          partition=next;
        }
        const {colors,n}=partition;
        if(n===ids.length) {
          const order=ids.slice().sort((a,b)=>colors[a]-colors[b]);
          return order.map(i=>base[i]+'/'+adj[i].map(([x,j])=>x+'@'+colors[j]).sort().join(',')).join(';');
        }
        const groups=list(n).map(()=>[]);
        ids.forEach(i=>groups[colors[i]].push(i));
        const cell=groups.filter(g=>g.length>1).sort((a,b)=>a.length-b.length)[0];
        let best=null;
        for(const i of cell) {
          const next=colors.slice();next[i]=n;
          const word=refine({colors:next,n:n+1});
          if(best===null||word<best)best=word;
        }
        return best;
      }
      return refine(split(base));
    }
    function enumerate(model,request,options={}) {
      const c=catalog(model),{vertices,external,flip,names}=c;
      const {loops,states,noSelf=false,mode='scatter'}=request;
      if(!vertices.length||!Number.isInteger(loops)||loops<0||loops>40||!Array.isArray(states)||states.length>80||
          !['scatter','connected','1pi'].includes(mode))throw Error('ループ数、外線、対象の範囲を確認してください。');
      const onepi=mode==='1pi',scatter=mode==='scatter';
      const n=states.length,all=states.map(external),bag=sorted(all.slice()),sizes=distinct(vertices.map(v=>v.slots.length));
      const labels=list(n).sort((i,j)=>all[i]-all[j]||i-j);
      const samples=[],collected=new Set(),limit=Math.max(0,Math.trunc(options.limit??400));
      let total=0n,checked=0,work=0,last=Date.now();
      const complete=()=>({count:total,samples,checked});
      function tick() {
        if (++work%16384)return;
        if(options.maxWork&&work>options.maxWork)throw Error('指定した計算量を超えました。');
        if (options.progress&&Date.now()-last>=240) {
          last=Date.now();options.progress({count:total,checked,generated:samples.length});
        }
      }
      if(n+2*loops<3||onepi&&loops===0&&!sizes.includes(n))return complete();
      const choose=list(n+1).map(i=>[1n]);
      for(let i=1;i<=n;i++)for(let k=1;k<=i;k++)choose[i].push((choose[i-1][k]||0n)+choose[i-1][k-1]);
      // Use only conservation laws respected by every enabled interaction.
      // The count itself always comes from incidence and field matching.
      const signed=names.flatMap(id=>[-1,0,1].map(flow=>({f:model.fields[id],id,flow})));
      const conserved=[],even=[];
      for(const a of [
        signed.map(({f,flow})=>Math.round(f.charge*3)*flow),
        signed.map(({f,flow})=>f.kind==='fermion'&&f.color?flow:0),
        ...['e','m','tau'].map(x=>signed.map(({id,flow})=>id===x||id==='n'+x?flow:0)),
        ...names.filter(id=>model.fields[id].antiTex).map(x=>signed.map(({id,flow})=>x===id?flow:0))
      ]) if(a.some(Boolean)&&vertices.every(v=>sum(v.slots.map(x=>a[x]))===0))conserved.push(a);
      for(const id of names) {
        if(model.fields[id].antiTex)continue;
        const x=c.codes.get(id);
        if(vertices.every(v=>v.slots.filter(t=>t===x).length%2===0))even.push(x);
      }
      const balances=new Map();
      function balance(items) {
        const k=key(items);
        if(!balances.has(k)) {
          const values=conserved.map(a=>sum(items.map(x=>a[x])));
          for(const x of even)values.push(items.filter(y=>y===x).length%2);
          balances.set(k,key(values));
        }
        return balances.get(k);
      }
      if(balance(bag)!==balance([]))return complete();

      // Partitions of a field multiset, retaining the binomial multiplicity
      // for distinct momentum labels. With anchor=true the least remaining
      // (species, external number) belongs to the first branch.
      const partCache=new Map();let cachedParts=0;
      function* partitions(items,min,max,anchor=false) {
        const length=items.length;
        if(min>max||min>length||max<0)return;
        if(min===length){yield {take:items,rest:[],ways:1n};return;}
        if(!max&&!anchor){yield {take:[],rest:items,ways:1n};return;}
        const id=key(items)+'/'+min+'/'+max+'/'+Number(anchor);
        const hit=partCache.get(id);if(hit){yield* hit;return;}
        const bins=[];
        for(const x of items) {
          if(!bins.length||bins.at(-1)[0]!==x)bins.push([x,1]);
          else bins.at(-1)[1]++;
        }
        function* go(i,left,take,rest,ways) {
          if(i===bins.length){yield {take,rest,ways};return;}
          const [x,size]=bins[i],fixed=Number(i===0&&anchor);
          const low=Math.max(fixed,min-take.length-left+size),high=Math.min(size,max-take.length);
          for (let k=low;k<=high;k++)
            yield* go(i+1,left-size,take.concat(Array(k).fill(x)),rest.concat(Array(size-k).fill(x)),ways*choose[size-fixed][k-fixed]);
        }
        const cache=[];
        for(const entry of go(0,length,[],[],1n)) {
          tick();
          if (cache.length<=1024)cache.push(entry);
          yield entry;
        }
        if(cachedParts<80000&&cache.length<=1024) {partCache.set(id,cache);cachedParts+=cache.length;}
      }
      function* assignments(items,take,anchor=false) {
        if(!take.length){yield [[],items];return;}
        if(take.length===items.length){yield [items,[]];return;}
        const want=new Map(),have=new Map();
        for(const x of take)want.set(x,(want.get(x)||0)+1);
        for(const i of items)have.set(all[i],(have.get(all[i])||0)+1);
        function* go(j,chosen,rest) {
          if(j===items.length){yield [chosen,rest];return;}
          const label=items[j],t=all[label],k=want.get(t)||0,capacity=have.get(t);
          have.set(t,capacity-1);
          if(k) {want.set(t,k-1);yield* go(j+1,chosen.concat(label),rest);want.set(t,k);}
          if(k<capacity&&!(anchor&&j===0))yield* go(j+1,chosen,rest.concat(label));
          have.set(t,capacity);
        }
        yield* go(0,[],[]);
      }
      const stemByType=new Map(),branchMemo=new Map(),forestMemo=new Map();
      for(const v of vertices)for(const x of distinct(v.ports)) {
        const t=flip(x);
        if(!stemByType.has(t))stemByType.set(t,[]);
        stemByType.get(t).push({id:v.id,ports:remove(v.ports,[x])});
      }
      const stems=t=>stemByType.get(t)||[];
      const branchCap=onepi?1:scatter?Math.max(1,n-2):n;
      function branch(t,items) {
        if (items.length===1)return t===items[0]?1n:0n;
        if(!items.length||items.length>branchCap||balance([t])!==balance(items))return 0n;
        const id=t+'/'+key(items);
        if(!branchMemo.has(id)) {
          let result=0n;
          for(const v of stems(t))result+=forest(v.ports,items);
          branchMemo.set(id,result);
        }
        return branchMemo.get(id);
      }
      function* splits(ports,items) {
        const last=ports.length===1;
        const lo=Math.max(1,items.length-(ports.length-1)*branchCap);
        const hi=Math.min(items.length-ports.length+1,branchCap);
        for (const {take,rest,ways} of partitions(items,lo,hi,true))for (const t of distinct(ports)) {
          const b=branch(t,take);
          if(!b)continue;
          const other=last?[]:remove(ports,[t]),f=last?1n:forest(other,rest);
          if(f)yield {take,rest,t,other,count:b*f*ways};
        }
      }
      function forest(ports,items) {
        if(ports.length===items.length)return key(ports)===key(items)?1n:0n;
        if(!ports.length||ports.length>items.length||items.length>ports.length*branchCap||
            balance(ports)!==balance(items))return 0n;
        if(ports.length===1)return branch(ports[0],items);
        const id=key(ports)+'/'+key(items);
        if(!forestMemo.has(id)) {
          tick();let result=0n;
          for(const choice of splits(ports,items))result+=choice.count;
          forestMemo.set(id,result);
        }
        return forestMemo.get(id);
      }
      function* emitForest(ports,items,ids) {
        if(ports.length===items.length) {
          if(key(ports)===key(items))yield ids.map((label,j)=>({t:ports[j],label}));
          return;
        }
        for(const a of splits(ports,items))for(const [sub,rest] of assignments(ids,a.take,true)) {
          function* emitChild() {
            if(sub.length===1) {yield {t:a.t,label:sub[0]};return;}
            for(const v of stems(a.t))if(forest(v.ports,a.take))
              for (const children of emitForest(v.ports,a.take,sub))yield {t:a.t,id:v.id,children};
          }
          for(const first of emitChild())for(const more of emitForest(a.other,a.rest,rest))yield [first,...more];
        }
      }
      // Compact diagram in vertex slot indices. Every free index is used
      // exactly once, either as an internal half-edge or a numbered state.
      function build(plan) {
        const types=[],edges=[],ends=new Array(n),available=[];
        function vertex(id) {
          types.push(id);available.push(c.byId.get(id).slots.slice());return types.length-1;
        }
        function port(i,x) {
          const j=available[i].indexOf(x);
          if(j<0)throw Error('頂点と場の割り当てが一致しません。');
          available[i][j]=null;return j;
        }
        function connect(a,b,t) {edges.push([a,port(a,t),b,port(b,flip(t))]);}
        function attach(i,children) {
          for(const child of children) {
            if(child.label!==undefined) ends[child.label]=[i,port(i,child.t)];
            else {
              const j=vertex(child.id);
              connect(i,j,child.t);attach(j,child.children);
            }
          }
        }
        for(const p of plan)vertex(p.id);
        for(const p of plan) {
          for(const [j,t] of p.links)connect(p.v,j,t);
          attach(p.v,p.children);
        }
        if(available.some(a=>a.some(t=>t!==null))||edges.length-types.length+1!==loops)
          throw Error('外線またはループの本数が一致しません。');
        return {types,edges,ends};
      }
      if(loops===0) {
        const root=all[0],others=labels.filter(x=>x!==0);
        const items=others.map(i=>all[i]);
        for(const v of vertices)if(v.ports.includes(root)) {
          const ports=remove(v.ports,[root]),k=forest(ports,items);
          if (!k)continue;
          total+=k;checked++;
          if(samples.length<limit)for(const children of emitForest(ports,items,others)) {
            const row={v:0,id:v.id,links:[],children:[{t:root,label:0},...children]};
            samples.push(build([row]));
            if(samples.length>=limit)break;
          }
        }
        return complete();
      }

      // For each unassigned bundle, place an unordered multiset of fields.
      // The same unordered choice determines the demands at its other end.
      const localCache=new Map();
      function choices(u,required) {
        const id=u.signature+'/'+key(required);
        const old=localCache.get(id);
        if(old)return old;
        const out=[];
        function place(k,ports,v,assign) {
          if(k===u.parts.length) {
            if (ports.length===v.slots.length-u.d) out.push({id:v.id,ports,assign});
            return;
          }
          const {kind,m,r}=u.parts[k];
          const eligible=kind==='loop'?ports.filter(t=>t<=flip(t)):ports;
          for (const x of selections(eligible,m)) {
            const conj=sorted(x.map(flip));
            if(kind==='reverse'&&key(x)!==key(conj))continue;
            const need=kind==='loop'||kind==='pair'?x.concat(conj):x;
            const rest=remove(ports,repeat(need,r));
            if(rest)place(k+1,rest,v,assign.concat([x]));
          }
        }
        for (const v of vertices) {
          if(v.ports.length<u.d||u.size>1&&v.ports.length!==u.d)continue;
          const ports=remove(v.ports,required);
          if(ports)place(0,ports,v,[]);
        }
        if(localCache.size<50000)localCache.set(id,out);
        return out;
      }
      function solver(units,leafCount) {
        const start={i:0,needs:units.map(()=>[]),items:bag,goals:Array(leafCount).fill(2)};
        const len=units.length,min=new Array(len+1).fill(0),max=min.slice();
        for(let i=len-1;i>=0;i--) {
          const u=units[i];
          const slots=sizes.filter(s=>s>=u.d&&(u.size===1||s===u.d)).map(s=>s-u.d);
          if(!slots.length)return null;
          min[i]=min[i+1]+Math.min(...slots);
          max[i]=max[i+1]+Math.max(...slots)*branchCap;
          u.memo=new Map();
          u.last=u.terminal>=0&&!units.slice(i+1).some(v=>v.terminal===u.terminal);
        }
        function* advance({i,needs,items,goals}) {
          const u=units[i],left=items.length;
          for(const a of choices(u,needs[i])) {
            tick();
            const width=a.ports.length;
            const lo=Math.max(width,left-max[i+1],u.last?goals[u.terminal]:0);
            const hi=Math.min(branchCap*width,left-min[i+1]);
            if(lo>hi)continue;
            let future;
            for(const split of partitions(items,lo,hi)) {
              const count=forest(a.ports,split.take);
              if(!count)continue;
              let nextGoal=goals;
              if(u.terminal>=0&&width) {
                nextGoal=goals.slice();
                nextGoal[u.terminal]=Math.max(0,goals[u.terminal]-split.take.length);
                if(sum(nextGoal)>split.rest.length)continue;
              }
              if(!future) {
                future=needs.slice();
                u.out.forEach((e,k)=>{
                  const at=e.other.index;
                  const wanted=repeat(a.assign[u.local.length+k].map(flip),e.s);
                  future[at]=sorted(future[at].concat(wanted));
                });
              }
              yield {a,take:split.take,multiplicity:count*split.ways,
                state:{i:i+1,needs:future,items:split.rest,goals:nextGoal}};
            }
          }
        }
        function count(state) {
          const {i,needs,items,goals}=state;
          if(i===len)return !items.length&&!sum(goals)?1n:0n;
          if(items.length<min[i]||items.length>max[i]||sum(goals)>items.length)return 0n;
          const k=needs.slice(i).map(key).join('/')+'|'+key(items)+'|'+key(goals),memo=units[i].memo;
          const known=memo.get(k);
          if(known!==undefined)return known;
          let value=0n;
          for(const step of advance(state))value+=step.multiplicity*count(step.state);
          if(memo.size<100000)memo.set(k,value);
          return value;
        }
        function* emit(state,ids,plan) {
          if(state.i===len){yield build(plan);return;}
          const u=units[state.i];
          for(const step of advance(state)) {
            if(!count(step.state))continue;
            const {a}=step,links=[];
            a.assign.forEach((ts,i)=>{
              const end=u.parts[i].other?.v??u.v;
              for(const t of ts)links.push([end,t]);
            });
            for(const [chosen,rest] of assignments(ids,step.take))
              for(const children of emitForest(a.ports,step.take,chosen)) {
                plan[u.v]={v:u.v,id:a.id,links,children};
                yield* emit(step.state,rest,plan);
              }
          }
        }
        return {value:count(start),materialize:()=>emit(start,labels,[])};
      }
      for(const core of cores(loops,n,sizes,noSelf,tick)) {
        tick();checked++;
        const leaves=mode==='connected'?[]:bridgeLeaves(core);
        if(onepi&&leaves.length||2*leaves.length>n)continue;
        // The identity gives diagrams on labelled positions. Extra fixed
        // points account for automorphisms, not the 1/S in the amplitude.
        let labelled=null,numerator=0n;
        for(const p of core.fixed) {
          const identity=p.every((j,i)=>i===j);
          const units=transfer(core,p,leaves);
          const result=solver(units,leaves.length);
          if(identity) {
            if(!result?.value){numerator=0n;break;}
            labelled=result;
          }
          numerator+=result?.value||0n;
        }
        if(!numerator)continue;
        if(!labelled||numerator%core.autos)throw Error('図の同型を除いた件数が整数になりませんでした。');
        const size=numerator/core.autos;
        total+=size;
        if (samples.length<limit) {
          const before=samples.length;
          const target=Number(size>BigInt(limit-before)?BigInt(limit-before):size);
          for(const spec of labelled.materialize()) {
            if(core.autos>1n) {
              const signature=canonical(spec,c);
              if(collected.has(signature))continue;
              collected.add(signature);
            }
            samples.push(spec);
            if(samples.length-before>=target)break;
          }
          if(samples.length-before!==target)throw Error('図の生成結果と独立に数えた件数が一致しません。');
        }
      }
      return complete();
    }
    return {enumerate,canonical};
  }
  function makeWorker() {
    const script='const gen=('+createEnumerator.toString()+')();'+
      'onmessage=({data:{model,request,limit}})=>{try{'+
      'const result=gen.enumerate(model,request,{limit,progress:p=>postMessage({progress:p})});'+
      'postMessage({result});}catch(e){postMessage({error:e.message});}}';
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    try {return new Worker(url);} finally {URL.revokeObjectURL(url);}
  }
  globalThis.FDGenerate={...createEnumerator(),makeWorker};
})();
