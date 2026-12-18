import { getTableColumns, getTableName, is, SQL } from 'drizzle-orm';
import { PgColumn, PgDialect, PgTable } from 'drizzle-orm/pg-core';

type Row = Record<string, any>;
type RowContext = Record<string, Row | null>;

interface TableMeta {
  name: string;
  columns: Record<string, PgColumn>;
  sqlToJs: Record<string, string>;
}

const COMPOSITE_UNIQUES: Record<string, string[][]> = {
  role_permissions: [['roleId', 'permissionId']],
  store_staff: [['storeId', 'userId']],
  favorites: [['customerId', 'storeId']],
  biometric_credentials: [['userId', 'deviceId']],
  push_tokens: [['userId', 'appId']],
};

const dialect = new PgDialect();

class InMemoryDatabase {
  private tables = new Map<string, Row[]>();
  private nextIds = new Map<string, number>();
  private metas = new Map<string, TableMeta>();

  private registerTable(table: PgTable): TableMeta {
    const name = getTableName(table);
    const existing = this.metas.get(name);
    if (existing) return existing;

    const columns = getTableColumns(table) as Record<string, PgColumn>;
    const sqlToJs: Record<string, string> = {};
    for (const [jsKey, col] of Object.entries(columns)) {
      sqlToJs[col.name] = jsKey;
    }
    const meta: TableMeta = { name, columns, sqlToJs };
    this.metas.set(name, meta);
    if (!this.tables.has(name)) {
      this.tables.set(name, []);
    }
    if (!this.nextIds.has(name)) {
      this.nextIds.set(name, 1);
    }
    return meta;
  }

  private getRows(tableName: string): Row[] {
    let rows = this.tables.get(tableName);
    if (!rows) {
      rows = [];
      this.tables.set(tableName, rows);
    }
    return rows;
  }

  private resolveColumnValue(ctx: RowContext, tableName: string | null, colName: string): any {
    if (tableName) {
      const row = ctx[tableName];
      if (!row) return null;
      const meta = this.metas.get(tableName);
      const jsKey = meta?.sqlToJs[colName] ?? colName;
      return row[jsKey] ?? null;
    }
    for (const [tName, row] of Object.entries(ctx)) {
      if (!row) continue;
      const meta = this.metas.get(tName);
      const jsKey = meta?.sqlToJs[colName];
      if (jsKey && jsKey in row) return row[jsKey];
      if (colName in row) return row[colName];
    }
    return null;
  }

  private evaluateSqlExpression(expr: SQL, ctx: RowContext): any {
    const { sql: rawSql, params } = dialect.sqlToQuery(expr);
    return this.evalSqlString(rawSql, params, ctx);
  }

