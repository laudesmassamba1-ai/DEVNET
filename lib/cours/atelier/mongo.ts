/** Une base MongoDB en mémoire : mêmes méthodes que le pilote officiel. */
type Doc = Record<string, unknown>;
type Any = never;

export class ObjectId {
  private readonly id: string;
  private static count = 0;
  constructor(id?: string | ObjectId) {
    const text = id === undefined ? Math.floor(Date.now() / 1000).toString(16).padStart(8, "0") + "a1b2c3d4e5" + (ObjectId.count += 1).toString(16).padStart(6, "0") : String(id);
    if (!ObjectId.isValid(text)) throw new Error("input must be a 24 character hex string, 12 byte Uint8Array, or an integer");
    this.id = text.toLowerCase();
  }
  static isValid(id: unknown) {
    return /^[0-9a-f]{24}$/i.test(String(id));
  }
  toString() { return this.id; }
  toHexString() { return this.id; }
  toJSON() { return this.id; }
  equals(other: unknown) { return String(other) === this.id; }
}

const plain = (value: unknown): value is Doc => typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
const copy = <T,>(value: T): T => (Array.isArray(value) ? (value.map(copy) as T) : plain(value) ? (Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copy(v)])) as T) : value instanceof Date ? (new Date(value) as T) : value);
const flat = (value: unknown): unknown => (value instanceof ObjectId ? String(value) : value instanceof Date ? value.getTime() : value);
const same = (a: unknown, b: unknown): boolean => {
  const [x, y] = [flat(a), flat(b)];
  return x === y || (typeof x === "object" && typeof y === "object" && x !== null && y !== null && JSON.stringify(x) === JSON.stringify(y));
};
function pick(doc: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((at, key) => {
    if (Array.isArray(at) && !/^\d+$/.test(key)) return at.flatMap((one) => pick(one, key) ?? []);
    return at === null || at === undefined ? undefined : (at as Doc)[key];
  }, doc);
}
function put(doc: Doc, path: string, value: unknown) {
  const keys = path.split(".");
  const last = keys.pop()!;
  const at = keys.reduce<Doc>((o, key) => (o[key] ??= {}) as Doc, doc);
  if (value === undefined) delete at[last];
  else at[last] = value;
}
const order = (a: unknown, b: unknown): number => {
  const [x, y] = [flat(a), flat(b)] as [number, number];
  if (x === undefined || x === null) return y === undefined || y === null ? 0 : -1;
  if (y === undefined || y === null) return 1;
  return x < y ? -1 : x > y ? 1 : 0;
};
const comparable = (a: unknown, b: unknown) => a !== undefined && a !== null && typeof flat(a) === typeof flat(b);

