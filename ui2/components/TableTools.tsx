"use client";

import { usePortalContainer } from "@/ui2/components/DialogContent";
import * as Popover from "@radix-ui/react-popover";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { activeFilterCount, distinctValues, toggleFilter, type Cell, type Filters, groupLevels, MAX_GROUP_LEVELS } from "./tableTools";

export interface ToolColumn<T> { id: string; header: string; get: (r: T) => Cell; show?: (value: string) => string }

const MAX_SHOWN = 200;
/** A column is good to group by when it has a handful of values, not one per row. */
const GROUPABLE_MAX = 60;

/**
 * The tools every table has: Filter (pick values per column), Group by, chips for what is filtered, and a count.
 * Works the same on a phone, where the table is a list of cards.
 */
export function TableTools<T>({ caption, columns, rows, filters, onFilters, group, onGroup, shown, defaultGroup, onMakeDefault, end }: {
  caption: string;
  columns: readonly ToolColumn<T>[];
  rows: readonly T[];
  filters: Filters;
  onFilters: (f: Filters) => void;
  group: string;
  onGroup: (id: string) => void;
  shown: number;
  /** The grouping this person saved as the default for this table ("" for none), and how to save the current one (TKT-0428). */
  defaultGroup: string;
  /** Missing: the page offers its own Make default and this bar draws none. */
  onMakeDefault?: () => void;
  /** An action that belongs on this line, such as Enroll a Student (TKT-0429). */
  end?: ReactNode;
}) {
  const portalContainer = usePortalContainer();
  const [open, setOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const groupId = useId();
  const levels = groupLevels(group).filter((l) => columns.some((c) => c.id === l));
  const n = activeFilterCount(filters);
  const groupable = useMemo(() => columns.filter((c) => distinctValues(rows, c.get).length <= GROUPABLE_MAX), [columns, rows]);
  const label = (id: string) => columns.find((c) => c.id === id)?.header ?? id;

  return (
    <div className="u2-tt" role="toolbar" aria-label={`${caption}: filter and group`}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button size="sm" variant="ghost" aria-haspopup="dialog">{n ? `Filter (${n})` : "Filter"}</Button>
        </Popover.Trigger>
        <Popover.Portal container={portalContainer}>
          <Popover.Content className="u2-portal u2-tt__panel" align="start" sideOffset={4} collisionPadding={8} aria-label={`Filter ${caption}`}>
            {open && <FilterSections columns={columns} rows={rows} filters={filters} onFilters={onFilters} />}
            <div className="u2-tt__foot">
              <Button size="sm" variant="ghost" disabled={n === 0} disabledReason="Nothing is filtered." onClick={() => onFilters({})}>Clear filters</Button>
              <Popover.Close asChild><Button size="sm" variant="secondary">Done</Button></Popover.Close>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {/* TKT-0482: Group by is a button that opens up like Filter, so the bar is two buttons and no extra text. */}
      <Popover.Root open={groupOpen} onOpenChange={setGroupOpen}>
        <Popover.Trigger asChild>
          <Button size="sm" variant="ghost" aria-haspopup="dialog">{levels.length ? `Group by (${levels.length})` : "Group by"}</Button>
        </Popover.Trigger>
        <Popover.Portal container={portalContainer}>
          <Popover.Content className="u2-portal u2-tt__panel u2-tt__panel--group" align="start" sideOffset={4} collisionPadding={8} aria-label={`Group ${caption}`}>
            <div className="u2-tt__sections u2-tt__levels">
              {/* TKT-0480: one list, then "Then by" for a second and third level once the level before it is chosen. */}
              {Array.from({ length: Math.min(levels.length + 1, MAX_GROUP_LEVELS) }, (_, i) => (
                <label key={i} className="u2-tt__level">
                  <span>{i === 0 ? "Group by" : "Then by"}</span>
                  <select
                    id={i === 0 ? groupId : undefined} className="u2-input" aria-label={i === 0 ? "Group by" : `Then by, level ${i + 1}`} value={levels[i] ?? ""}
                    onChange={(e) => onGroup((e.target.value ? [...levels.slice(0, i), e.target.value, ...levels.slice(i + 1).filter((l) => l !== e.target.value)] : levels.slice(0, i)).join(","))}
                  >
                    <option value="">{i === 0 ? "None" : "Nothing"}</option>
                    {groupable.filter((c) => c.id === levels[i] || !levels.slice(0, i).includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.header}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="u2-tt__foot">
              <Button size="sm" variant="ghost" disabled={levels.length === 0} disabledReason="Nothing is grouped." onClick={() => onGroup("")}>Clear grouping</Button>
              {onMakeDefault && group !== defaultGroup && <Button size="sm" variant="ghost" onClick={onMakeDefault}>Make default</Button>}
              <Popover.Close asChild><Button size="sm" variant="secondary">Done</Button></Popover.Close>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {Object.entries(filters).filter(([, s]) => s.size > 0).map(([id, set]) => (
        <button key={id} type="button" className="u2-tt__chip" aria-label={`Remove filter ${label(id)}`} onClick={() => onFilters(Object.fromEntries(Object.entries(filters).filter(([k]) => k !== id)))}>
          {label(id)}: {[...set].map((v) => columns.find((c) => c.id === id)?.show?.(v) ?? v).join(", ")} <span aria-hidden="true">✕</span>
        </button>
      ))}
      {/* TKT-0429: the plain "N rows" repeated the count the page already shows, so it is spoken but not drawn; a filtered "5 of 26 rows" is shown. */}
      {shown === rows.length ? <span className="u2-visually-hidden" role="status" aria-live="polite">{rows.length} rows</span> : <span className="u2-tt__count" role="status" aria-live="polite">{`${shown} of ${rows.length} rows`}</span>}
      {end && <span className="u2-tt__end">{end}</span>}
    </div>
  );
}

function FilterSections<T>({ columns, rows, filters, onFilters }: { columns: readonly ToolColumn<T>[]; rows: readonly T[]; filters: Filters; onFilters: (f: Filters) => void }) {
  return (
    <div className="u2-tt__sections">
      {columns.map((c) => <Section key={c.id} column={c} rows={rows} filters={filters} onFilters={onFilters} />)}
    </div>
  );
}

function Section<T>({ column, rows, filters, onFilters }: { column: ToolColumn<T>; rows: readonly T[]; filters: Filters; onFilters: (f: Filters) => void }) {
  const [openSection, setOpenSection] = useState(false);
  const [q, setQ] = useState("");
  const chosen = filters[column.id];
  const values = useMemo(() => (openSection ? distinctValues(rows, column.get) : []), [openSection, rows, column]);
  const text = (v: string) => column.show?.(v) ?? v;
  const shown = values.filter((v) => text(v.value).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <details onToggle={(e) => setOpenSection((e.target as HTMLDetailsElement).open)}>
      <summary>{column.header}{chosen?.size ? ` (${chosen.size} chosen)` : ""}</summary>
      {openSection && (
        <div className="u2-tt__values">
          {values.length > 8 && <input type="search" className="u2-input" placeholder={`Search ${column.header}`} aria-label={`Search values of ${column.header}`} value={q} onChange={(e) => setQ(e.target.value)} />}
          {shown.slice(0, MAX_SHOWN).map((v) => (
            <label key={v.value} className="u2-tt__value">
              <input type="checkbox" checked={!!chosen?.has(v.value)} onChange={() => onFilters(toggleFilter(filters, column.id, v.value))} />
              <span>{text(v.value)}</span>
              <span className="u2-muted">{v.count}</span>
            </label>
          ))}
          {shown.length > MAX_SHOWN && <p className="u2-muted">Showing {MAX_SHOWN} of {shown.length}. Type to narrow the list.</p>}
          {shown.length === 0 && <p className="u2-muted">No values match.</p>}
        </div>
      )}
    </details>
  );
}
