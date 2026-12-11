"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/ui2/components/Button";
import { AnnotCanvas, Toolbar, syllabusLegacy, useAnnotations } from "@/ui2/components/annotate";
import { DEFAULT_SCOPE } from "@/ui2/components/annotate/model";

/**
 * A syllabus picture the person can mark: their marks stay on it, and drawing is only on while they ask for it, so the page still scrolls normally.
 * The drawing itself is the shared annotation toolkit (ui2/components/annotate). Marks drawn before the toolkit, saved under storeKey in the old
 * format, are read once through the toolkit's one-way loader.
 */
export function DrawableImage({ src, alt, storeKey, className }: { src: string; alt: string; storeKey: string; className?: string }) {
  const [drawing, setDrawing] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const image = useRef<HTMLImageElement | null>(null);
  const [legacy] = useState(() => [syllabusLegacy(storeKey)]);
  const a = useAnnotations({ docKey: storeKey, legacy, undoKey: drawing });

  useEffect(() => {
    const img = image.current;
    if (!img) return;
    const measure = () => setSize({ w: img.clientWidth, h: img.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(img);
    img.addEventListener("load", measure);
    return () => { watch.disconnect(); img.removeEventListener("load", measure); };
  }, []);

  useEffect(() => {
    if (!drawing) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setDrawing(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [drawing]);

  return (
    <div className="u2-draw" role="group" aria-label={`Drawing tools for ${alt}`}>
      <div className="u2-draw__bar">
        <Button size="sm" variant={drawing ? "primary" : "ghost"} aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>{drawing ? "Done drawing" : "Draw on this"}</Button>
        {drawing && (
          <Toolbar
            label={`Annotation tools for ${alt}`}
            tool={a.tool} onTool={a.setTool}
            colour={a.colour} onColour={a.setColour}
            width={a.width} onWidth={a.setWidth}
            canUndo={a.canUndo} onUndo={a.undo}
            canClear={a.total > 0} onClear={() => a.clear(DEFAULT_SCOPE)}
          />
        )}
        {drawing && <span className="u2-muted u2-draw__note">Saved on this device.</span>}
      </div>
      <div className="u2-draw__stage">
        {/* eslint-disable-next-line @next/next/no-img-element -- served by the Syllabus Viewer through our proxy */}
        <img ref={image} className={className} src={src} alt={alt} loading="lazy" />
        {size.w > 0 && (
          <div className="u2-draw__layer">
            <AnnotCanvas
              w={size.w} h={size.h}
              marks={a.marksOf(DEFAULT_SCOPE)}
              tool={drawing ? a.tool : "pan"} colour={a.colour} width={a.width} textSize={a.textSize}
              {...a.handlersFor(DEFAULT_SCOPE)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
