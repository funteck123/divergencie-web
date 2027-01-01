"use client";

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useEdgeScroll } from "./useEdgeScroll";
import { createPortal } from "react-dom";
import { clsx } from "clsx";
import { useMediaQuery } from "@/ui2/lib/useMediaQuery";
import { Button } from "./Button";
import { TableTools } from "./TableTools";
import { applyFilters, groupDefaultKey, nestRows, readGroupDefault, writeGroupDefault, type Cell, type Filters, groupLevels, groupTree, type GroupNode } from "./tableTools";
import { pushPreference } from "@/ui2/lib/preferencesSync";
import "./DataTable.css";

export interface Column<T> {
  id: string;
  header: string;
  /** Full header text for the tooltip when the header is shortened. */
  title?: string;
  /** Fixed width in px. Columns without a width share the space that is left. */
  width?: number;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: T) => string | number | null | undefined;
  /** Plain text shown on hover when the cell is cut with an ellipsis. */
  tip?: (row: T) => string | undefined;
  align?: "left" | "center" | "right";
  numeric?: boolean;
  /** TKT-0437: let a long text wrap onto two lines (then an ellipsis) inside the normal row height, so a name such as a service stays readable and rows stay uniform. */
  lines?: 2;
  /** What the Filter and Group tools use for this column. Defaults to sortValue. Set `filterable: false` to leave a column out. */
  filterValue?: (row: T) => string | number | null | undefined;
  /** How a filter or group value reads on screen, when the value itself is only good for sorting (202611 reads "2026 Nov"). */
  valueLabel?: (value: string) => string;
  filterable?: boolean;
}

export interface DataTableProps<T> {
  /** Draw the Filter and Group by bar inside this element (a slot the page made on its own toolbar) instead of above the table. null: the slot is not ready yet, draw nothing. */
  toolsInto?: HTMLElement | null;
  /** false: no Make default for the grouping here, because the page offers one Make default for the view and the grouping together (Billing). */
  makeDefaultGroup?: boolean;
  /** Told the grouping on screen ("" for none), including the saved default on arrival. */
  onGrouping?: (id: string) => void;
  /** An action shown on the Filter line (or alone when there is no Filter line), for example Enroll a Student. */
  toolbarEnd?: ReactNode;
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T) => string;
  caption: string;
  initialSort?: { id: string; dir: "asc" | "desc" };
  loading?: boolean;
  emptyText?: string;
  /** Phone layout (under 768 px): one card per row. Without it a card is built from the columns (see DefaultCard), so no table needs sideways scrolling to reach a value or a button. */
  card?: (row: T) => ReactNode;
  selected?: ReadonlySet<string>;
  onSelectedChange?: (next: Set<string>) => void;
  /** Sets row highlight, for the row whose sheet is open. */
  activeKey?: string | null;
  /**
   * TKT-0458: rows with the same key show as one closed line that opens to the rows themselves. A key with one row shows that row as usual.
   * `column` is the column that names the key (grouping by it turns nesting off, or each group would hold one closed line). `cell` fills the closed line.
   */
  nest?: { column: string; by: (row: T) => string; cell: (columnId: string, rows: T[]) => ReactNode };
  /** The column the table starts grouped by when the person has saved no default of their own (TKT-0597). */
  initialGroup?: string;
  /** Phone cards only: the list gets a box of its own, tall enough for this many cards (2.5 = two and half of the third), and scrolls inside it. */
  peek?: number;
  /** The table on wide screens is held to `peek` rows too, not only the cards. */
  peekTable?: boolean;
  /** The page filters `rows` itself (a search box): Filter and Group by stay put when nothing, or one row, matches. */
  keepTools?: boolean;
}

/**
 * The card of a row when a table gives none (see DefaultCard): the first column is the title, every other column a "Header: value" line, and the columns without a
 * header (the actions) sit at the bottom. Nothing is hidden, so a value or button that is reachable on a desktop is reachable on a phone.
 */
