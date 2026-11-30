# DC Whiteboard: change list (to carry into the MSAHub whiteboard)

DC Whiteboard started from the MSAHub page `study/pages/whiteboard.html`. Each entry says what was wrong, what changed, and the code to look for in `public/whiteboard.html`.

## 1 Dec 2026 (TKT-0469, part 1)
| Problem | Change | Look for |
|---|---|---|
| One mouse-wheel notch with Ctrl jumped the zoom 2.7 times | A notch steps 10% (times the zoom speed); small touchpad steps stay smooth; line and page scroll units are converted | `wheelZoomFactor`, the `wheel` listener on `cv` |
| Ctrl+wheel over a toolbar zoomed the whole web page | Default stopped for Ctrl+wheel anywhere | `addEventListener("wheel"` |
| No sensitivity settings | Settings box (More menu): zoom speed, scroll speed, wheel zooms without Ctrl, pen smoothing, pen pressure strength; kept on the device | `openSettings`, `zoomSpeed`, `loadPrefs`, `savePrefs` |
| Shift+wheel did not scroll sideways | It does now | `sideways` |
| Right-click on empty board listed greyed-out object actions | Separate short menu for empty board; object menu lists only what applies; right-click on empty board clears the selection | `ctxMenu` |

## 1 Dec 2026 (TKT-0469, part 2: match Microsoft Whiteboard)
Sources: Microsoft support "Use mouse, keyboard, and pen in Whiteboard" and "Whiteboard keyboard shortcuts"; two screenshots of the web app (ladedu.com zoom guide). Pictures are kept on the build machine (`data/ops-work/t469-ref/`).

| Microsoft does | Change | Look for |
|---|---|---|
| Toolbar along the bottom, undo first; can move to a side | Same, with Bottom / Left / Right in Settings | `TOOLGROUPS`, `buildTools`, `openFly`, `applyToolbar` |
| Order: select, ink, sticky note, reaction, text, shapes | Tool order changed to match | `TOOLGROUPS` |
| Mouse wheel zooms | Default on (Settings turns it back to scrolling) | `wheelZoom` |
| Dragging empty board moves it | Same; Shift+drag draws a selection box | pointer down handler, `drag={k:"pan"` |
| Settings gear at the top right | Added | `bSettings` |
| Alt+S, W, X, Q, H, L, A; Alt+Plus/Minus; Shift+F10; Ctrl+right-click | Added (snap to grid moved to Alt+G) | `C("ms-` |

## Earlier DC-only changes
Saved to the signed-in account, Back button, camera/report button.

## Still to do ("exactly like Microsoft Whiteboard")
Not yet matched: the pen tray with several pens in the toolbar, Microsoft's own icons, its templates panel, timer, and the exact right-click menu of an object (no picture of it was found).
