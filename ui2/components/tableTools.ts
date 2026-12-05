/** Pure rules for the filter and group tools every DataTable has (ticket TKT-0327). */
export type Cell = string | number | null | undefined;
export const BLANK = "(blank)";

/** The text a value is filtered and grouped by. Blanks all become one value. */
export const valueKey = (v: Cell): string => (v === null || v === undefined || String(v).trim() === "" ? BLANK : String(v).trim());

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const byLabel = (a: string, b: string) => (a === BLANK ? 1 : b === BLANK ? -1 : collator.compare(a, b));

/** Distinct values of a column with how many rows have each, natural order, blank last. */
export function distinctValues<T>(rows: readonly T[], get: (r: T) => Cell): { value: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = valueKey(get(r));
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].map(([value, count]) => ({ value, count })).sort((a, b) => byLabel(a.value, b.value));
}

export type Filters = Readonly<Record<string, ReadonlySet<string>>>;

/** Keeps rows whose value, in every filtered column, is one of the chosen values. An empty choice means no filter. */
export function applyFilters<T>(rows: readonly T[], getters: Readonly<Record<string, (r: T) => Cell>>, filters: Filters): readonly T[] {
  const active = Object.entries(filters).filter(([id, set]) => set.size > 0 && getters[id]);
  if (active.length === 0) return rows;
  return rows.filter((r) => active.every(([id, set]) => set.has(valueKey((getters[id] as (r: T) => Cell)(r)))));
}

/** Flip one value in one column's choice, returning new filters. */
export function toggleFilter(filters: Filters, columnId: string, value: string): Filters {
  const next = new Set(filters[columnId] ?? []);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  const out = { ...filters, [columnId]: next };
  if (next.size === 0) delete (out as Record<string, unknown>)[columnId];
  return out;
}

export const activeFilterCount = (filters: Filters) => Object.values(filters).reduce((n, s) => n + (s.size > 0 ? 1 : 0), 0);

export interface Group<T> { key: string; rows: T[] }
/** Splits rows into groups by a column. `dir` "desc" reverses the group order (TKT-0523, the table is sorted by this column, descending); blank stays last. Rows keep their current (sorted) order inside a group. Groups are in natural order, blank last. */
export function groupRows<T>(rows: readonly T[], get: (r: T) => Cell, dir: "asc" | "desc" = "asc"): Group<T>[] {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = valueKey(get(r));
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return [...m].map(([key, list]) => ({ key, rows: list })).sort((a, b) => (a.key === BLANK || b.key === BLANK || dir === "asc" ? byLabel(a.key, b.key) : byLabel(b.key, a.key)));
}

/** TKT-0458: rows that share a key become one cluster, in the order the first of them appears, so the table's sorting is kept. */
export function nestRows<T>(rows: readonly T[], keyOf: (r: T) => string): Group<T>[] {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = keyOf(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return [...m].map(([key, list]) => ({ key, rows: list }));
}

// TKT-0431: grouped tables always open with every group closed (the person opens the ones they want), however few rows there are.

/** TKT-0428: the grouping a person made their default for one table. Kept in this browser only, one entry per table caption. */
export const groupDefaultKey = (caption: string) => `u2.groupDefault:${caption}`;
export function readGroupDefault(storage: Pick<Storage, "getItem"> | null | undefined, caption: string): string {
  try {
    return storage?.getItem(groupDefaultKey(caption)) ?? "";
  } catch {
    return "";
  }
}
/** An empty id means "no grouping" and removes the default. A browser that refuses storage (private mode) just does not keep it. */
export function writeGroupDefault(storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined, caption: string, id: string): void {
  try {
    if (!storage) return;
    if (id) storage.setItem(groupDefaultKey(caption), id);
    else storage.removeItem(groupDefaultKey(caption));
  } catch {
    /* not kept */
  }
}

/** TKT-0480: up to three levels of grouping, kept as one text ("type,by") so a saved default holds the whole chain. */
export const MAX_GROUP_LEVELS = 3;
export const groupLevels = (value: string): string[] => [...new Set(value.split(",").filter(Boolean))].slice(0, MAX_GROUP_LEVELS);

export interface GroupNode<T> { key: string; path: string; level: number; rows: T[]; children: GroupNode<T>[] | null }

/** Rows split by the first column, each group split again by the next, and so on. `path` names a group among all of them (for opening and closing). */
export function groupTree<T>(rows: readonly T[], gets: readonly ((r: T) => Cell)[], level = 0, parent = "", dirs: readonly ("asc" | "desc")[] = []): GroupNode<T>[] {
  return groupRows(rows, gets[level]!, dirs[level]).map((g) => {
    const path = parent ? `${parent}\u001f${g.key}` : g.key;
    return { key: g.key, path, level, rows: g.rows, children: level + 1 < gets.length ? groupTree(g.rows, gets, level + 1, path, dirs) : null };
  });
}