function test(value: unknown, rule: unknown): boolean {
  const any = (check: (one: unknown) => boolean) => check(value) || (Array.isArray(value) && value.some(check));
  if (rule instanceof RegExp) return any((one) => typeof one === "string" && rule.test(one));
  if (!plain(rule) || !Object.keys(rule).some((key) => key.startsWith("$"))) return rule === null ? value === undefined || value === null : any((one) => same(one, rule));
  return Object.entries(rule).every(([name, want]) => {
    const list = want as unknown[];
    switch (name) {
      case "$eq": return test(value, want);
      case "$ne": return !test(value, want);
      case "$gt": return any((one) => comparable(one, want) && order(one, want) > 0);
      case "$gte": return any((one) => comparable(one, want) && order(one, want) >= 0);
      case "$lt": return any((one) => comparable(one, want) && order(one, want) < 0);
      case "$lte": return any((one) => comparable(one, want) && order(one, want) <= 0);
      case "$in": return list.some((one) => test(value, one));
      case "$nin": return !list.some((one) => test(value, one));
      case "$exists": return (value !== undefined) === Boolean(want);
      case "$regex": return any((one) => typeof one === "string" && new RegExp(want as string, String(rule.$options ?? "")).test(one));
      case "$options": return true;
      case "$not": return !test(value, want);
      case "$all": return list.every((one) => test(value, one));
      case "$size": return Array.isArray(value) && value.length === want;
      case "$elemMatch": return Array.isArray(value) && value.some((one) => (plain(one) ? fits(one, want as Doc) : test(one, want)));
      default: throw new Error(`unknown operator: ${name}`);
    }
  });
}
export function fits(doc: Doc, filter: Doc = {}): boolean {
  return Object.entries(filter).every(([key, rule]) => {
    if (key === "$and") return (rule as Doc[]).every((one) => fits(doc, one));
    if (key === "$or") return (rule as Doc[]).some((one) => fits(doc, one));
    if (key === "$nor") return !(rule as Doc[]).some((one) => fits(doc, one));
    if (key.startsWith("$")) throw new Error(`unknown top level operator: ${key}`);
    return test(pick(doc, key), rule);
  });
}
const sorter = (by: Record<string, number>) => (a: Doc, b: Doc) => {
  for (const [key, way] of Object.entries(by)) {
    const gap = order(pick(a, key), pick(b, key)) * way;
    if (gap) return gap;
  }
  return 0;
};
function shape(doc: Doc, fields?: Doc): Doc {
  if (!fields || !Object.keys(fields).length) return copy(doc);
  const keep = Object.entries(fields).filter(([key]) => key !== "_id").some(([, value]) => value === 1 || value === true || typeof value === "string" || plain(value));
  if (!keep) {
    const out = copy(doc);
    for (const key of Object.keys(fields)) if (!fields[key]) put(out, key, undefined);
    return out;
  }
  const out: Doc = fields._id === 0 || fields._id === false ? {} : { _id: doc._id };
  for (const [key, value] of Object.entries(fields)) {
    if (value === 0 || value === false) continue;
    const got = value === 1 || value === true ? pick(doc, key) : figure(doc, value);
    if (got !== undefined) put(out, key, copy(got));
  }
  return out;
}
/** Une expression d'agrégation : `"$prix"`, `{ $multiply: ["$prix", "$qte"] }`. */
function figure(doc: Doc, rule: unknown): unknown {
  if (typeof rule === "string" && rule.startsWith("$")) return pick(doc, rule.slice(1));
  if (!plain(rule)) return rule;
  const [name, raw] = Object.entries(rule)[0] ?? [];
  if (!name?.startsWith("$")) return Object.fromEntries(Object.entries(rule).map(([key, value]) => [key, figure(doc, value)]));
  const args = (Array.isArray(raw) ? raw : [raw]).map((one) => figure(doc, one));
  const n = args as number[];
  switch (name) {
    case "$add": return n.reduce((a, b) => a + b, 0);
    case "$subtract": return n[0] - n[1];
    case "$multiply": return n.reduce((a, b) => a * b, 1);
    case "$divide": return n[0] / n[1];
    case "$round": return Math.round(n[0] * 10 ** (n[1] ?? 0)) / 10 ** (n[1] ?? 0);
    case "$size": return (args[0] as unknown[]).length;
    case "$sum": return (args.flat() as number[]).reduce((a, b) => a + (Number(b) || 0), 0);
    case "$concat": return args.join("");
    case "$year": return (args[0] as Date).getUTCFullYear();
    case "$month": return (args[0] as Date).getUTCMonth() + 1;
    default: throw new Error(`Unrecognized expression '${name}'`);
  }
}
function change(doc: Doc, update: Doc, fresh: boolean) {
  if (!Object.keys(update).length || !Object.keys(update).every((key) => key.startsWith("$"))) throw new Error("Update document requires atomic operators");
  for (const [name, fields] of Object.entries(update) as [string, Doc][]) {
    for (const [path, value] of Object.entries(fields)) {
      const now = pick(doc, path);
      const list = (Array.isArray(now) ? now : []) as unknown[];
      const many = plain(value) && "$each" in value ? (value.$each as unknown[]) : [value];
      if (name === "$set") put(doc, path, copy(value));
      else if (name === "$setOnInsert") { if (fresh) put(doc, path, copy(value)); }
      else if (name === "$unset") put(doc, path, undefined);
      else if (name === "$inc") put(doc, path, (Number(now) || 0) + (value as number));
      else if (name === "$push") put(doc, path, [...list, ...copy(many)]);
      else if (name === "$addToSet") put(doc, path, [...list, ...copy(many).filter((one) => !list.some((other) => same(one, other)))]);
      else if (name === "$pull") put(doc, path, list.filter((one) => !(plain(value) && plain(one) ? fits(one, value) : test(one, value))));
      else throw new Error(`Unknown modifier: ${name}`);
    }
  }
}

