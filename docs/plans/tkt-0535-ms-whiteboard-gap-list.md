# TKT-0535 Step 1: Microsoft Whiteboard gap list

Date: 2026-12-06. Research only. No code changed. Nothing here is decided: section 2 lists what the owner must answer first.

## 0. Sources and what was read

Fetched in full (plain HTTP, text extracted, read by eye):

| Id | Source |
|---|---|
| B1 | https://futurework.blog/2023/06/29/whiteboard-ui-refresh/ (blog by a third party about the June 2023 refresh; includes reader comments) |
| H0 | https://learn.microsoft.com/en-us/microsoft-365/whiteboard/ (admin landing page, links only) |
| H1 | https://support.microsoft.com/en-us/whiteboard (help hub, link list) |
| H2 | .../whiteboard/get-started-with-microsoft-whiteboard (link list only, no body) |
| H3 | .../whiteboard/whiteboard-features-and-functionality (link list only) |
| H4 | .../whiteboard/tips-and-tricks-for-microsoft-whiteboard |
| H5 | .../whiteboard/what-s-new-in-microsoft-whiteboard |
| H6 | .../whiteboard/whiteboard-in-microsoft-teams |
| H7 | .../whiteboard/share-and-collaborate-in-whiteboard (link list only) |
| H8 | .../whiteboard/add-notes-and-note-grids-in-whiteboard |
| H9 | .../whiteboard/add-text-in-whiteboard |
| H10 | .../whiteboard/commenting-in-whiteboard |
| H11 | .../whiteboard/draw-and-ink-in-whiteboard |
| H12 | .../whiteboard/use-ruler-and-enhance-shapes-in-whiteboard |
| H13 | .../whiteboard/insert-pictures-and-documents-in-whiteboard |
| H14 | .../whiteboard/insert-templates-in-whiteboard |
| H15 | .../whiteboard/lock-content-in-whiteboard |
| H16 | .../whiteboard/insert-links-on-a-whiteboard |
| H17 | .../whiteboard/insert-online-videos-onto-a-whiteboard |
| H18 | .../whiteboard/use-mouse-keyboard-and-pen-in-whiteboard |
| H19 | .../whiteboard/whiteboard-context-menu |
| H20 | .../whiteboard/whiteboard-create-panel |
| H21 | .../whiteboard/whiteboard-keyboard-shortcuts |
| H22 | .../whiteboard/whiteboard-settings-menu |
| H23 | support.microsoft.com/en-us/office/guide-participants-through-a-whiteboard-with-follow-... (Follow) |
| H24 | support.microsoft.com/en-us/office/use-annotation-while-sharing-your-screen-in-microsoft-teams-... |
| H25 | .../whiteboard/discover-new-ideas-with-copilot-in-whiteboard (first part, about 3,500 characters; the "Learn more" links not followed) |

Screenshots read: data/ops-work/t535/ref1.jpg (S1), ref2.jpg (S2), ref3.jpg (S3).

**Not obtained**
- The owner's product page https://www.microsoft.com/en-us/microsoft-365/microsoft-whiteboard/digital-whiteboard-app returned only "We are currently experiencing high demand. Please wait and try again later." (a block page, about 250 characters of text). Nothing from it is used. Its feature links were not available; the same help hub (H1) was used instead.
- Two helper fetch agents were started first; their reports never reached me, so everything above was fetched again directly. Nothing in this doc relies on them.
- Pages listed in H1/H3/H7 but not fetched (titles only, so no row is backed by their body text): Share whiteboards in a Teams meeting, Find and share in OneDrive, Export a whiteboard (the Settings menu page H22 does say "export as an image"), Share with an external user, Loop components in Whiteboard, Azure to OneDrive migration/differences pages, Whiteboard for business, Whiteboard for educators (links only), Devices, Management, Troubleshoot, Privacy, Accessibility support (page body was too short to hold content), Surface Hub, Teams Rooms, the nine "guides" (Brainstorming, Design-led thinking, Project planning, Retrospectives, Workshops, Strategic planning, Ongoing projects, Group project, Lesson, Ice breakers), and the Copilot FAQ.
- Reactions have no help page of their own in what I fetched. The reaction list is taken from S1, H4, H19, H20, B1.
- Screenshot S2 is Teams, S1 and S3 are the Whiteboard app.