  private evalSqlString(sqlStr: string, params: unknown[], ctx: RowContext): any {
    const tokens = tokenizeSql(sqlStr);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpr = (): any => parseOr();

    const parseOr = (): any => {
      let left = parseAnd();
      while (peek()?.type === 'ident' && peek()!.value.toLowerCase() === 'or') {
        consume();
        const right = parseAnd();
        left = Boolean(left) || Boolean(right);
      }
      return left;
    };

    const parseAnd = (): any => {
      let left = parseNot();
      while (peek()?.type === 'ident' && peek()!.value.toLowerCase() === 'and') {
        consume();
        const right = parseNot();
        left = Boolean(left) && Boolean(right);
      }
      return left;
    };

    const parseNot = (): any => {
      if (peek()?.type === 'ident' && peek()!.value.toLowerCase() === 'not') {
        consume();
        return !parseNot();
      }
      return parseComparison();
    };

    const parseComparison = (): any => {
      const left = parseAdditive();
      const tok = peek();
      if (!tok) return left;

      if (tok.type === 'ident') {
        const lower = tok.value.toLowerCase();
        if (lower === 'is') {
          consume();
          let negated = false;
          if (peek()?.type === 'ident' && peek()!.value.toLowerCase() === 'not') {
            consume();
            negated = true;
          }
          if (peek()?.type === 'ident' && peek()!.value.toLowerCase() === 'null') {
            consume();
            const isNull = left === null || left === undefined;
            return negated ? !isNull : isNull;
          }
        }
        if (lower === 'in' && tokens[pos + 1]?.value === '(') {
          consume(); // 'in'
          consume(); // '('
          const list: any[] = [];
          while (peek() && peek()!.value !== ')') {
            list.push(parseExpr());
            if (peek()?.value === ',') consume();
          }
          if (peek()?.value === ')') consume();
          return list.some((item) => valuesEqual(left, item));
        }
        if (lower === 'ilike' || lower === 'like') {
          consume();
          const pattern = String(parseAdditive() ?? '');
          const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
          const re = new RegExp(`^${escaped}$`, lower === 'ilike' ? 'i' : '');
          return re.test(String(left ?? ''));
        }
      }

      if (tok.type === 'op' && ['=', '!=', '<>', '<', '>', '<=', '>='].includes(tok.value)) {
        consume();
        const right = parseAdditive();
        return compareValues(left, right, tok.value);
      }

      return left;
    };

    const parseAdditive = (): any => {
      let left = parsePrimary();
      while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
        const op = consume()!.value;
        const right = parsePrimary();
        if (left instanceof Date && right instanceof IntervalValue) {
          left = new Date(left.getTime() + (op === '+' ? right.ms : -right.ms));
        } else {
          const a = Number(left ?? 0);
          const b = Number(right ?? 0);
          left = op === '+' ? a + b : a - b;
        }
      }
      return left;
    };

    const parsePrimary = (): any => {
      const tok = peek();
      if (!tok) return null;

      if (tok.value === '(') {
        consume();
        const val = parseExpr();
        if (peek()?.value === ')') consume();
        // Handle optional ::cast
        if (peek()?.value === '::') {
          consume();
          consume();
        }
        return val;
      }

      if (tok.type === 'param') {
        consume();
        const idx = Number(tok.value.slice(1)) - 1;
        let val = params[idx];
        if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
          const d = new Date(val);
          if (!Number.isNaN(d.getTime())) val = d;
        }
        return val;
      }

      if (tok.type === 'string') {
        consume();
        return tok.value;
      }

      if (tok.type === 'number') {
        consume();
        return Number(tok.value);
      }

      if (tok.type === 'quoted') {
        consume();
        const first = tok.value;
        if (peek()?.value === '.') {
          consume();
          const secondTok = consume();
          const colName = secondTok?.value ?? '';
          return this.resolveColumnValue(ctx, first, colName);
        }
        return this.resolveColumnValue(ctx, null, first);
      }

      if (tok.type === 'ident') {
        consume();
        const lower = tok.value.toLowerCase();
        if (lower === 'true') return true;
        if (lower === 'false') return false;
        if (lower === 'null') return null;

        if (lower === 'interval' && peek()?.type === 'string') {
          const spec = consume()!.value;
          return new IntervalValue(parseIntervalMs(spec));
        }

        if (peek()?.value === '(') {
          consume(); // '('
          const args: any[] = [];
          while (peek() && peek()!.value !== ')') {
            if (peek()?.value === '*') {
              consume();
              args.push('*');
            } else {
              args.push(parseExpr());
            }
            if (peek()?.value === ',') consume();
          }
          if (peek()?.value === ')') consume();
          if (peek()?.value === '::') {
            consume();
            consume();
          }
          return evalFunction(lower, args);
        }

        if (peek()?.value === '.') {
          consume();
          const colTok = consume();
          return this.resolveColumnValue(ctx, tok.value, colTok?.value ?? '');
        }

        return this.resolveColumnValue(ctx, null, tok.value);
      }

