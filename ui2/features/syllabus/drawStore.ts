// TKT-0464: marks drawn on a syllabus picture, kept on this device for the signed-in person (the same place the topic tags are kept).
// Points are fractions of the picture (0 to 1), so a mark stays on its line whatever size the picture is shown at.
import type { Stroke, Tool } from "@/ui2/lib/annotate";

export const drawKey = (userId: string, filename: string, image: string) => `u2.syl.draw:${userId}:${filename}:${image}`;

const TOOL_SET = new Set<Tool>(["pen", "highlight", "box", "arrow"]);
const isPoint = (p: unknown): p is { x: number; y: number } => !!p && typeof (p as { x: unknown }).x === "number" && typeof (p as { y: unknown }).y === "number";

export function parseStrokes(raw: string | null): Stroke[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((s) => s && TOOL_SET.has(s.tool) && typeof s.color === "string" && Array.isArray(s.points) && s.points.length > 0 && s.points.every(isPoint)) : [];
  } catch {
    return [];
  }
}

export const toPixels = (s: Stroke, width: number, height: number): Stroke => ({ ...s, points: s.points.map((p) => ({ x: p.x * width, y: p.y * height })) });
export const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** Distance from point (px, py) to the segment a-b, all in the same units. */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}

/**
 * TKT-0555/0556: does the eraser at (x, y) touch this mark? Points are fractions of the picture, so the check is done in pixels (width, height of the shown picture)
 * with a radius in pixels. A pen or highlighter line is touched along its path, a box along its four edges, an arrow along its line.
 */
export function strokeTouched(s: Stroke, x: number, y: number, width: number, height: number, radius: number): boolean {
  const px = x * width, py = y * height;
  const pts = s.points.map((p) => ({ x: p.x * width, y: p.y * height }));
  if (!pts.length) return false;
  if (pts.length === 1) return Math.hypot(px - pts[0]!.x, py - pts[0]!.y) <= radius;
  if (s.tool === "box") {
    const a = pts[0]!, b = pts[pts.length - 1]!;
    const corners = [[a.x, a.y], [b.x, a.y], [b.x, b.y], [a.x, b.y]] as const;
    return corners.some((c, i) => { const n = corners[(i + 1) % 4]!; return segDist(px, py, c[0], c[1], n[0], n[1]) <= radius; });
  }
  if (s.tool === "arrow") return segDist(px, py, pts[0]!.x, pts[0]!.y, pts[pts.length - 1]!.x, pts[pts.length - 1]!.y) <= radius;
  for (let i = 1; i < pts.length; i++) if (segDist(px, py, pts[i - 1]!.x, pts[i - 1]!.y, pts[i]!.x, pts[i]!.y) <= radius) return true;
  return false;
}
