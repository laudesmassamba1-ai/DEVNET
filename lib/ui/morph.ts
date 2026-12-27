/**
 * La métamorphose d'une icône en une autre.
 *
 * Chaque dessin est relevé en lignes de points, à pas constant ; les lignes
 * des deux dessins sont appariées par proximité, tournées pour que chaque
 * point ait le trajet le plus court, puis interpolées. Un trait en trop naît
 * du trait le plus proche, ou s'y résorbe. Aucun dessin n'a donc besoin
 * d'être préparé pour se transformer en un autre.
 */
export type Line = { points: [number, number][]; closed: boolean };
export type Shape = { tag: string; attrs: Record<string, string | number> };

const POINTS = 28;
const SVG = "http://www.w3.org/2000/svg";
const cache = new Map<string, Line[]>();
let bench: SVGSVGElement | null = null;

function resample(raw: [number, number][]): Line {
  const closed = raw.length > 3 && Math.hypot(raw[0][0] - raw.at(-1)![0], raw[0][1] - raw.at(-1)![1]) < 0.6;
  const at = [0];
  for (let i = 1; i < raw.length; i++) at.push(at[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = at.at(-1)!;
  const points: [number, number][] = [];
  let k = 0;
  for (let i = 0; i < POINTS; i++) {
    const want = (total * i) / (POINTS - 1);
    while (k < at.length - 2 && at[k + 1] < want) k++;
    const span = at[k + 1] - at[k] || 1;
    const t = raw.length > 1 ? Math.min(1, Math.max(0, (want - at[k]) / span)) : 0;
    const a = raw[k];
    const b = raw[k + 1] ?? a;
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { points, closed };
}

/** Les lignes d'un dessin, relevées une fois. */
export function linesOf(name: string, shapes: Shape[]): Line[] {
  const known = cache.get(name);
  if (known) return known;
  if (!bench) {
    bench = document.createElementNS(SVG, "svg");
    bench.setAttribute("viewBox", "0 0 24 24");
    bench.setAttribute("aria-hidden", "true");
    bench.style.cssText = "position:fixed;width:24px;height:24px;left:-99px;top:0;visibility:hidden;pointer-events:none";
    document.body.append(bench);
  }
  const lines: Line[] = [];
  for (const { tag, attrs } of shapes) {
    const node = document.createElementNS(SVG, tag) as SVGGeometryElement;
    for (const [key, value] of Object.entries(attrs)) if (key !== "pathLength") node.setAttribute(key, String(value));
    bench.append(node);
    const length = node.getTotalLength();
    const steps = Math.max(6, Math.ceil(length / 0.5));
    let run: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const p = node.getPointAtLength((length * i) / steps);
      const prev = run.at(-1);
      // Un saut plus long que le pas : le tracé a levé le crayon.
      if (prev && Math.hypot(p.x - prev[0], p.y - prev[1]) > (length / steps) * 1.8) {
        lines.push(resample(run));
        run = [];
      }
      run.push([p.x, p.y]);
    }
    if (run.length > 0) lines.push(resample(run));
    node.remove();
  }
  cache.set(name, lines);
  return lines;
}

const middle = (line: Line): [number, number] => {
  const sum = line.points.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return [sum[0] / POINTS, sum[1] / POINTS];
};
const gap = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** L'ordre des points de `b` qui fait le moins de chemin depuis `a`. */
function align(a: Line, b: Line): [number, number][] {
  const tries: [number, number][][] = [b.points, [...b.points].reverse()];
  if (a.closed && b.closed) {
    for (const base of [b.points, [...b.points].reverse()]) {
      for (let shift = 2; shift < POINTS; shift += 2) {
        const ring = base.slice(0, -1);
        const turned = [...ring.slice(shift), ...ring.slice(0, shift)];
        tries.push([...turned, turned[0]]);
      }
    }
  }
  let best = tries[0];
  let least = Infinity;
  for (const one of tries) {
    let cost = 0;
    for (let i = 0; i < POINTS; i++) cost += gap(a.points[i], one[i]) ** 2;
    if (cost < least) {
      least = cost;
      best = one;
    }
  }
  return best;
}

export type Pair = [from: [number, number][], to: [number, number][]];

export function pairs(from: Line[], to: Line[]): Pair[] {
  const out: Pair[] = [];
  const freeA = new Set(from);
  const freeB = new Set(to);
  const all = from.flatMap((a) => to.map((b) => ({ a, b, d: gap(middle(a), middle(b)) }))).sort((x, y) => x.d - y.d);
  for (const { a, b } of all) {
    if (!freeA.has(a) || !freeB.has(b)) continue;
    freeA.delete(a);
    freeB.delete(b);
    out.push([a.points, align(a, b)]);
  }
  const nearest = (line: Line, pool: Line[]) =>
    pool.map((other) => middle(other)).sort((x, y) => gap(middle(line), x) - gap(middle(line), y))[0] ?? middle(line);
  for (const a of freeA) out.push([a.points, a.points.map(() => nearest(a, to))]);
  for (const b of freeB) out.push([b.points.map(() => nearest(b, from)), b.points]);
  return out;
}

export function drawPairs(list: Pair[], t: number): string {
  return list
    .map(([a, b]) => a.map((p, i) => `${i ? "L" : "M"}${(p[0] + (b[i][0] - p[0]) * t).toFixed(2)} ${(p[1] + (b[i][1] - p[1]) * t).toFixed(2)}`).join(""))
    .join("");
}
