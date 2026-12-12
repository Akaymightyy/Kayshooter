// Waypoint grid + A* for open-air maps. Nodes are laid on a regular grid, dropped where a collider is in the way,
// and linked to neighbours that have a clear straight line. path() returns string-pulled waypoints.
export function buildNavGrid(colliders, { OX, x0, x1, z0, z1, step = 3, clear = 0.8 }) {
  const S = step;
  const NX = Math.floor((x1 - x0) / S) + 1, NZ = Math.floor((z1 - z0) / S) + 1;
  const wallBoxes = colliders.filter((c) => !c.door && !c.floorSlab && c.max.y > 1.0 && c.min.y < 1.2);
  const segBlocked = (ax, az, bx, bz) => {
    for (const c of wallBoxes) {
      if (c.gone) continue;
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dz = bz - az;
      let ok = true;
      for (const [o, d, mn, mx] of [[ax, dx, c.min.x - 0.3, c.max.x + 0.3], [az, dz, c.min.z - 0.3, c.max.z + 0.3]]) {
        if (Math.abs(d) < 1e-6) { if (o < mn || o > mx) { ok = false; break; } }
        else { let p = (mn - o) / d, q = (mx - o) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) { ok = false; break; } }
      }
      if (ok) return true;
    }
    return false;
  };
  const nodes = [], grid = new Array(NX * NZ).fill(-1);
  const inBox = (x, z, m) => { for (const c of wallBoxes) if (x > c.min.x - m && x < c.max.x + m && z > c.min.z - m && z < c.max.z + m) return true; return false; };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = x0 + i * S + OX, z = z0 + j * S;
    if (inBox(x, z, clear)) continue;
    grid[i * NZ + j] = nodes.length; nodes.push({ x, z, adj: [], i, j });
  }
  nodes.forEach((n, idx) => {
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const i = n.i + di, j = n.j + dj;
      if (i < 0 || i >= NX || j < 0 || j >= NZ) continue;
      const k = grid[i * NZ + j]; if (k < 0) continue;
      const o = nodes[k];
      if (segBlocked(n.x, n.z, o.x, o.z)) continue;
      n.adj.push(k); o.adj.push(idx);
    }
  });
  const clearLine = (ax, az, bx, bz) => !segBlocked(ax, az, bx, bz);
  const nearest = (x, z) => {
    const ci = Math.round((x - OX - x0) / S), cj = Math.round((z - z0) / S);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 4 && best < 0; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (i < 0 || i >= NX || j < 0 || j >= NZ) continue;
        if (r > 0 && Math.abs(i - ci) < r && Math.abs(j - cj) < r) continue;
        const k = grid[i * NZ + j]; if (k < 0) continue;
        const d = (nodes[k].x - x) ** 2 + (nodes[k].z - z) ** 2;
        if (d < bd && !segBlocked(x, z, nodes[k].x, nodes[k].z)) { bd = d; best = k; }
      }
    }
    if (best >= 0) return best;
    for (let k = 0; k < nodes.length; k++) { const d = (nodes[k].x - x) ** 2 + (nodes[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  };
  const path = (fx, fz, tx, tz) => {
    const s = nearest(fx, fz), g = nearest(tx, tz);
    if (s < 0 || g < 0) return [{ x: tx, z: tz }];
    const heap = [[0, s]], came = new Map(), gS = new Map([[s, 0]]), closed = new Set();
    const h = (i) => Math.hypot(nodes[i].x - nodes[g].x, nodes[i].z - nodes[g].z);
    const push = (f, i) => { heap.push([f, i]); let a = heap.length - 1; while (a > 0) { const p = (a - 1) >> 1; if (heap[p][0] <= heap[a][0]) break; [heap[p], heap[a]] = [heap[a], heap[p]]; a = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let a = 0; for (;;) { const l = 2 * a + 1, r = l + 1; let m = a; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === a) break; [heap[m], heap[a]] = [heap[a], heap[m]]; a = m; } } return top; };
    while (heap.length) {
      const cur = pop()[1];
      if (closed.has(cur)) continue;
      if (cur === g) {
        const pts = []; let n = cur;
        while (n !== undefined) { pts.push({ x: nodes[n].x, z: nodes[n].z }); n = came.get(n); }
        pts.reverse(); pts.push({ x: tx, z: tz });
        const out = []; let ax = fx, az = fz, i = 0;
        while (i < pts.length) {
          let j = pts.length - 1;
          while (j > i && !clearLine(ax, az, pts[j].x, pts[j].z)) j--;
          out.push(pts[j]); ax = pts[j].x; az = pts[j].z; i = j + 1;
        }
        return out;
      }
      closed.add(cur);
      for (const nb of nodes[cur].adj) {
        if (closed.has(nb)) continue;
        const tg = gS.get(cur) + Math.hypot(nodes[cur].x - nodes[nb].x, nodes[cur].z - nodes[nb].z);
        if (tg < (gS.get(nb) ?? Infinity)) { came.set(nb, cur); gS.set(nb, tg); push(tg + h(nb), nb); }
      }
    }
    return [{ x: tx, z: tz }];
  };
  const snap = (x, z) => { const n = nodes[nearest(x + OX, z)]; return [n.x, 0, n.z]; };
  return { nodes, path, clearLine, nearest, snap };
}