## 0.1 DC Whiteboard today (from `public/whiteboard.html`, read by grep and ranges)

- **Tool groups (`TOOLGROUPS`)**: select, pan, lasso; pen, highlighter; eraser; laser; sticky note; stamp/emoji; text, text box; 13 shapes (rect, rounded rect, ellipse, diamond, triangle, star, hexagon, cloud, speech bubble, cylinder, parallelogram, pill, document); arrow, line, elbow connector, curved connector; frame; table; image/video/audio/PDF; embed (YouTube or link card). Bottom bar, or left/right via Settings. User can now choose pinned groups (TKT-0534).
- **Pen options**: 7 colours plus a native colour input, sizes, dash, opacity slider, stroke smoothing, pen pressure, palm rejection, draw-to-shape recognition toggle.
- **Menus**: Share (Share link, Export image, PNG, PNG of selection, SVG, Copy as PNG, PDF portrait/landscape, Print, .json with media, Save/Open .json, Import CSV as table); More (Templates, Present frames, Find, Command palette, theme, help); right-click context menu on board and on selection (Download, Text box, align, distribute, tidy, flip, rotate, order, group, lock); Settings dialog (zoom speed, scroll speed, wheel zoom, toolbar position, smoothing, pressure); Boards drawer; page tabs (add, rename, duplicate, delete).
- **Commands (`CMDS`)**: about 95 commands in a Ctrl+K palette, including Microsoft-style keys Alt+S/W/X/Q/H/L/A, Alt+=/-, Shift+F10, Ctrl+Shift+]/[ ordering.
- **Other**: pages, frames, presentation mode (frames become slides), find, minimap, zoom controls, grid cycle (dots, lines, blank), snap, smart guides, hand-drawn look, dark mode, undo/redo, 8 templates (Kanban, SWOT, Mind map, Flowchart, Retrospective, User journey, 2x2 matrix, Weekly planner), share links (view or edit, signed-in or anyone), local save to account, PDF at 1200 dpi.
- **Not found in code**: comments, reactions as a tool, ruler (zero hits for "ruler"), collaborative cursors / Follow / live co-editing (no realtime code found; sharing is by link), voting, alt text editing (only 2 weak hits, not a feature), note grid, template save/share, lock-all/unlock-all, note colours beyond 7.

## 1. Gap table

Gap size: S = hours, M = a day or two, L = several days, XL = a project. "Unverified" = from general product knowledge, no fetched page or screenshot backs it. I marked none of the rows below that way unless it says so.

### 1a. Layout and chrome

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 1 | Toolbar along the bottom, always open, coloured icons, auto-sized | B1, S1 | Yes: bottom bar (TKT-0469). Icons are line icons, one colour | S (colour only) |
| 2 | Main bar shows Select, Pan, Inking, Add note, Add reaction, New comment, Add text, Add shape or line, and a "..." for more | S1, B1 | Partly: bar has more items; no Reaction or Comment; shape and line are separate groups; "More tools" flyout exists | M |
| 3 | Red dot on a tool to mark it as new | S1 | No | S |
| 4 | Toolbar placement left (older layout) | B1 | Yes: Settings toolbar position bottom/left/right | none |
| 5 | Larger toolbar option for accessibility (blog's wish, not an MS feature) | B1 | No | S |
| 6 | "..." more options menu: Templates, Settings etc. | B1, S1 | Yes: More menu | none |
| 7 | Create panel (+): sticky notes, text boxes, shapes, reactions, pictures, PDF/PowerPoint, templates, Links, Videos | H20, H8, H9, H13, H14, H16, H17 | Partly: tools cover most, no single Create panel; no reactions; no PowerPoint | M |
| 8 | Settings gear, top right | H22 | Partly: Settings dialog opens from More; different content | S |
| 9 | Profile icon top right with "Everyone follow me" | H23 | No | L (needs realtime) |
| 10 | Follow visible at top of bar | B1 | No | L |
| 11 | Collaborative cursors with names (toggle in Settings) | H22, H24 | No | XL (needs realtime) |
| 12 | Whiteboard picker with "New Whiteboard" tile plus thumbnails and edit times (Teams) | S2 | Partly: Boards drawer lists boards; no big tile grid with thumbnails and "Edited" times | M |
| 13 | Board card "..." menu per board | S2 | Unverified in DC; Boards drawer has actions | S |
| 14 | Teams meeting controls (Chat, People, Raise, React, Rooms, Share) | S2 | No, Teams-only | cannot copy |

### 1b. Tools

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 15 | Select tool | S1, H21 | Yes: `select` (V), Alt+S | none |
| 16 | Pan tool | S1 | Yes: `hand` (H), Space, middle mouse | none |
| 17 | Spacebar + drag pans | H21 | Yes | none |
| 18 | Lasso (behind the ink menu, Alt+Q) | B1, H21 | Yes: `lasso` (Q), Alt+Q | none |
| 19 | Rectangle select with Shift/Ctrl+drag while Select is active | B1, H21 | Yes: Shift+drag on empty board is box select (`downAt`, drag `box`); plain drag pans | none |
| 20 | Barrel button on pen switches to lasso | H18 | No | S (hardware-dependent) |
| 21 | Ink: pen 1, 2, 3 | H21, H11 | Partly: one pen with options; no three presets | M |
| 22 | 15 ink colours | H11 | Partly: 7 swatches plus native colour input | S |
| 23 | 15 highlighter colours | H11 | Partly: highlighter exists (`hl`) with the same 7 | S |
| 24 | Choose pen thickness from drop-down on second tap of pen | H11 | Partly: size option in the properties panel | S |
| 25 | Custom colour via "+": grid picker, hex field, transparency slider | B1 | Partly: native colour input and opacity slider; no hex field in own UI, no saved colours | M |
| 26 | Single and double arrow pen (Alt+A, Alt+Shift+A) | H11, H21 | Partly: arrow tool and Alt+A exist; "pen that draws arrows" and double-arrow toggle not found | M |
| 27 | Shift while inking draws straight line | H11, H4 | Yes: Shift while drawing a stroke snaps to straight / 15 degree angles (`snapAngle`, drag `draw`) | none |
| 28 | Eraser (Alt+X), pen's eraser end erases | H11, H18 | Partly: `eraser` (E), Alt+X; the pen's eraser end is not handled | S |
| 29 | Laser pointer (Alt+L) | H11, H21 | Yes: `laser` (K), Alt+L | none |
| 30 | Ink-to-shape ("Enhance inked shapes", Alt+B): square, rectangle, triangle, circle, hexagon, pentagon, parallelogram; undo reverts | H12, H22, H21 | Partly: `inkShape` turns strokes into line, ellipse or rectangle only; no triangle, hexagon, pentagon, parallelogram; no Alt+B | M |
| 31 | Ruler (Alt+R), move by drag, rotate by wheel or Alt+arrows | H12, H18, H21 | No | M |
| 32 | Sticky note: pick colour, drag onto canvas | H8, S1 | Partly: `note` tool, 7 colours | S |
| 33 | Note grid: add many notes at once, "Add note" inside the grid | H8 | No | M |
| 34 | Ink written on a note stays anchored to it | H8 | No | M |
| 35 | Note background colour picker in context menu | H8, H19 | Yes: fill colour in properties | none |
| 36 | Text box tool; font cannot be changed | H9 | Yes: `text` (T) and `textbox`; DC allows font choice | none |
| 37 | Reshape text area by dragging left or right side without changing font size | B1 | Partly: all 8 size handles (`HND`) exist for text; not probed whether a side drag keeps the font size | S |
| 38 | Text colour picker | H9, H19 | Yes | none |
| 39 | Shapes: insert, border colour, fill colour | H19, B1 | Yes: 13 shapes | none |
| 40 | Hold Shift while dragging a size handle for proportional resize; Shift while inserting a shape | H21 | Yes: Shift locks ratio on handle resize (`lockR`) and while inserting a shape | none |
| 41 | Shape alignment (guides) | B1, H4 | Yes: smart guides, align and distribute commands | none |
| 42 | Reactions: add a reaction (heart etc.) to the canvas; used to vote | S1, H4, H19, B1 | Partly: `stamp` tool places emoji (J); no reaction palette, no "vote" use | M |
| 43 | Voting on ideas (dot voting template; blog says voting was on the roadmap) | B1, S3 | No | M |
| 44 | Images from device | H13 | Yes: `image` tool, paste, drop | none |
| 45 | Bing stock images | H13 | No | cannot copy (Bing); see 3 |
| 46 | PDF documents, choose pages | H13 | No: a PDF is inserted whole; no page picker | S |
| 47 | PowerPoint documents | H13 | No | L |
| 48 | Resize pictures and documents by corner | H13 | Yes | none |
| 49 | Alt text editing on images, documents and objects ("Edit alt text") | H13, H9, H19 | No | M |
| 50 | Insert links by paste or Links button: becomes link, preview or interactive card | H16 | Partly: pasted URL becomes an embed card (`handleText` > `addEmbed`); no Links button | S |
| 51 | Online videos: YouTube, SlideShare, Vimeo, Stream, Flip, TED; plays only for the person who plays it | H17 | Partly: YouTube embed (U); other providers no | M |
| 52 | Forms polls and other Loop components pasted by link | H5 | No | cannot copy (Loop, Forms) |
| 53 | Comments: tool, right-click "New Comment", object "New Comment"; comment hint bubble with avatar, comment card with replies; anchored to object, can detach | H10, S1 | No | L |
| 54 | Lock an object; lock several; "Unlock all" on right-click of empty canvas | H15 | Partly: Lock / unlock (Ctrl+Shift+L); "Unlock all" no | S |
| 55 | Frames | not in MS sources | DC has `frame` | extra feature, keep |
| 56 | Tables, connectors, CSV import | not in MS sources | DC has them | extra feature, keep |

### 1c. Context menu and shortcuts

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 57 | Click an object opens a small context bar: colour pickers, edit text, copy, delete, alt text, "..." (Bring to Front, Send to Back, Lock), New Comment | H19, H8, H10 | Partly: properties panel and right-click menu give the same actions; layout differs, no alt text, no comment | M |
| 58 | Right-click empty canvas: add sticky note, text box, New Comment, Paste, Unlock all | H4, H8, H9, H10, H15 | Partly: right-click on empty board has Paste, Paste as text, Select all, Zoom to fit, Zoom to 100%; no Sticky note, New Comment or Unlock all | S |
| 59 | Shift+F10 opens context menu | H18 | Yes: `ms-menu` | none |
| 60 | Ctrl+right-click shows browser menu | H21 | Yes: Ctrl+right-click on the board already gives the browser menu (`contextmenu` handler) | none |
| 61 | Shortcuts Alt+S, W, W+1/2/3, X, Q, H, L, A, Shift+A, R, B, Plus, Minus | H21 | Partly: S, W, X, Q, H, L, A, Plus, Minus done; Alt+W+1/2/3, Alt+Shift+A, Alt+R, Alt+B missing | S |
| 62 | Ctrl+A, Ctrl+V, Ctrl+Z/Y, Ctrl+C, Del, Esc, Ctrl+Shift+] and [ | H21, H19 | Yes: Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y (`redo`), Ctrl+C/X/V/A/D, Delete, Esc, Ctrl+Shift+] and [ | none |
| 63 | Keyboard object control: Tab to select objects, Enter/Space select, Ctrl+Enter multi-select, arrows move, Shift+arrows resize, Alt+Left/Right rotate, Shift+Alt+arrows width/height, Enter edits text | H18, H21 | Partly: Tab and Shift+Tab cycle selection (`cycleSel`), arrows nudge (Shift = 10 px), Enter edits text. Missing: Ctrl+Enter multi-select, Alt+arrows rotate (Alt+Left/Right is page switch in DC), Shift+arrows resize (Shift+arrows nudge in DC) | M |
| 64 | Ctrl+arrows pan; arrows pan; Shift+Up/Down zoom | H18, H21 | No: arrows only nudge a selection; arrows do not pan, Shift+Up/Down does not zoom | S |
| 65 | Ctrl+click adds to multi-select; Shift+drag multi-select | H21 | Partly: Shift+click adds to selection and Shift+drag box-selects; Ctrl+click does not | S |
| 66 | Mouse wheel zooms | H18 | Yes: wheel zoom is ON by default (`S.wheelZoom:true`), switchable in Settings | none |

### 1d. Templates

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 67 | Template picker: side list, search box, "Recommended" grid with previews, "New" badge | S3, B1 | Partly: Templates dialog is a plain grid; no search, categories, previews, or badges | M |
| 68 | Categories: Brainstorming, Problem solving, Design and research, Strategy, Project planning, Retrospective(s), Games, Workshops, Learning | S3, H14 | No categories; 8 templates | M |
| 69 | "Start with blank canvas" button | S3 | No (new board is blank by default) | S |
| 70 | "Show for new whiteboards" checkbox | S3, B1 | No | S |
| 71 | My templates, Shared with me; rename, share, delete; save current board as template | S3, B1 | No | L |
| 72 | Preview before use; switch between templates in a group | B1 | No | M |
| 73 | Template names seen: Note pack (yellow), Affinity diagram, Topic brainstorm, Where in the world, Daily stand-up, Moodboard, Cause and effect diagram, Jobs to be done, Dot voting; also Two truths and a lie, compare and contrast, kanbans | S3, H4, H14 | Have: Kanban, Retrospective, Mind map, Flowchart, SWOT, User journey, 2x2, Weekly planner. Missing the nine named ones | L (build our own versions) |
| 74 | Drag a template onto the board (adds to current board) | H14 | No: choosing a template makes a NEW board (`newBoard(tpl)`); it does not add to the open board | S, decision |
| 75 | Set a default background for all new boards | H5 | No | S |

### 1e. Settings, background, view

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 76 | Background colour and grids | H22 | Partly: grid style cycles dots, lines, blank; no background colour, no default background | S |
| 77 | Export as image | H22 | Yes: PNG, SVG, PDF, JSON | none (DC exceeds) |
| 78 | Collaborative cursors toggle | H22 | No | see row 11 |
| 79 | Enhance inked shapes toggle | H22 | Yes | none |
| 80 | Send feedback, help hub, onboarding tour, About, privacy and security info | H22 | Partly: has Report issue; no tour, no About/privacy links | S |
| 81 | Pan and zoom with pinch | H18 | Yes | none |

### 1f. Collaboration and sharing

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 82 | Real-time co-editing | H6, H24 | No: share link is per-load; no live sync | XL |
| 83 | Share a whiteboard link | H7 | Yes: share links (view/edit, signed-in/anyone) | none |
| 84 | Read-only mode ("Other participants can edit" off) | H4 | Yes: view-only share link | none |
| 85 | Share with external users | H5, B1 | Yes: anyone link | none |
| 86 | Follow: invite, 20 s auto-follow, accept or decline, resume following, presenter stops | H23, B1 | No | L |
| 87 | Annotate a screen share, snapshots, annotations list | H24 | No | cannot copy (Teams) |
| 88 | Open existing board in a meeting | H5, H6 | No | cannot copy (Teams) |
| 89 | Presenting | tips says use Follow | Partly: DC presents frames as slides; MS presents by Follow | see decision 12 |

### 1g. AI and cloud

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 90 | Copilot "Suggest" creates 6 ideas as sticky notes; Generate more; X to drop; Insert; per-note suggestions | H25 | No | cannot copy (Copilot); see 3 |
| 91 | Image generation idea (DALL-E, a blog reader's wish) | B1 | No | not an MS feature |
| 92 | OneDrive storage of boards and templates | B1, H5 | DC saves to the account | cannot copy |

### 1h. Accessibility

| # | MS feature | Source | In DC today | Gap |
|---|---|---|---|---|
| 93 | Alt text on images, documents and objects | H9, H13 | No | M (row 49) |
| 94 | Keyboard-only use: Tab through objects, context menu from keyboard, arrow-key move and resize | H18, H21 | Partly (row 63) | M |
| 95 | Keyboard shortcut list page | H21 | Yes: help dialog (Shift+?) and palette | none |

### Counts

After the code check of 6 Dec 2026 (Job 17), counted by script over 95 rows:
- Yes: 29. Partly: 29. No: 33. Still unverified (row 13, Boards card menu): 1. Not comparable (DC-only extras or MS-service-bound): 3 (rows 55, 56, 92).
- The 15 rows that were "unchecked" are now all resolved against the code: 19, 27, 40, 62 yes; 28, 30, 37, 50, 58, 63, 65, 76 partly; 46, 64, 74 no. Row 60 (Ctrl+right-click) and row 66 (wheel zoom default) were also found to be yes.
- Rows "from general product knowledge, unverified": 0.

## 2. Needs the owner's decision

Each item changes or replaces something DC Whiteboard has today. Nothing will be done until answered.

1. **Toolbar icons.** Now: one-colour line icons. Microsoft: coloured icons (orange note, red heart, blue comment). Question: recolour DC's icons in the Microsoft style, or keep line icons?
2. **Main bar contents and order.** Now: bar shows 13 groups in our order, shapes and connectors are separate. Microsoft: Select, Pan, Inking, Note, Reaction, Comment, Text, Shape or line, "...". Question: reorder DC's default pinned set to match, or keep our order and only add new tools?
3. **Pan under Select.** Now: Pan is a group button next to Select. Microsoft: Pan is its own button; lasso hides behind Inking. Question: move Lasso under Pen like Microsoft, or keep it beside Select?
4. **Pen presets.** Now: one pen with settings. Microsoft: three pens, ink colour/thickness menu on second tap. Question: replace our single pen panel with three presets and a second-tap menu, or add presets beside the current panel?
5. **Colour palette.** Now: 7 swatches. Microsoft: 15 ink colours and 15 highlighters, plus a "+" custom colour with hex and transparency. Question: replace the 7 swatches with 15, and keep the native picker or replace it with a hex and grid popup?
6. **Arrow pen.** Now: Arrow is a separate tool (A). Microsoft: arrow is a mode of the pen (Alt+A toggles single, Alt+Shift+A double). Question: change Alt+A to toggle an arrow mode on the pen instead of picking the Arrow tool?
7. **Reaction versus Stamp.** Now: stamp/emoji tool (J), any emoji. Microsoft: Reaction button with a small set (heart etc.), also used for voting. Question: keep Stamp and add Reaction beside it, or turn Stamp into Reaction?
8. **Template picker.** Now: a plain grid of 8. Microsoft: side categories, search, Recommended, preview, My templates, Shared with me, "Show for new whiteboards". Question: rebuild the dialog in that layout (replaces the current one), and should it open by default on every new board (Microsoft default is yes)?
9. **Template insert behaviour.** Now (checked): a template starts a NEW board. Microsoft: dragging adds to the current board. Question: should choosing a template add to the current board, or start a new board?
10. **Mouse wheel.** Checked in code: wheel zoom is already the default, same as Microsoft. No decision needed (kept for numbering).
11. **Settings location.** Now: Settings opens from More. Microsoft: gear at top right. Question: add a gear next to Save (the header already has a Settings button as of TKT-0534; confirm this is enough), and move Background and Collaborative cursors under it?
12. **Presenting.** Now: Present turns frames into slides. Microsoft: presenting is Follow (everyone follows your view). Question: keep slide presenting and add Follow beside it? Follow needs live co-editing (row 82), so confirm the owner wants that project.
13. **Context bar on click.** Now: a properties panel and a right-click menu. Microsoft: a small floating bar next to the selected object with colour, text, copy, delete, "..." menu. Question: add the floating bar and keep the panel, or replace the panel?
14. **Right-click menu.** Now: items decided in TKT-0469 and TKT-0533 (Download, Text box). Microsoft: add sticky note, text box, New Comment, Paste, Unlock all. Question: add Sticky note, New Comment and Unlock all, keeping Download?
15. **Text tool and font.** Now: DC allows choosing a font. Microsoft: font cannot be changed. Question: keep font choice (recommended)?
16. **Keyboard shortcuts.** Now: DC single letters (V, H, P, M, E, K, A, L, R, O...) plus Alt shortcuts. Microsoft: Alt shortcuts only. Question: keep both (recommended), and add the missing Alt+W+1/2/3, Alt+Shift+A, Alt+R, Alt+B and the object keyboard keys? Alt+A already means Arrow tool in DC; see item 6.
17. **Single-letter conflict.** DC uses "M" for highlighter and "G" for grid; Microsoft uses Alt+H for highlighter. No conflict now, but any new single letter (comment, reaction, ruler) must avoid DC's list. Question: acceptable to pick Alt-based keys for new tools only?
18. **Colour of the interface.** Now: DC brand (gold, black on white or dark). Microsoft style is blue and orange icons. Question: follow Microsoft's icon colours but keep DC's brand colours for buttons and panels?
19. **Board picker.** Now: Boards drawer (list). Microsoft (Teams): big grid with "New Whiteboard" tile, thumbnails and edited times. Question: replace the drawer with that grid, or add the grid as an alternate view?
20. **Lock.** Now: Lock/unlock toggle, shortcut Ctrl+Shift+L. Microsoft: lock in the "..." menu and Unlock all. Question: add Unlock all, keep the rest?
21. **Link cards.** Now: Embed tool (U) makes link cards and YouTube. Microsoft: paste a link and it becomes a link, preview or card; Links and Videos buttons in Create panel. Question: auto-convert pasted links (this changes what paste does today)?
22. **Red "new" dots.** Microsoft marks new tools with a red dot. Question: do we show them for new tools we add?
23. **Toolbar size.** Now: fixed 38 px buttons. Question: add a larger-toolbar setting (blog's wish; accessibility)?

Total decisions: 23.

## 3. Cannot copy

| Item | Why | What we can do instead |
|---|---|---|
| Microsoft icon artwork (heart, comment bubble, coloured note, hand, ink pen, lasso, etc., as in S1) | Microsoft's artwork | Draw our own coloured icons in the DC style. |
| Template artwork, names and sample text (S3: "Where in the world", "Jobs to be done", "Cause and effect diagram", "Note pack - yellow", text like "Turn this switch on so others...") | Microsoft's design and text | Build our own templates for the same purposes with our own wording and layout, own names. |
| Fonts used by the app and Teams | Licensed | Keep Satoshi/Roboto stack. |
| The names "Microsoft Whiteboard", "Copilot", "Loop", "Teams", "OneDrive", "Bing" | Trademarks | Use our own names ("DC Whiteboard", "Ideas helper") and neutral words ("Reaction", "Comment"). |
| Help-page text | Copyright | Write our own help text. |
| Teams meeting integration, annotate over a screen share, open boards in a meeting (rows 14, 87, 88) | Tied to Teams | Our share link plus Follow; optional screen annotation is a separate project. |
| OneDrive storage and sharing (row 92) | Tied to OneDrive | Keep the DC account save and share links. |
| Loop components and Forms polls (row 52) | Tied to Loop and Forms | Build a simple poll or vote object. |
| Bing stock images (row 45) | Tied to Bing | Upload from device, or an open image source if the owner picks one. |
| Copilot Suggest (row 90) | Tied to Copilot | Optional "Suggest ideas" using the Claude API (the grader already uses free models only, so ask first about cost). |
| Microsoft's onboarding tour and privacy pages | Microsoft's content | Write a DC tour and link DC's own privacy page. |

## 4. Suggested build order

Each phase ships alone and changes nothing from section 2 until the owner answers that item.

- **Phase 1: additions that replace nothing (no decision needed).** Alt+W+1/2/3, Alt+Shift+A, Alt+R, Alt+B shortcuts (rows 61, 30); Unlock all (54); alt text editing (49, 93); Ctrl+right-click; Shift+drag proportional resize; Start with blank canvas and Show for new whiteboards; default background setting (75); onboarding tour and About links (80); keyboard object control checks and gaps (63, 64, 65).
- **Phase 2: new tools beside the old ones.** Comments (53) with hint bubble and card, anchored to objects; Reactions and voting (42, 43, plus the Dot voting template); Ruler (31); Note grid (33); ink anchored to notes (34); hex and transparency colour popup in addition to the native picker (25). Needs answers to items 7 and 14.
- **Phase 3: templates.** New categorised picker with search and preview, nine new templates plus the existing 8 re-sorted, My templates and Shared with me, save board as template (rows 67 to 75). Needs answers to items 8 and 9.
- **Phase 4: look.** Coloured icon set (own art), red "new" dots, optional larger toolbar, floating context bar, boards grid (rows 1 to 3, 5, 12, 13, 57). Needs answers to items 1, 2, 3, 13, 18, 19, 22, 23.
- **Phase 5: pen model.** Three pen presets, 15 colours, arrow-mode pen, second-tap menu (rows 21 to 26). Needs answers to items 4, 5, 6, 16.
- **Phase 6: media.** Paste-to-link conversion, more video providers, PowerPoint upload, PDF page picker (rows 46, 47, 50, 51). Needs item 21.
- **Phase 7: live collaboration.** Realtime sync, collaborative cursors, Follow, then Follow-based presenting (rows 9, 10, 11, 82, 86). Largest and riskiest: needs server design (Supabase realtime or a socket service) and answers to items 11 and 12.
- **Phase 8: optional AI.** Suggest ideas as sticky notes (row 90). Only after the owner approves cost.

Before any phase starts, check the 15 "unchecked" rows in code, one by one.

## 5. Phase 1 status (6 Dec 2026, Job 17)

Built in `public/whiteboard.html`, covered by `ui2/testing/e2e/whiteboard_phase1_journey.py`. Every item is a new command (palette plus Keyboard shortcuts help); no existing key, default, look or menu order changed.
- Alt+W then 1/2/3 (rows 21, 61): `Alt+1/2/3` pick pen presets (black, red, blue; size 3). The presets are DC's own colours, not Microsoft's.
- Alt+Shift+A (row 26): double-headed arrow, toggles on and off. Alt+A is unchanged.
- Alt+R ruler (row 31): shown as an overlay; drag the round handle, turn it with the wheel over the handle; a pen or highlighter stroke that starts near it runs straight along it. Alt+arrow turning is not built (Alt+Left/Right is page switch in DC).
- Alt+B (row 30): turns a selected pen stroke into a shape with the existing recogniser (line, ellipse, rectangle only).
- Unlock all (row 54): right-click on empty board (only shown when something is locked) and a palette command.
- Alt text for images (rows 49, 93): button in the image properties bar plus palette command "Edit alt text of image". Stored on the image object; not yet read out anywhere else.
- Ctrl+click multi-select, arrow keys pan and Shift+Up/Down zoom when nothing is selected (rows 64, 65).
- Settings: "Show Templates when I start a new board" (off by default, so nothing changes) and "New boards start with" dots/grid/blank (default dots). Templates dialog got "Show for new whiteboards" and "Start with blank canvas" (rows 69, 70, 75; there is no background colour in DC, so the default background is the grid style only).

Skipped, with reason:
- Shift+drag proportional resize (row 40): already exists.
- Ctrl+right-click browser menu (row 60): already exists.
- Alt+Left/Right rotate and Shift+arrow resize (row 63): both keys are already used in DC (page switch, nudge by 10 px). Owner decision.
- Ctrl+Enter multi-select (row 63): meaning unclear without focus rings on objects; not built.
