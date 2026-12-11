// The shared annotation toolkit (TKT-0561, TKT-0562). Views import from here only.
export { AnnotCanvas, type AnnotCanvasProps } from "./AnnotCanvas";
export { Toolbar, type ToolbarProps } from "./Toolbar";
export { useAnnotations, type UseAnnotationsOptions } from "./useAnnotations";
export { LocalAnnotStore, pdfLegacy, syllabusLegacy, type AnnotStore, type KeyValue, type LegacySource } from "./store";
export { paintMarks, readColours, readFont } from "./paint";
export { tokenPx, type AnnotDoc, type Colour, type Mark, type Tool, type Width } from "./model";