class Cursor {
  private steps: ((docs: Doc[]) => Doc[])[] = [];
  private by: Record<string, number> | null = null;
  private from = 0;
  private count = Infinity;
  private fields: Doc | undefined;
  constructor(private readonly home: Collection, private readonly filter: Doc, options: { projection?: Doc; sort?: Record<string, number>; limit?: number; skip?: number } = {}) {
    this.fields = options.projection;
    this.by = options.sort ?? null;
    this.from = options.skip ?? 0;
    this.count = options.limit || Infinity;
  }
  sort(by: Record<string, number> | string, way = 1) { this.by = typeof by === "string" ? { [by]: way } : by; return this; }
  skip(n: number) { this.from = n; return this; }
  limit(n: number) { this.count = n || Infinity; return this; }
  project(fields: Doc) { this.fields = fields; return this; }
  map(run: (doc: Any) => Doc) { this.steps.push((docs) => docs.map((one) => run(one as Any))); return this; }
  async toArray(): Promise<Doc[]> {
    let docs = this.home.docs.filter((one) => fits(one, this.filter));
    if (this.by) docs = [...docs].sort(sorter(this.by));
    docs = docs.slice(this.from, this.from + this.count).map((one) => shape(one, this.fields));
    return this.steps.reduce((now, step) => step(now), docs);
  }
  async next() { return (await this.limit(1).toArray())[0] ?? null; }
  async forEach(run: (doc: Any) => void) { (await this.toArray()).forEach((one) => run(one as Any)); }
  async *[Symbol.asyncIterator]() { yield* await this.toArray(); }
  /** Le plan de lecture : un index utilisable, ou toute la collection. */
  async explain() {
    const used = this.home.indexes.find((one) => Object.keys(one.key)[0] in this.filter);
    const first = used ? Object.keys(used.key)[0] : "";
    const found = this.home.docs.filter((one) => fits(one, this.filter)).length;
    return {
      queryPlanner: { winningPlan: { stage: used ? "IXSCAN" : "COLLSCAN", ...(used ? { indexName: used.name } : {}) } },
      executionStats: { nReturned: found, totalDocsExamined: used ? this.home.docs.filter((one) => fits(one, { [first]: this.filter[first] })).length : this.home.docs.length },
    };
  }
}

