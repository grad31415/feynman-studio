// Plain TikZ, independent of the DOM and of graph layout packages.
(() => {
  'use strict';

  const ink = {
    fermion: '285BDD', photon: 'E58916', vector: '8653D8',
    gluon: '109481', scalar: 'DB4471', graviton: '176C92'
  };
  const stroke = {
    fermion: 'solid',
    graviton: 'double=white,double distance=1.15pt,line width=.5pt,decorate,decoration={snake,amplitude=1.5pt,segment length=10pt}',
    scalar: 'dash pattern=on 3pt off 2.5pt',
    photon: 'decorate,decoration={snake,amplitude=1.65pt,segment length=7pt}',
    vector: 'decorate,decoration={snake,amplitude=1.65pt,segment length=7pt}',
    gluon: 'decorate,decoration={coil,aspect=.65,amplitude=2.8pt,segment length=4.5pt}'
  };
  const libraries = 'arrows.meta,decorations.markings,decorations.pathmorphing';
  const arrow = 'postaction={decorate,decoration={markings,mark=at position .5 with ' +
    '{\\arrow[xshift=2.6pt]{Triangle[length=5.2pt,width=4.6pt]}}}}';

  // Offsets are in screen coordinates. TikZ anchors indicate the corner nearest
  // the line, so that each label extends *away* from its endpoint or midpoint.
  function anchor(dx, dy) {
    const n = Math.round(4 * Math.atan2(dy, dx) / Math.PI);
    return ['west', 'north west', 'north', 'north east', 'east',
      'south east', 'south', 'south west'][(n + 8) % 8];
  }

  function tikz(model, graph, options = {}) {
    const { showLabels = true, showMomenta = true, colors = false, momenta = {} } = options;
    const { nodes, edges } = graph;
    const origin = nodes[0] || graph.wires?.[0]?.ends[0] || { x: 0, y: 0 };
    // Keep even very spread-out diagrams within a normal LaTeX text block.
    const all = nodes.flatMap(n => [n, ...n.ends]).concat((graph.wires||[]).flatMap(w=>w.ends));
    const span = axis => Math.max(...all.map(p => p[axis])) - Math.min(...all.map(p => p[axis]));
    const units = Math.max(75, span('x') / 11, span('y') / 15, ...edges.map(e => Math.abs(e.bend) / 12));
    const cm = px => Number((px / units).toFixed(3));
    const at = (x, y) => '(' + cm(x - origin.x) + ',' + cm(origin.y - y) + ')';
    const types = new Map(model.vertices.map(v => [v.id, v]));
    const byId = new Map(nodes.map(n => [n.id, n]));
    // Never interpolate IDs from saved files into TeX commands or node names.
    const name = new Map(nodes.map((n, i) => [n.id, '(v' + (i + 1) + ')']));
    const used = new Map(nodes.map(n => [n.id, new Set()]));
    const selfLoops = new Map();
    const kinds = new Set();
    const lines = [], labels = [];
    let hasArrow = false;

    function draw(field, flow, path, comment) {
      kinds.add(field.kind);
      hasArrow ||= !!flow;
      // A second marking decoration on an already decorated (W) path can
      // overflow pgf's coordinate arithmetic. Mark the underlying path instead.
      const separate = flow && field.kind === 'vector';
      lines.push('  \\draw[fd ' + field.kind + (flow && !separate ? ',fd arrow' : '') + '] ' +
        path + ';' + (comment ? ' % ' + comment : ''));
      if (separate) lines.push('  \\path[fd arrow' + (colors ? ',color=fdvector' : '') + '] ' + path + ';');
    }

    function label(position, alignment, particle, momentum, internal) {
      const symbol = showLabels ? particle : '';
      const p = (internal ? options.internal || showMomenta : showMomenta) ? momentum : '';
      if (!symbol && !p) return;
      const text = symbol && p ? symbol + '(' + p + ')' : symbol || p;
      labels.push('  \\node[anchor=' + alignment + ',inner sep=' +
        (internal ? '4pt' : '2pt') + '] at ' + position + ' {$' + text + '$};');
    }

    function flowArrow(x, y, ux, uy, length, side, incoming) {
      const d = Math.min(21, length * .23) * (incoming ? -1 : 1);
      const start = at(x - ux*d - uy*side*14, y - uy*d + ux*side*14);
      const end = at(x + ux*d - uy*side*14, y + uy*d + ux*side*14);
      const colour = colors ? ',black!65' : '';
      lines.push('  \\draw[line width=.45pt,-{Stealth[length=3pt]}' + colour + '] ' + start + ' -- ' + end + ';');
    }
    for (const [i,{ id, a, b, bend = 0 }] of edges.entries()) {
      used.get(a.node).add(a.port);
      used.get(b.node).add(b.port);
      const start = byId.get(a.node), end = byId.get(b.node);
      const leg = types.get(start.type).legs[a.port];
      const field = model.fields[leg.field];
      const momentum = Object.hasOwn(momenta, id) ? momenta[id] : options.internal ? 'q_{' + (i + 1) + '}' : '';
      const reverse = leg.flow === -1;
      const from = name.get(a.node), to = name.get(b.node);
      if (start === end) {
        const count = selfLoops.get(start) || 0;
        selfLoops.set(start, count + 1);
        const r = 50 + Math.floor(count / 2) * 24;
        const side = count % 2 ? 1 : -1;
        const initial = side * 90;
        draw(field, leg.flow, from + ' arc[start angle=' + initial + ',delta angle=' +
          (reverse ? 360 : -360) + ',radius=' + cm(r) + 'cm]');
        label(at(start.x, start.y + side * r * 2), anchor(0, side), field.id === 'W' ? 'W' : field.tex, momentum, true);
        if (options.arrows && options.internal) flowArrow(start.x,start.y+side*2*r,-side,0,r*2,1,false);
        continue;
      }
      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length, ny = dx / length;
      const mx = (start.x + end.x) / 2, my = (start.y + end.y) / 2;
      const cx = mx + nx * bend, cy = my + ny * bend;
      let path = ' -- ';
      if (bend) {
        // Exact degree elevation of the editor's quadratic Bézier to a cubic.
        const control = p => at((p.x + 2 * cx) / 3, (p.y + 2 * cy) / 3);
        path = ' .. controls ' + control(reverse ? end : start) + ' and ' +
          control(reverse ? start : end) + ' .. ';
      }
      draw(field, leg.flow, reverse ? to + path + from : from + path + to);
      const side = Math.sign(bend) || (ny > 0 || (ny === 0 && nx < 0) ? -1 : 1);
      if (options.arrows && options.internal) flowArrow((mx+cx)/2,(my+cy)/2,ny,-nx,length,-side,false);
      label(at((mx + cx) / 2, (my + cy) / 2), anchor(side * nx, side * ny),
        field.id === 'W' ? 'W' : field.tex, momentum, true);
    }

    for (const w of graph.wires||[]) {
      if (w.anchor) used.get(w.anchor.node).add(w.anchor.port);
      const field=model.fields[w.field];
      const [a,b]=[0,1].map(i=>globalThis.FDGraph.wirePoint(graph,w,i));
      draw(field,field.antiTex?1:0,at(a.x,a.y)+' -- '+at(b.x,b.y),'propagator');
      label(at((a.x+b.x)/2,(a.y+b.y)/2),'south',field.id==='W'?'W':field.tex,'q',true);
    }
    for (const node of nodes) {
      const type = types.get(node.type);
      type.legs.forEach((leg, port) => {
        if (used.get(node.id).has(port)) return;
        const e = node.ends[port], field = model.fields[leg.field];
        const point = at(e.x, e.y), vertex = name.get(node.id);
        const anti = leg.flow && leg.flow === (e.incoming ? 1 : -1);
        const particle = anti && field.antiTex ? field.antiTex : field.tex;
        const p = 'p_{' + Number(e.number) + '}';
        draw(field, leg.flow, leg.flow === -1 ? point + ' -- ' + vertex : vertex + ' -- ' + point,
          e.incoming ? 'incoming' : 'outgoing');
        if (options.arrows) {
          const dx=e.x-node.x,dy=e.y-node.y,length=Math.hypot(dx,dy)||1;
          flowArrow((node.x+e.x)/2,(node.y+e.y)/2,dx/length,dy/length,length,
            (dx>=0?1:-1)*(dy>0?1:-1),e.incoming);
        }
        label(point, anchor(e.x - node.x, e.y - node.y), particle, p, false);
      });
    }

    const styles = ['x=1cm,y=1cm,line width=.75pt,line cap=round,line join=round,font=\\small'];
    for (const k of kinds) {
      styles.push('fd ' + k + '/.style={' + (colors ? 'color=fd' + k + ',' : '') + stroke[k] + '}');
    }
    if (hasArrow) styles.push('fd arrow/.style={' + arrow + '}');
    const output = [
      '% \\usepackage{tikz}',
      '% \\usetikzlibrary{' + libraries + '}',
      '\\begin{tikzpicture}[\n  ' + styles.join(',\n  ') + '\n]'
    ];
    if (colors) for (const k of kinds) output.push('  \\definecolor{fd' + k + '}{HTML}{' + ink[k] + '}');
    for (const n of nodes) output.push('  \\coordinate ' + name.get(n.id) + ' at ' + at(n.x, n.y) + ';');
    output.push(...lines);
    for (const n of nodes) output.push('  \\fill ' + name.get(n.id) + ' circle[radius=1.65pt];');
    output.push(...labels, '\\end{tikzpicture}');
    return output.join('\n');
  }

  function document(model, graph, options) {
    return [
      '\\documentclass[border=5pt]{standalone}',
      '\\usepackage{tikz}',
      '\\usetikzlibrary{' + libraries + '}',
      '\\begin{document}',
      tikz(model, graph, options).replace(/^% .*\n/gm, ''),
      '\\end{document}', ''
    ].join('\n');
  }

  globalThis.FDExport = { tikz, document };
})();
