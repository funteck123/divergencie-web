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

## Earlier DC-only changes
Saved to the signed-in account, Back button, camera/report button.

## Still to do ("exactly like Microsoft Whiteboard")
Needs reference pictures of Microsoft Whiteboard: toolbar layout, right-click menus, settings and zoom control.