class Collection {
  docs: Doc[] = [];
  indexes: { name: string; key: Record<string, number>; unique?: boolean }[] = [{ name: "_id_", key: { _id: 1 }, unique: true }];
  constructor(readonly name: string, private readonly base: Db) {}
  private guard(doc: Doc, except?: Doc) {
    for (const index of this.indexes.filter((one) => one.unique)) {
      const keys = Object.keys(index.key);
      if (this.docs.some((one) => one !== except && keys.every((key) => same(pick(one, key), pick(doc, key))))) {
        throw Object.assign(new Error(`E11000 duplicate key error collection: atelier.${this.name} index: ${index.name}`), { name: "MongoServerError", code: 11000, keyPattern: index.key });
      }
    }
  }
  async createIndex(key: Record<string, number> | string, options: { unique?: boolean; name?: string } = {}) {
    const by = typeof key === "string" ? { [key]: 1 } : key;
    const name = options.name ?? Object.entries(by).flat().join("_");
    if (!this.indexes.some((one) => one.name === name)) this.indexes.push({ name, key: by, unique: options.unique });
    return name;
  }
  async dropIndex(name: string) { this.indexes = this.indexes.filter((one) => one.name !== name); }
  listIndexes() { return { toArray: async () => copy(this.indexes) }; }
  async insertOne(doc: Doc) {
    doc._id ??= new ObjectId();
    this.guard(doc);
    this.docs.push(copy(doc));
    return { acknowledged: true, insertedId: doc._id };
  }
  async insertMany(docs: Doc[]) {
    const insertedIds: unknown[] = [];
    for (const one of docs) insertedIds.push((await this.insertOne(one)).insertedId);
    return { acknowledged: true, insertedCount: docs.length, insertedIds };
  }
  find(filter: Doc = {}, options = {}) { return new Cursor(this, filter, options); }
  async findOne(filter: Doc = {}, options = {}) { return new Cursor(this, filter, options).next(); }
  async countDocuments(filter: Doc = {}) { return this.docs.filter((one) => fits(one, filter)).length; }
  async distinct(key: string, filter: Doc = {}) { return [...new Set(this.docs.filter((one) => fits(one, filter)).flatMap((one) => pick(one, key) as unknown[]))]; }
  private async change(filter: Doc, update: Doc, many: boolean, options: { upsert?: boolean } = {}) {
    const found = this.docs.filter((one) => fits(one, filter)).slice(0, many ? Infinity : 1);
    let modifiedCount = 0;
    for (const one of found) {
      const next = copy(one);
      change(next, update, false);
      this.guard(next, one);
      if (same(next, one)) continue;
      for (const key of Object.keys(one)) delete one[key];
      Object.assign(one, next);
      modifiedCount += 1;
    }
    if (!found.length && options.upsert) {
      const doc: Doc = Object.fromEntries(Object.entries(filter).filter(([key, value]) => !key.startsWith("$") && !plain(value)));
      change(doc, update, true);
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: (await this.insertOne(doc)).insertedId };
    }
    return { acknowledged: true, matchedCount: found.length, modifiedCount, upsertedCount: 0, upsertedId: null };
  }
  updateOne(filter: Doc, update: Doc, options = {}) { return this.change(filter, update, false, options); }
  updateMany(filter: Doc, update: Doc, options = {}) { return this.change(filter, update, true, options); }
  async findOneAndUpdate(filter: Doc, update: Doc, options: { returnDocument?: string; upsert?: boolean } = {}) {
    const before = this.docs.find((one) => fits(one, filter));
    const was = before ? copy(before) : null;
    const { upsertedId } = await this.change(filter, update, false, options);
    if (options.returnDocument !== "after") return was;
    return copy(before ?? this.docs.find((one) => same(one._id, upsertedId)) ?? null);
  }
  private async drop(filter: Doc, many: boolean) {
    const gone = new Set(this.docs.filter((one) => fits(one, filter)).slice(0, many ? Infinity : 1));
    this.docs = this.docs.filter((one) => !gone.has(one));
    return { acknowledged: true, deletedCount: gone.size };
  }
  deleteOne(filter: Doc) { return this.drop(filter, false); }
  deleteMany(filter: Doc) { return this.drop(filter, true); }
  aggregate(steps: Doc[]) {
    const run = async () => {
      let docs = this.docs.map(copy);
      for (const step of steps) {
        const [name, raw] = Object.entries(step)[0];
        const rule = raw as Any as Doc;
        if (name === "$match") docs = docs.filter((one) => fits(one, rule));
        else if (name === "$sort") docs = [...docs].sort(sorter(rule as Record<string, number>));
        else if (name === "$limit") docs = docs.slice(0, raw as number);
        else if (name === "$skip") docs = docs.slice(raw as number);
        else if (name === "$project") docs = docs.map((one) => shape(one, rule));
        else if (name === "$addFields" || name === "$set") docs = docs.map((one) => ({ ...one, ...Object.fromEntries(Object.entries(rule).map(([key, value]) => [key, figure(one, value)])) }));
        else if (name === "$count") docs = [{ [raw as string]: docs.length }];
        else if (name === "$unwind") {
          const path = (typeof raw === "string" ? raw : (rule.path as string)).slice(1);
          docs = docs.flatMap((one) => ((pick(one, path) as unknown[]) ?? []).map((value) => { const next = copy(one); put(next, path, value); return next; }));
        } else if (name === "$lookup") {
          const other = this.base.collection(rule.from as string).docs;
          docs = docs.map((one) => ({ ...one, [rule.as as string]: copy(other.filter((two) => test(pick(one, rule.localField as string), pick(two, rule.foreignField as string)))) }));
        } else if (name === "$group") {
          const groups = new Map<string, { id: unknown; docs: Doc[] }>();
          for (const one of docs) {
            const id = figure(one, rule._id);
            const key = JSON.stringify(flat(id)) ?? "null";
            groups.set(key, { id, docs: [...(groups.get(key)?.docs ?? []), one] });
          }
          docs = [...groups.values()].map((group) => {
            const out: Doc = { _id: group.id };
            for (const [key, value] of Object.entries(rule)) {
              if (key === "_id") continue;
              const [op, expr] = Object.entries(value as Doc)[0];
              const all = group.docs.map((one) => figure(one, expr));
              const sum = (all as number[]).reduce((a, b) => a + (Number(b) || 0), 0);
              out[key] = op === "$sum" ? sum : op === "$avg" ? sum / all.length : op === "$min" ? all.sort(order)[0] : op === "$max" ? all.sort(order).at(-1) : op === "$push" ? all : op === "$first" ? all[0] : op === "$last" ? all.at(-1) : op === "$addToSet" ? [...new Set(all)] : (() => { throw new Error(`unknown group operator '${op}'`); })();
            }
            return out;
          });
        } else throw new Error(`Unrecognized pipeline stage name: '${name}'`);
      }
      return docs;
    };
    return { toArray: run, async *[Symbol.asyncIterator]() { yield* await run(); } };
  }
}
class Db {
  private readonly all = new Map<string, Collection>();
  collection(name: string) {
    if (!this.all.has(name)) this.all.set(name, new Collection(name, this));
    return this.all.get(name)!;
  }
}
const bases = new Map<string, Db>();
export class MongoClient {
  constructor(readonly url = "mongodb://localhost:27017") {}
  async connect() { return this; }
  async close() {}
  db(name = "atelier") {
    if (!bases.has(name)) bases.set(name, new Db());
    return bases.get(name)!;
  }
}