export function DefaultCard<T>({ columns, row }: { columns: readonly Column<T>[]; row: T }) {
  const [first, ...rest] = columns;
  const actions = rest.filter((c) => c.header === "");
  const lines = rest.filter((c) => c.header !== "");
  return (
    <div className="u2-card">
      {first && <strong className="u2-strong u2-card__title">{first.cell(row)}</strong>}
      {lines.map((c) => (
        <div key={c.id} className="u2-cardrow">
          <span className="u2-muted">{c.title ?? c.header}</span>
          <span>{c.cell(row)}</span>
        </div>
      ))}
      {actions.length > 0 && <div className="u2-card__actions">{actions.map((c) => <span key={c.id}>{c.cell(row)}</span>)}</div>}
    </div>
  );
}

/** Keeps a list's box at the height of its first `count` cards, whatever is opened, loaded or resized inside it. */
export function PeekBox({ count, children }: { count: number; children: ReactNode }) {
  const fit = useCallback((box: HTMLDivElement | null) => {
    const content = box?.firstElementChild;
    if (!box || !content) return;
    const watch = new ResizeObserver(() => {
      const next = box.querySelectorAll<HTMLElement>(".u2-cards__item")[Math.floor(count)];
      box.style.maxHeight = next ? `${next.getBoundingClientRect().top - content.getBoundingClientRect().top + next.offsetHeight * (count % 1)}px` : "";
    });
    watch.observe(content);
    return () => watch.disconnect();
  }, [count]);
  return (
    <div ref={fit} className="u2-peek">
      <div>{children}</div>
    </div>
  );
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

function compare(a: string | number | null | undefined, b: string | number | null | undefined) {
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1; // blanks sort last in both directions
  if (bEmpty) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

interface RowProps<T> {
  row: T;
  id: string;
  columns: readonly Column<T>[];
  checked: boolean | null;
  active: boolean;
  onToggle: ((id: string) => void) | null;
  /** 1-based position in the whole table, for screen readers when only part of the rows is on the page. */
  position: number;
}

/** Above this many rows (measured: drawing 125 rows took 300 ms on a loaded machine, 45 rows is fast) only the rows near the viewport are in the page (the rest is a spacer), so sorting and filtering stay fast. */
export const WINDOW_AFTER = 60;
const OVERSCAN = 12;
/** First and last row to draw for a scroll position. Pure, so it is tested without a browser. */
export function visibleRange(total: number, top: number, viewHeight: number, rowHeight: number, overscan = OVERSCAN): [number, number] {
  if (total === 0 || rowHeight <= 0) return [0, total];
  const start = Math.max(0, Math.min(total - 1, Math.floor(top / rowHeight) - overscan));
  const end = Math.min(total, Math.ceil((top + viewHeight) / rowHeight) + overscan);
  return [start, Math.max(end, start + 1)];
}

function RowInner<T>({ row, id, columns, checked, active, onToggle, position }: RowProps<T>) {
  return (
    <tr className={clsx(active && "u2-table__row--active", checked && "u2-table__row--selected")} data-row-id={id} aria-rowindex={position}>
      {onToggle && (
        <td className="u2-table__check">
          <input type="checkbox" checked={!!checked} onChange={() => onToggle(id)} aria-label={`Select ${id}`} />
        </td>
      )}
      {columns.map((c) => (
        <td key={c.id} className={clsx(c.numeric && "u2-table__num", c.align && `u2-table__${c.align}`, c.lines === 2 && "u2-table__wrap2")} title={c.tip?.(row)}>
          {c.lines === 2 ? <span className="u2-table__clamp2">{c.cell(row)}</span> : c.cell(row)}
        </td>
      ))}
    </tr>
  );
}
const Row = memo(RowInner) as typeof RowInner;
function Spacer({ height, span }: { height: number; span: number }) {
  return (
    <tr aria-hidden="true" className="u2-table__spacer">
      <td colSpan={span} style={{ height, padding: 0, border: 0 }} />
    </tr>
  );
}

/** Marks a box whose table does not fit (the stylesheet then keeps the group labels in view), and places the pinned columns. */
function fitWide(box: HTMLElement, table: HTMLTableElement, pins: number) {
  const wide = box.scrollWidth > box.clientWidth + 1;
  if (!wide) { delete box.dataset.wide; delete box.dataset.pin; box.style.maxHeight = ""; box.style.removeProperty("--u2-box-w"); return; }
  box.dataset.wide = "1";
  box.style.setProperty("--u2-box-w", `${box.clientWidth}px`); // the visible width: a group row label is pinned inside it (TKT-0587)
  // The box must end inside the window, so its last rows can be reached.
  box.style.maxHeight = `${Math.max(240, window.innerHeight - (box.getBoundingClientRect().top + window.scrollY) - 8)}px`;
  const heads = [...table.querySelectorAll<HTMLElement>("thead th")].slice(0, pins);
  const width = heads.reduce((sum, th) => sum + th.offsetWidth, 0);
  if (width > box.clientWidth * 0.6) { delete box.dataset.pin; return; } // pinned columns must not take over a narrow window
  let left = 0;
  heads.forEach((th, n) => { box.style.setProperty(`--u2-pin-${n + 1}`, `${left}px`); left += th.offsetWidth; });
  box.dataset.pin = String(heads.length);
}

/** Holds the box to the heading and `count` rows; the rest scroll. */
function fitPeek(box: HTMLElement, table: HTMLTableElement, count: number) {
  const row = table.querySelector<HTMLElement>("tbody tr[data-row-id]");
  const head = table.querySelector<HTMLElement>("thead");
  if (!row || !head) return;
  box.style.maxHeight = `${Math.round(head.offsetHeight + row.offsetHeight * count) + (box.offsetHeight - box.clientHeight)}px`; // the difference: the border
}

/**
 * One-line-per-row table. Fixed layout so long text is cut with an ellipsis (full text on hover) instead of
 * growing the table; the header stays pinned; sorting is by a typed accessor (blanks last, numbers numeric).
 * Rows are memoised so a keystroke in a filter re-renders only what changed.
 */
export function DataTable<T>({ rows, columns, rowKey, caption, initialSort, loading, emptyText = "Nothing to show.", card, selected, onSelectedChange, activeKey, toolbarEnd, toolsInto, makeDefaultGroup = true, onGrouping, nest, initialGroup, peek, peekTable, keepTools }: DataTableProps<T>) {
  const [sort, setSort] = useState(initialSort ?? null);
  const phone = useMediaQuery("(max-width: 767px)");

  const [filters, setFilters] = useState<Filters>({});
  // The grouping: what the person picked here, else the one they saved as this table's default (TKT-0428), else none.
  const [groupChoice, setGroupChoice] = useState<{ caption: string; id: string } | null>(null);
  const [defaultVersion, setDefaultVersion] = useState(0);
  const defaultGroup = useMemo(() => {
    void defaultVersion; // read again after "Make default" saved a new one
    return readGroupDefault(typeof window === "undefined" ? null : window.localStorage, caption) || initialGroup || "";
  }, [caption, defaultVersion, initialGroup]);
  const groupBy = groupChoice && groupChoice.caption === caption ? groupChoice.id : defaultGroup;
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set()); // the groups the person has opened
  const getters = useMemo(() => {
    const g: Record<string, (r: T) => Cell> = {};
    for (const c of columns) {
      const get = c.filterValue ?? c.sortValue;
      if (get && c.filterable !== false) g[c.id] = get;
    }
    return g;
  }, [columns]);
  const toolColumns = useMemo(() => columns.filter((c) => getters[c.id]).map((c) => ({ id: c.id, header: c.header, get: getters[c.id] as (r: T) => Cell, show: c.valueLabel })), [columns, getters]);
  const filtered = useMemo(() => applyFilters(rows, getters, filters), [rows, getters, filters]);

  const sorted = useMemo(() => {
    const rows = filtered;
    if (!sort) return rows;
    const col = columns.find((c) => c.id === sort.id);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    const sign = sort.dir === "asc" ? 1 : -1;
    // Blanks must stay last whatever the direction, so compare them before applying the sign.
    return [...rows].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      const aEmpty = av === null || av === undefined || av === "";
      const bEmpty = bv === null || bv === undefined || bv === "";
      if (aEmpty || bEmpty) return compare(av, bv);
      return sign * compare(av, bv);
    });
  }, [filtered, columns, sort]);

  // Windowing: measured row height (average of the rows on the page), scroll position of the table's own scroll box.
  const wrapRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const [view, setView] = useState({ top: 0, height: 700 });
  const [rowH, setRowH] = useState(37);
  const levels = useMemo(() => groupLevels(groupBy).filter((l) => getters[l]), [groupBy, getters]);
  const grouping = levels.join(",");
  useEffect(() => { onGrouping?.(grouping); }, [grouping, onGrouping]);
  const groups = useMemo(() => (levels.length ? groupTree(sorted, levels.map((l) => getters[l] as (r: T) => Cell), 0, "", levels.map((l) => (sort && sort.id === l ? sort.dir : "asc"))) : null), [sorted, levels, getters, sort]);
  // TKT-0599: one button that opens every group at every level, or closes them all when all are open
  const allGroupPaths = useMemo(() => { const out: string[] = []; const walk = (nodes: readonly GroupNode<T>[]) => { for (const n of nodes) { out.push(n.path); if (n.children) walk(n.children); } }; if (groups) walk(groups); return out; }, [groups]);
  const allOpen = allGroupPaths.length > 0 && allGroupPaths.every((p) => flipped.has(p));
  const groupOpen = (key: string) => flipped.has(key); // TKT-0431: every group starts closed; `flipped` holds the ones the person opened
  const flipGroup = (key: string) => setFlipped((f) => { const n = new Set(f); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const nesting = nest && !levels.includes(nest.column) ? nest : null;
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set()); // the nested lines the person has opened
  const flipNest = (key: string) => setOpened((o) => { const n = new Set(o); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const windowed = !phone && !grouping && !nesting && sorted.length > WINDOW_AFTER;
  const onScroll = useCallback(() => {
    const el = wrapRef.current;
    if (el) setView((v) => (Math.abs(v.top - el.scrollTop) < 1 && v.height === el.clientHeight ? v : { top: el.scrollTop, height: el.clientHeight }));
  }, []);
  useEffect(() => {
    if (windowed) onScroll();
  }, [windowed, onScroll]);
  const [from, to] = windowed ? visibleRange(sorted.length, view.top, view.height, rowH) : [0, sorted.length];
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!windowed || !body) return;
    const real = [...body.querySelectorAll<HTMLElement>("tr[data-row-id]")];
    if (real.length < 5) return;
    const h = real.reduce((t, r) => t + r.offsetHeight, 0) / real.length;
    if (h > 10 && Math.abs(h - rowH) > 0.5) setRowH(h);
  }, [windowed, rowH, from, to]);

  const selectable = !!onSelectedChange;
  useEdgeScroll(wrapRef, !loading && sorted.length > 0); // a table wider than its box glides sideways while the mouse rests near an edge

  // TKT-0564: only a table wider than its box keeps its first columns in place. Checked after every render and on every resize.
  useEffect(() => {
    const box = wrapRef.current;
    const table = box?.querySelector("table");
    if (!box || !table) return;
    const check = () => {
      fitWide(box, table, selectable ? 3 : 2);
      if (peek && peekTable) fitPeek(box, table, peek);
    };
    check();
    const seen = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    seen?.observe(box);
    seen?.observe(table);
    window.addEventListener("resize", check);
    return () => { seen?.disconnect(); window.removeEventListener("resize", check); };
  });
  const toggle = (id: string) => {
    if (!onSelectedChange) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange(next);
  };
  const allIds = useMemo(() => sorted.map(rowKey), [sorted, rowKey]);
  const allChecked = selectable && allIds.length > 0 && allIds.every((id) => selected?.has(id));
  const someChecked = selectable && !allChecked && allIds.some((id) => selected?.has(id));
  const toggleAll = () => onSelectedChange?.(allChecked ? new Set() : new Set(allIds));

  if (loading) {
    return (
      <div className="u2-table__wrap" aria-busy="true" aria-label={`${caption}, loading`}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="u2-skeleton u2-table__skeleton-row" />
        ))}
      </div>
    );
  }
  const groupLabel = (level: number, key: string) => { const c = columns.find((x) => x.id === levels[level]); return `${c?.header}: ${c?.valueLabel?.(key) ?? readableKey(key)}`; };
  const tools = toolColumns.length > 0 && (keepTools || rows.length > 1) ? (
    <TableTools caption={caption} columns={toolColumns} rows={rows} filters={filters} onFilters={setFilters} group={grouping} onGroup={(id) => { setGroupChoice({ caption, id }); setFlipped(new Set()); }} shown={sorted.length}
      defaultGroup={defaultGroup} onMakeDefault={makeDefaultGroup ? () => { writeGroupDefault(window.localStorage, caption, grouping); pushPreference(groupDefaultKey(caption), grouping); setDefaultVersion((v) => v + 1); } : undefined}
      end={allGroupPaths.length > 0 || (keepTools && grouping) ? (
        <>
          <Button size="sm" variant="ghost" disabled={allGroupPaths.length === 0} onClick={() => setFlipped(new Set(allOpen ? [] : allGroupPaths))}>
            {/* both words are laid on top of each other, so the button keeps one width */}
            <span className="u2-swap"><span data-off={allOpen || undefined}>Expand all</span><span data-off={!allOpen || undefined}>Collapse all</span></span>
          </Button>
          {toolbarEnd}
        </>
      ) : toolbarEnd} />
  ) : toolbarEnd ? (
    <div className="u2-tt u2-tt--end-only">{<span className="u2-tt__end">{toolbarEnd}</span>}</div>
  ) : null;

  // The tools can be drawn in a slot on the page's own toolbar (Billing puts them on the search line).
  const toolsNode = toolsInto === undefined ? tools : toolsInto && tools ? createPortal(tools, toolsInto) : null;

  if (sorted.length === 0) {
    return (
      <>
        {toolsNode}
        <p className="u2-table__empty">{rows.length > 0 ? "No rows match the filters." : emptyText}</p>
      </>
    );
  }

  if (phone) {
    const render = card ?? ((r: T) => <DefaultCard columns={columns} row={r} />);
    const cardItem = (r: T) => (
      <li key={rowKey(r)} className="u2-cards__item">
        {render(r)}
      </li>
    );
    const cardItems = (list: readonly T[], scope: string) => {
      if (!nesting) return list.map(cardItem);
      return nestRows(list, nesting.by).map((n) => {
        if (n.rows.length === 1) return cardItem(n.rows[0] as T);
        const key = `${scope}|${n.key}`;
        const open = opened.has(key);
        return (
          <li key={key} className="u2-nest">
            <button type="button" className="u2-group__head u2-nest__head" aria-expanded={open} onClick={() => flipNest(key)}>
              <span className="u2-topic__arrow" aria-hidden="true">▶</span>
              {columns.slice(0, 2).map((c) => <span key={c.id}>{nesting.cell(c.id, n.rows)}</span>)}
            </button>
            {open && <ul className="u2-cards">{n.rows.map(cardItem)}</ul>}
          </li>
        );
      });
    };
    return (
      <>
        {toolsNode}
        {(() => {
          const list = groups ? (
          (function cardsOf(list: GroupNode<T>[]): ReactNode {
            return list.map((g) => (
              <section key={g.path} className="u2-group" data-level={g.level} data-by={levels[g.level]}>
                <GroupHeader label={groupLabel(g.level, g.key)} level={g.level} count={g.rows.length} open={groupOpen(g.path)} onToggle={() => flipGroup(g.path)} />
                {groupOpen(g.path) && (g.children ? cardsOf(g.children) : <ul className="u2-cards" aria-label={`${caption}, ${g.key}`}>{cardItems(g.rows, g.path)}</ul>)}
              </section>
            ));
          })(groups)
        ) : (
          <ul className="u2-cards" aria-label={caption}>{cardItems(sorted, "")}</ul>
          );
          return peek ? <PeekBox count={peek}>{list}</PeekBox> : list;
        })()}
      </>
    );
  }

  const fixed = columns.reduce((sum, c) => sum + (c.width ?? 0), 0) + (selectable ? 28 : 0);
  const span = columns.length + (selectable ? 1 : 0);
  const renderRow = (r: T, position: number) => {
    const id = rowKey(r);
    return <Row key={id} row={r} id={id} position={position} columns={columns} checked={selectable ? !!selected?.has(id) : null} active={activeKey === id} onToggle={selectable ? toggle : null} />;
  };
  const renderList = (list: readonly T[], scope: string) => {
    if (!nesting) return list.map((r, i) => renderRow(r, i + 2));
    return nestRows(list, nesting.by).map((n) => {
      if (n.rows.length === 1) return renderRow(n.rows[0] as T, 2);
      const key = `${scope}|${n.key}`;
      const open = opened.has(key);
      return (
        <Fragment key={key}>
          <tr className="u2-table__nest">
            {selectable && <td className="u2-table__check" />}
            {columns.map((c, i) => (
              <td key={c.id} className={clsx(c.numeric && "u2-table__num", c.align && `u2-table__${c.align}`)}>
                {i === 0 ? (
                  <button type="button" className="u2-nest__toggle" aria-expanded={open} onClick={() => flipNest(key)}>
                    <span className="u2-topic__arrow" aria-hidden="true">▶</span> <span className="u2-nest__label">{nesting.cell(c.id, n.rows)}</span>
                  </button>
                ) : (
                  nesting.cell(c.id, n.rows)
                )}
              </td>
            ))}
          </tr>
          {open && n.rows.map((r) => renderRow(r, 2))}
        </Fragment>
      );
    });
  };
  return (
    <>
    {toolsNode}
    <div className="u2-table__wrap" tabIndex={0} role="region" aria-label={caption} ref={wrapRef} onScroll={windowed ? onScroll : undefined}>
      <table className={clsx("u2-table", nesting && "u2-table--nest", grouping && "u2-table--grouped")} style={{ minWidth: fixed }} aria-rowcount={windowed ? sorted.length + 1 : undefined}>
        <caption className="u2-visually-hidden">{caption}</caption>
        <colgroup>
          {selectable && <col style={{ width: 28 }} />}
          {columns.map((c) => (
            <col key={c.id} style={c.width ? { width: c.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {selectable && (
              <th className="u2-table__check">
                <input
                  type="checkbox"
                  checked={!!allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = !!someChecked;
                  }}
                  onChange={toggleAll}
                  aria-label="Select all rows"
                />
              </th>
            )}
            {columns.map((c) => {
              const active = sort?.id === c.id;
              return (
                <th
                  key={c.id}
                  title={c.title ?? c.header}
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : c.sortValue ? "none" : undefined}
                  className={clsx(c.numeric && "u2-table__num", c.align && `u2-table__${c.align}`)}
                >
                  {c.sortValue ? (
                    <button type="button" className="u2-table__sort" onClick={() => setSort(active && sort.dir === "asc" ? { id: c.id, dir: "desc" } : { id: c.id, dir: "asc" })}>
                      {c.header}
                      <span aria-hidden="true">{active ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}</span>
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {groups ? (
            (function rowsOf(list: GroupNode<T>[]): ReactNode {
              return list.map((g) => (
                <GroupRows key={g.path} span={span} level={g.level} label={groupLabel(g.level, g.key)} count={g.rows.length} open={groupOpen(g.path)} onToggle={() => flipGroup(g.path)}>
                  {!groupOpen(g.path) ? null : g.children ? rowsOf(g.children) : renderList(g.rows, g.path)}
                </GroupRows>
              ));
            })(groups)
          ) : (
            <>
              {windowed && from > 0 && <Spacer height={from * rowH} span={span} />}
              {nesting ? renderList(sorted, "") : sorted.slice(from, to).map((r, i) => renderRow(r, from + i + 2))}
              {windowed && to < sorted.length && <Spacer height={(sorted.length - to) * rowH} span={span} />}
            </>
          )}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** "StaffInterview" reads as "Staff interview"; an empty value as "Not set". Names with other shapes are left alone. */
function readableKey(key: string): string {
  if (key === "" || key === "(blank)") return "Not set";
  if (!/^(Staff|Teacher|Ambassador|Feedback|Offer|Task)[A-Z][a-z]+$/.test(key)) return key;
  return key.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`);
}

function GroupHeader({ label, level = 0, count, open, onToggle }: { label: string; level?: number; count: number; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="u2-group__head" data-level={level} aria-expanded={open} onClick={onToggle}>
      <span className="u2-topic__arrow" aria-hidden="true">▶</span> {label} <span className="u2-muted">({count})</span>
    </button>
  );
}

function GroupRows({ span, label, level = 0, count, open, onToggle, children }: { span: number; level?: number; label: string; count: number; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <>
      <tr className="u2-table__group">
        <td colSpan={span}>
          <GroupHeader label={label} level={level} count={count} open={open} onToggle={onToggle} />
        </td>
      </tr>
      {children}
    </>
  );
}
