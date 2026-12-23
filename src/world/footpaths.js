import { waterAt } from './water.js';
// Sample each street once. Short links join crossings and the ends of adjacent lanes.
export function streetNetwork(curves, sameBank) {
  const nodes = [], buckets = new Map(), lines = new Map(), paths = new Map();
  const cell = 4;
  function link(a,b) {
    const cost = Math.hypot(a.x-b.x, a.z-b.z);
    a.edges.push([b,cost]);
    b.edges.push([a,cost]);
  }
  for (const [route, curve] of curves) {
    if (!Array.isArray(curve) && curve.getLength() < 0.001) continue;
    const points = Array.isArray(curve) ? curve : curve.getSpacedPoints(Math.max(1, Math.ceil(curve.getLength() / 1.2)));
    const line = [];
    lines.set(route,line);
    for (const [index, p] of points.entries()) {
      const ordinaryDistrict = typeof route === 'number' && route >= 6 || typeof route === 'string' && (route.startsWith('link') || route.startsWith('hall'));
      if (ordinaryDistrict && waterAt(p.x,p.z,.5)) { line.push(null); continue; }
      const node = { x:p.x, z:p.z, route, id:nodes.length, edges:[], end:index===0 || index===points.length-1 };
      if (index && line[index-1]) link(line[index-1], node);
      const cx = Math.floor(p.x/cell), cz = Math.floor(p.z/cell);
      for (let dx=-1; dx<=1; dx++) for (let dz=-1; dz<=1; dz++) {
        for (const other of buckets.get((cx+dx)+','+(cz+dz)) ?? []) {
          if (route === other.route || !sameBank(node,other)) continue;
          if (Math.hypot(node.x-other.x,node.z-other.z) <= (node.end || other.end ? 3.9 : 1.1)) link(node,other);
        }
      }
      const key = cx+','+cz;
      if (!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(node);
      nodes.push(node);
      line.push(node);
    }
  }
  const nearestByPosition = new Map();
  function nearest(place) {
    const line = lines.get(place.route);
    if (line && Number.isFinite(place.progress)) {
      const index=Math.max(0,Math.min(line.length-1,Math.round(place.progress*(line.length-1))));
      if (line[index]) return line[index];
      return line.filter(Boolean).sort((a,b)=>Math.hypot(a.x-place.x,a.z-place.z)-Math.hypot(b.x-place.x,b.z-place.z))[0];
    }
    const key = place.x+','+place.z;
    if (nearestByPosition.has(key)) return nearestByPosition.get(key);
    let best, distance = Infinity;
    for (const node of nodes) {
      const d = (node.x-place.x)**2+(node.z-place.z)**2;
      if (d < distance && sameBank(node,place)) { best = node; distance = d; }
    }
    nearestByPosition.set(key,best);
    return best;
  }
  function directions(goal) {
    if (paths.has(goal)) return paths.get(goal);
    const next = new Map(), dist = new Map([[goal,0]]), queue = [[0,goal]];
    function push(item) {
      let i = queue.length;
      queue.push(item);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (queue[parent][0] <= item[0]) break;
        queue[i] = queue[parent]; i = parent;
      }
      queue[i] = item;
    }
    function pop() {
      const first = queue[0], last = queue.pop();
      if (queue.length) {
        let i = 0;
        while (i * 2 + 1 < queue.length) {
          let child = i * 2 + 1;
          if (child + 1 < queue.length && queue[child + 1][0] < queue[child][0]) child++;
          if (queue[child][0] >= last[0]) break;
          queue[i] = queue[child]; i = child;
        }
        queue[i] = last;
      }
      return first;
    }
    while (queue.length) {
      const [current,here] = pop();
      if (current > dist.get(here)) continue;
      for (const [adj,cost] of here.edges) {
        const d = current + cost;
        if (d + 0.00001 >= (dist.get(adj) ?? Infinity)) continue;
        dist.set(adj,d);
        next.set(adj,here);
        push([d,adj]);
      }
    }
    const tree = {next,dist};
    paths.set(goal,tree);
    return tree;
  }
  return function commute(home, site, summaryOnly=false) {
    let node = nearest(home);
    const goal = nearest(site);
    if (!node || !goal) return null;
    const {next,dist} = directions(goal);
    if (node !== goal && !next.has(node)) return null;
    // Simulation only needs the street distance and the two unpaved approaches.
    if (summaryOnly) {
      const end=site.center ?? site;
      const access=[];
      let sand=0;
      for (const [a,b] of [[home,node],[goal,end]]) {
        const d=Math.hypot(a.x-b.x,a.z-b.z);
        if (d<.001) continue;
        sand+=d;
        access.push([a.x,a.z,b.x,b.z]);
      }
      const length=dist.get(node)+sand;
      return length ? {length,sand,access} : null;
    }
    const points = [home], lengths = [0];
    function add(p) {
      const prev = points.at(-1), d = Math.hypot(p.x-prev.x,p.z-prev.z);
      if (d < 0.001) return;
      points.push(p);
      lengths.push(lengths.at(-1)+d);
    }
    add(node);
    while (node !== goal) { node = next.get(node); add(node); }
    add(site.center ?? site);
    const length = lengths.at(-1);
    if (!length) return null;
    const sand = points.reduce((sum,p,i)=>sum+(i && (!p.edges || !points[i-1].edges) ? lengths[i]-lengths[i-1] : 0),0);
    const access = [];
    for (let i=1;i<points.length;i++) if (!points[i].edges || !points[i-1].edges) {
      const a=points[i-1],b=points[i];
      access.push([a.x,a.z,b.x,b.z]);
    }
    return { length, sand, access, sample(fraction) {
      const d = Math.max(0,Math.min(1,fraction))*length;
      let lo = 1, hi = lengths.length-1;
      while (lo < hi) {
        const mid = (lo+hi)>>1;
        if (lengths[mid] < d) lo=mid+1; else hi=mid;
      }
      const a=points[lo-1], b=points[lo], k=(d-lengths[lo-1])/(lengths[lo]-lengths[lo-1]);
      const onStreet = a.edges && b.edges && (a.route >= 6 || String(a.route).startsWith('link'));
      return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,heading:Math.atan2(b.x-a.x,b.z-a.z),onStreet};
    }};
  };
}