      consume();
      return null;
    };

    return parseExpr();
  }

  private applyRowDefaults(meta: TableMeta, input: Row): Row {
    const out: Row = {};
    for (const [jsKey, col] of Object.entries(meta.columns)) {
      if (input[jsKey] !== undefined) {
        out[jsKey] = input[jsKey];
        continue;
      }
      if ((col as any).columnType === 'PgSerial') {
        const nextId = this.nextIds.get(meta.name) ?? 1;
        this.nextIds.set(meta.name, nextId + 1);
        out[jsKey] = nextId;
        continue;
      }
      if (col.hasDefault) {
        if ((col as any).columnType === 'PgTimestamp') {
          out[jsKey] = new Date();
          continue;
        }
        if (col.default !== undefined && !is(col.default, SQL)) {
          out[jsKey] = structuredClone(col.default);
          continue;
        }
      }
      out[jsKey] = null;
    }
    return out;
  }

  private findConflictRow(meta: TableMeta, candidate: Row, target?: any): Row | undefined {
    const rows = this.getRows(meta.name);
    if (target) {
      const targets = Array.isArray(target) ? target : [target];
      const targetJsKeys = targets.map((t: PgColumn) => meta.sqlToJs[t.name] ?? t.name);
      return rows.find((existing) =>
        targetJsKeys.every((k) => existing[k] !== null && existing[k] !== undefined && valuesEqual(existing[k], candidate[k])),
      );
    }

    const compositeGroups = COMPOSITE_UNIQUES[meta.name];
    if (compositeGroups) {
      for (const group of compositeGroups) {
        const hit = rows.find((existing) => group.every((k) => valuesEqual(existing[k], candidate[k])));
        if (hit) return hit;
      }
    }

    for (const [jsKey, col] of Object.entries(meta.columns)) {
      if ((col as any).isUnique && candidate[jsKey] !== null && candidate[jsKey] !== undefined) {
        const hit = rows.find((existing) => valuesEqual(existing[jsKey], candidate[jsKey]));
        if (hit) return hit;
      }
    }

    return undefined;
  }

  private hasConflict(meta: TableMeta, candidate: Row, target?: any): boolean {
    return Boolean(this.findConflictRow(meta, candidate, target));
  }

  select(fields?: Record<string, any>) {
    const self = this;
    let fromTable: PgTable | null = null;
    const joins: Array<{ type: 'inner' | 'left'; table: PgTable; on: SQL }> = [];
    let whereExpr: SQL | undefined;
    let orderByExprs: any[] = [];
    let groupByCols: PgColumn[] = [];
    let limitNum: number | undefined;
    let offsetNum: number | undefined;

    const executeSelect = (): Row[] => {
      if (!fromTable) return [];
      const fromMeta = self.registerTable(fromTable);
      let contexts: RowContext[] = self.getRows(fromMeta.name).map((r) => ({ [fromMeta.name]: r }));

      for (const j of joins) {
        const jMeta = self.registerTable(j.table);
        const jRows = self.getRows(jMeta.name);
        const nextContexts: RowContext[] = [];
        for (const ctx of contexts) {
          let matched = false;
          for (const jr of jRows) {
            const candidate: RowContext = { ...ctx, [jMeta.name]: jr };
            if (Boolean(self.evaluateSqlExpression(j.on, candidate))) {
              nextContexts.push(candidate);
              matched = true;
            }
          }
          if (!matched && j.type === 'left') {
            nextContexts.push({ ...ctx, [jMeta.name]: null });
          }
        }
        contexts = nextContexts;
      }

      if (whereExpr) {
        contexts = contexts.filter((ctx) => Boolean(self.evaluateSqlExpression(whereExpr!, ctx)));
      }

      if (orderByExprs.length > 0 && groupByCols.length === 0) {
        const sortSpecs = orderByExprs.map((expr) => {
          if (is(expr, PgColumn)) {
            return {
              isDesc: false,
              tableName: getTableName(expr.table as PgTable),
              colName: expr.name,
            };
          }
          const { sql: rawSql } = dialect.sqlToQuery(expr as SQL);
          const isDesc = /\s+desc\s*$/i.test(rawSql);
          const clean = rawSql.replace(/\s+(asc|desc)\s*$/i, '').trim();
          const m = clean.match(/^"([^"]+)"\."([^"]+)"$/);
          return {
            isDesc,
            tableName: m?.[1] ?? null,
            colName: m?.[2] ?? clean.replace(/"/g, ''),
          };
        });
        contexts.sort((a, b) => {
          for (const spec of sortSpecs) {
            const va = self.resolveColumnValue(a, spec.tableName, spec.colName);
            const vb = self.resolveColumnValue(b, spec.tableName, spec.colName);
            const cmp = compareForSort(va, vb);
            if (cmp !== 0) return spec.isDesc ? -cmp : cmp;
          }
          return 0;
        });
      }

      const hasAggregate =
        fields &&
        Object.values(fields).some((v) => isAggregateField(v));

      let resultRows: Row[];
      if (groupByCols.length > 0) {
        const groups = new Map<string, { keyRow: RowContext; items: RowContext[] }>();
        for (const ctx of contexts) {
          const keyVals = groupByCols.map((col) => {
            const tName = getTableName(col.table as PgTable);
            const meta = self.metas.get(tName);
            const jsKey = meta?.sqlToJs[col.name] ?? col.name;
            return ctx[tName]?.[jsKey] ?? null;
          });
          const mapKey = JSON.stringify(keyVals);
          let entry = groups.get(mapKey);
          if (!entry) {
            entry = { keyRow: ctx, items: [] };
            groups.set(mapKey, entry);
          }
          entry.items.push(ctx);
        }
        resultRows = Array.from(groups.values()).map((g) => projectAggregateRow(fields!, g.items, g.keyRow, self));
      } else if (hasAggregate && fields) {
        resultRows = [projectAggregateRow(fields, contexts, contexts[0] ?? {}, self)];
      } else {
        resultRows = contexts.map((ctx) => projectRow(fields, fromMeta, ctx, self));
      }

      if (offsetNum !== undefined) {
        resultRows = resultRows.slice(offsetNum);
      }
      if (limitNum !== undefined) {
        resultRows = resultRows.slice(0, limitNum);
      }
      return resultRows;
    };

    const builder: any = {
      from(table: PgTable) {
        fromTable = table;
        return builder;
      },
      innerJoin(table: PgTable, on: SQL) {
        joins.push({ type: 'inner', table, on });
        return builder;
      },
      leftJoin(table: PgTable, on: SQL) {
        joins.push({ type: 'left', table, on });
        return builder;
      },
      where(cond: SQL | undefined) {
        whereExpr = cond;
        return builder;
      },
      orderBy(...cols: any[]) {
        orderByExprs = cols;
        return builder;
      },
      groupBy(...cols: PgColumn[]) {
        groupByCols = cols;
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      offset(n: number) {
        offsetNum = n;
        return builder;
      },
      then(onFulfilled?: (val: Row[]) => any, onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeSelect).then(onFulfilled, onRejected);
      },
      catch(onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeSelect).catch(onRejected);
      },
      finally(onFinally?: () => void) {
        return Promise.resolve().then(executeSelect).finally(onFinally);
      },
    };
    return builder;
  }

  insert(table: PgTable) {
    const self = this;
    const meta = self.registerTable(table);
    let valuesList: Row[] = [];
    let ignoreConflicts = false;
    let conflictTarget: any;
    let conflictUpdateSet: Row | undefined;
    let shouldReturn = false;

    const executeInsert = (): Row[] => {
      const tableRows = self.getRows(meta.name);
      const inserted: Row[] = [];
      for (const raw of valuesList) {
        const prepared = self.applyRowDefaults(meta, raw);
        const existing = (ignoreConflicts || conflictUpdateSet) ? self.findConflictRow(meta, prepared, conflictTarget) : undefined;
        if (existing) {
          if (conflictUpdateSet) {
            const ctx: RowContext = { [meta.name]: existing };
            for (const [key, val] of Object.entries(conflictUpdateSet)) {
              if (val === undefined) continue;
              if (is(val, SQL)) {
                existing[key] = self.evaluateSqlExpression(val, ctx);
              } else {
                existing[key] = val;
              }
            }
            inserted.push(structuredClone(existing));
          }
          continue;
        }
        tableRows.push(prepared);
        inserted.push(structuredClone(prepared));
      }
      return shouldReturn ? inserted : inserted;
    };

    const builder: any = {
      values(vals: Row | Row[]) {
        valuesList = Array.isArray(vals) ? vals : [vals];
        return builder;
      },
      onConflictDoNothing(opts?: { target?: any }) {
        ignoreConflicts = true;
        conflictTarget = opts?.target;
        return builder;
      },
      onConflictDoUpdate(opts: { target: any; set: Row }) {
        conflictTarget = opts.target;
        conflictUpdateSet = opts.set;
        return builder;
      },
      returning() {
        shouldReturn = true;
        return builder;
      },
      then(onFulfilled?: (val: Row[]) => any, onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeInsert).then(onFulfilled, onRejected);
      },
      catch(onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeInsert).catch(onRejected);
      },
      finally(onFinally?: () => void) {
        return Promise.resolve().then(executeInsert).finally(onFinally);
      },
    };
    return builder;
  }

  update(table: PgTable) {
    const self = this;
    const meta = self.registerTable(table);
    let setData: Row = {};
    let whereExpr: SQL | undefined;
    let shouldReturn = false;

    const executeUpdate = (): Row[] => {
      const tableRows = self.getRows(meta.name);
      const updated: Row[] = [];
      for (const row of tableRows) {
        const ctx: RowContext = { [meta.name]: row };
        if (!whereExpr || Boolean(self.evaluateSqlExpression(whereExpr, ctx))) {
          for (const [key, val] of Object.entries(setData)) {
            if (val === undefined) continue;
            if (is(val, SQL)) {
              row[key] = self.evaluateSqlExpression(val, ctx);
            } else {
              row[key] = val;
            }
          }
          updated.push(structuredClone(row));
        }
      }
      return shouldReturn ? updated : updated;
    };

    const builder: any = {
      set(data: Row) {
        setData = data;
        return builder;
      },
      where(cond: SQL | undefined) {
        whereExpr = cond;
        return builder;
      },
      returning() {
        shouldReturn = true;
        return builder;
      },
      then(onFulfilled?: (val: Row[]) => any, onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeUpdate).then(onFulfilled, onRejected);
      },
      catch(onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeUpdate).catch(onRejected);
      },
      finally(onFinally?: () => void) {
        return Promise.resolve().then(executeUpdate).finally(onFinally);
      },
    };
    return builder;
  }

  delete(table: PgTable) {
    const self = this;
    const meta = self.registerTable(table);
    let whereExpr: SQL | undefined;

    const executeDelete = (): Row[] => {
      const tableRows = self.getRows(meta.name);
      const deleted: Row[] = [];
      const kept: Row[] = [];
      for (const row of tableRows) {
        const ctx: RowContext = { [meta.name]: row };
        if (!whereExpr || Boolean(self.evaluateSqlExpression(whereExpr, ctx))) {
          deleted.push(structuredClone(row));
        } else {
          kept.push(row);
        }
      }
      self.tables.set(meta.name, kept);
      return deleted;
    };

    const builder: any = {
      where(cond: SQL | undefined) {
        whereExpr = cond;
        return builder;
      },
      returning() {
        return builder;
      },
      then(onFulfilled?: (val: Row[]) => any, onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeDelete).then(onFulfilled, onRejected);
      },
      catch(onRejected?: (err: any) => any) {
        return Promise.resolve().then(executeDelete).catch(onRejected);
      },
      finally(onFinally?: () => void) {
        return Promise.resolve().then(executeDelete).finally(onFinally);
      },
    };
    return builder;
  }

  async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    const snapshotTables = new Map<string, Row[]>();
    for (const [k, v] of this.tables.entries()) {
      snapshotTables.set(k, structuredClone(v));
    }
    const snapshotIds = new Map(this.nextIds);
    try {
      return await fn(this);
    } catch (err) {
      this.tables = snapshotTables;
      this.nextIds = snapshotIds;
      throw err;
    }
  }

  async execute(_query: SQL) {
    return { rows: [{ '?column?': 1 }] };
  }
}

