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
