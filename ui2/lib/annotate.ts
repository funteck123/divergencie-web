// TKT-0459: the drawing on a ticket picture. Strokes are kept in picture pixels, so the saved picture is sharp whatever size it was drawn at.
export type Tool = "pen" | "highlight" | "box" | "arrow" | "eraser";
export interface Point { x: number; y: number }
export interface Stroke { tool: Tool; color: string; points: Point[] }

/** A pointer position on the screen as a position on the picture, kept inside the picture. */
export function toPicturePoint(clientX: number, clientY: number, shown: { left: number; top: number; width: number; height: number }, width: number, height: number): Point {
  const x = shown.width ? ((clientX - shown.left) / shown.width) * width : 0;
  const y = shown.height ? ((clientY - shown.top) / shown.height) * height : 0;
  return { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
}

export const lineWidthFor = (pictureWidth: number) => Math.max(3, Math.round(pictureWidth / 320));

/** `under` is the untouched picture: the eraser paints it back over the marks, so it can never rub out the picture itself. */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, width: number, under?: CanvasPattern | null) {
  const first = s.points[0];
  const last = s.points[s.points.length - 1];
  if (!first || !last) return;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // TKT-0464: a highlighter is a wide, see-through pen, so the words stay readable under it.
  const marker = s.tool === "highlight";
  ctx.globalAlpha = marker ? 0.35 : 1;
  if (marker) ctx.lineWidth = width * 5;
  const rubber = s.tool === "eraser";
  if (rubber) {
    if (!under) return;
    ctx.strokeStyle = under;
    ctx.lineWidth = width * 7;
  }
  ctx.beginPath();
  if (s.tool === "box") {
    ctx.strokeRect(first.x, first.y, last.x - first.x, last.y - first.y);
    return;
  }
  ctx.moveTo(first.x, first.y);
  if (s.tool === "pen" || marker || rubber) for (const p of s.points.slice(1)) ctx.lineTo(p.x, p.y);
  else ctx.lineTo(last.x, last.y);
  if (s.points.length === 1) ctx.lineTo(first.x + 0.1, first.y);
  ctx.stroke();
  if (s.tool === "arrow" && s.points.length > 1) {
    const angle = Math.atan2(last.y - first.y, last.x - first.x);
    const head = width * 4;
    ctx.beginPath();
    ctx.moveTo(last.x + Math.cos(angle) * width, last.y + Math.sin(angle) * width);
    ctx.lineTo(last.x - head * Math.cos(angle - Math.PI / 6), last.y - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(last.x - head * Math.cos(angle + Math.PI / 6), last.y - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