function isAggregateField(val: any): boolean {
  if (!is(val, SQL)) return false;
  const { sql: raw } = dialect.sqlToQuery(val);
  return /\b(count|sum|avg|min|max)\s*\(/i.test(raw);
}

function projectRow(fields: Record<string, any> | undefined, fromMeta: TableMeta, ctx: RowContext, db: InMemoryDatabase): Row {
  if (!fields) {
    return structuredClone(ctx[fromMeta.name] ?? {});
  }
  const out: Row = {};
  for (const [key, val] of Object.entries(fields)) {
    if (is(val, PgTable)) {
      const tName = getTableName(val);
      out[key] = ctx[tName] ? structuredClone(ctx[tName]) : null;
    } else if (is(val, PgColumn)) {
      const tName = getTableName(val.table as PgTable);
      out[key] = (db as any).resolveColumnValue(ctx, tName, val.name);
    } else if (is(val, SQL)) {
      out[key] = (db as any).evaluateSqlExpression(val, ctx);
    } else if (val && typeof val === 'object') {
      out[key] = projectRow(val, fromMeta, ctx, db);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function projectAggregateRow(fields: Record<string, any>, contexts: RowContext[], firstCtx: RowContext, db: InMemoryDatabase): Row {
  const out: Row = {};
  for (const [key, val] of Object.entries(fields)) {
    if (is(val, PgColumn)) {
      const tName = getTableName(val.table as PgTable);
      out[key] = (db as any).resolveColumnValue(firstCtx, tName, val.name);
      continue;
    }
    if (is(val, SQL)) {
      const { sql: raw } = dialect.sqlToQuery(val);
      const lower = raw.toLowerCase();
      if (/count\s*\(\s*\*\s*\)/.test(lower)) {
        out[key] = contexts.length;
        continue;
      }
      const sumMatch = raw.match(/sum\s*\(\s*(?:"([^"]+)"\."([^"]+)"|([a-zA-Z0-9_]+))\s*\)/i);
      if (sumMatch) {
        const tName = sumMatch[1] || null;
        const cName = sumMatch[2] || sumMatch[3];
        const total = contexts.reduce((acc, c) => acc + Number((db as any).resolveColumnValue(c, tName, cName) ?? 0), 0);
        out[key] = /::text\b/i.test(raw) ? String(total) : total;
        continue;
      }
      const avgMatch = raw.match(/avg\s*\(\s*(?:"([^"]+)"\."([^"]+)"|([a-zA-Z0-9_]+))\s*\)/i);
      if (avgMatch) {
        const tName = avgMatch[1] || null;
        const cName = avgMatch[2] || avgMatch[3];
        const nums = contexts
          .map((c) => (db as any).resolveColumnValue(c, tName, cName))
          .filter((n) => n !== null && n !== undefined)
          .map((n) => Number(n));
        if (nums.length === 0) {
          out[key] = null;
        } else {
          const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
          out[key] = /::text\b/i.test(raw) ? avg.toFixed(2) : avg;
        }
        continue;
      }
      out[key] = (db as any).evaluateSqlExpression(val, firstCtx);
      continue;
    }
    out[key] = val;
  }
  return out;
}

class IntervalValue {
  constructor(public readonly ms: number) {}
}

function parseIntervalMs(spec: string): number {
  const m = spec.trim().match(/^(\d+(?:\.\d+)?)\s+(second|seconds|minute|minutes|hour|hours|day|days)$/i);
  if (!m) return 0;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit.startsWith('second')) return n * 1000;
  if (unit.startsWith('minute')) return n * 60_000;
  if (unit.startsWith('hour')) return n * 3_600_000;
  if (unit.startsWith('day')) return n * 86_400_000;
  return 0;
}

function evalFunction(name: string, args: any[]): any {
  switch (name) {
    case 'now':
      return new Date();
    case 'coalesce':
      for (const a of args) {
        if (a !== null && a !== undefined) return a;
      }
      return null;
    case 'lower':
      return String(args[0] ?? '').toLowerCase();
    case 'upper':
      return String(args[0] ?? '').toUpperCase();
    case 'trim':
      return String(args[0] ?? '').trim();
    case 'regexp_replace': {
      const str = String(args[0] ?? '');
      const pattern = String(args[1] ?? '');
      const replacement = String(args[2] ?? '');
      const flags = String(args[3] ?? '');
      try {
        return str.replace(new RegExp(pattern, flags), replacement);
      } catch {
        return str;
      }
    }
    case 'round': {
      const num = Number(args[0] ?? 0);
      const dec = Number(args[1] ?? 0);
      return Number(num.toFixed(dec));
    }
    default:
      return args[0] ?? null;
  }
}

function valuesEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a === null || a === undefined || b === null || b === undefined) return false;
  return String(a) === String(b) && typeof a !== 'object' && typeof b !== 'object'
    ? a == b
    : a === b;
}

function compareValues(a: any, b: any, op: string): boolean {
  const va = a instanceof Date ? a.getTime() : a;
  const vb = b instanceof Date ? b.getTime() : b;
  switch (op) {
    case '=':
      return va === vb;
    case '!=':
    case '<>':
      return va !== vb;
    case '<':
      return va != null && vb != null && va < vb;
    case '>':
      return va != null && vb != null && va > vb;
    case '<=':
      return va != null && vb != null && va <= vb;
    case '>=':
      return va != null && vb != null && va >= vb;
    default:
      return false;
  }
}

function compareForSort(a: any, b: any): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  const va = a instanceof Date ? a.getTime() : a;
  const vb = b instanceof Date ? b.getTime() : b;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  if (typeof va === 'boolean' && typeof vb === 'boolean') return Number(va) - Number(vb);
  return String(va).localeCompare(String(vb));
}

