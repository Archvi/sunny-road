// Pure closed-loop scenic track spline (1 unit = 1m, Y-up, -Z forward).
// Zero Three.js dependency so headless sims and tests can import directly.

export const DEFAULT_WAYPOINTS = [
  { x: 0, z: 0 },
  { x: 0, z: -48 },
  { x: 26, z: -86 },
  { x: 74, z: -90 },
  { x: 112, z: -56 },
  { x: 108, z: -4 },
  { x: 76, z: 34 },
  { x: 88, z: 82 },
  { x: 52, z: 116 },
  { x: 4, z: 104 },
  { x: -16, z: 58 },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export function createTrack(waypoints = DEFAULT_WAYPOINTS, opts = {}) {
  const samplesPerSegment = opts.samplesPerSegment ?? 24;
  const roadWidth = opts.roadWidth ?? 10.5;
  const n = waypoints.length;
  const raw = [];

  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
      });
    }
  }

  // Compute arc-length table and tangents
  const count = raw.length;
  const pts = [];
  let totalLength = 0;
  for (let i = 0; i < count; i++) {
    const cur = raw[i];
    const next = raw[(i + 1) % count];
    const prev = raw[(i - 1 + count) % count];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Heading such that forward = (-sin(h), -cos(h)) aligns with Three.js -Z forward
    const heading = Math.atan2(-tx, -tz);
    pts.push({
      x: cur.x,
      z: cur.z,
      tx,
      tz,
      // Right vector (+X when facing -Z): (-tz, tx)
      rx: -tz,
      rz: tx,
      heading,
      s: totalLength,
    });
    totalLength += Math.hypot(next.x - cur.x, next.z - cur.z);
  }

  function wrapS(s) {
    let r = s % totalLength;
    if (r < 0) r += totalLength;
    return r;
  }

  function sampleAtDistance(s) {
    const ws = wrapS(s);
    // Binary search on pts[i].s
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].s <= ws) lo = mid;
      else hi = mid - 1;
    }
    const i0 = lo;
    const i1 = (lo + 1) % count;
    const p0 = pts[i0];
    const p1 = pts[i1];
    const segLen = i1 === 0 ? totalLength - p0.s : p1.s - p0.s;
    const f = segLen > 1e-6 ? (ws - p0.s) / segLen : 0;

    const x = p0.x + (p1.x - p0.x) * f;
    const z = p0.z + (p1.z - p0.z) * f;
    let tx = p0.tx + (p1.tx - p0.tx) * f;
    let tz = p0.tz + (p1.tz - p0.tz) * f;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    return {
      x,
      z,
      tx,
      tz,
      rx: -tz,
      rz: tx,
      heading: Math.atan2(-tx, -tz),
      s: ws,
    };
  }

  function closestPoint(x, z) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const p = pts[bestIdx];
    const dx = x - p.x;
    const dz = z - p.z;
    // Project onto tangent for sub-sample s
    const along = dx * p.tx + dz * p.tz;
    const sample = sampleAtDistance(p.s + along);
    const sdx = x - sample.x;
    const sdz = z - sample.z;
    const lateral = sdx * sample.rx + sdz * sample.rz;
    return {
      ...sample,
      lateral,
      distance: Math.abs(lateral),
    };
  }

  // Compute signed turn angle ahead between [s + near, s + far].
  // Positive = left turn (+Y rotation in Three.js), Negative = right turn.
  function lookaheadTurn(s, nearDist = 10, farDist = 30) {
    const a = sampleAtDistance(s + nearDist);
    const b = sampleAtDistance(s + farDist);
    let diff = b.heading - a.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  return {
    pts,
    totalLength,
    roadWidth,
    wrapS,
    sampleAtDistance,
    closestPoint,
    lookaheadTurn,
  };
}