interface Token {
  type: 'ident' | 'quoted' | 'string' | 'number' | 'param' | 'op' | 'punct';
  value: string;
}

function tokenizeSql(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      i++;
      let val = '';
      while (i < input.length && input[i] !== '"') {
        val += input[i++];
      }
      i++;
      tokens.push({ type: 'quoted', value: val });
      continue;
    }
    if (ch === "'") {
      i++;
      let val = '';
      while (i < input.length) {
        if (input[i] === "'" && input[i + 1] === "'") {
          val += "'";
          i += 2;
        } else if (input[i] === "'") {
          i++;
          break;
        } else {
          val += input[i++];
        }
      }
      tokens.push({ type: 'string', value: val });
      continue;
    }
    if (ch === '$' && /\d/.test(input[i + 1] || '')) {
      let val = '$';
      i++;
      while (i < input.length && /\d/.test(input[i])) val += input[i++];
      tokens.push({ type: 'param', value: val });
      continue;
    }
    if (ch === ':' && input[i + 1] === ':') {
      tokens.push({ type: 'punct', value: '::' });
      i += 2;
      continue;
    }
    if (['!', '<', '>'].includes(ch) && ['=', '>'].includes(input[i + 1] || '')) {
      tokens.push({ type: 'op', value: ch + input[i + 1] });
      i += 2;
      continue;
    }
    if (['=', '<', '>', '+', '-'].includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (['(', ')', ',', '.', '*'].includes(ch)) {
      tokens.push({ type: 'punct', value: ch });
      i++;
      continue;
    }
    if (/\d/.test(ch)) {
      let val = '';
      while (i < input.length && /[\d.]/.test(input[i])) val += input[i++];
      tokens.push({ type: 'number', value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let val = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) val += input[i++];
      tokens.push({ type: 'ident', value: val });
      continue;
    }
    i++;
  }
  return tokens;
}

export function createMockDrizzleDb() {
  return new InMemoryDatabase();
}
