/**
 * An in-memory IndexedDB, faithful where Ayana depends on it, so the app's real data layer
 * and services run in Node without a browser:
 *
 * - opening with a version runs the upgrade, which creates and reconciles stores and indexes;
 * - read-write transactions on overlapping stores run one after another, and each commits
 *   all of its writes or none of them;
 * - a request can only be made while its transaction is active, as in a browser;
 * - a failed request aborts its transaction unless it is handled;
 * - unique indexes reject a second record with the same key.
 *
 * Failures can be injected with `fail(...)` to test that half-finished writes leave no trace.
 */

const clone = (value) => structuredClone(value);
const later = (work) => setTimeout(work, 0);

class DOMError extends Error {
  constructor(name, message) {
    super(message);
    this.name = name;
  }
}

/** Orders keys as IndexedDB does: numbers, then dates, then strings, then arrays. */
function compareKeys(a, b) {
  const rank = (key) => (typeof key === "number" ? 1 : key instanceof Date ? 2 : typeof key === "string" ? 3 : Array.isArray(key) ? 4 : 0);
  const ra = rank(a);
  const rb = rank(b);
  if (!ra || !rb) throw new DOMError("DataError", "Not a valid key.");
  if (ra !== rb) return ra - rb;
  if (ra === 4) {
    for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
      const order = compareKeys(a[index], b[index]);
      if (order) return order;
    }
    return a.length - b.length;
  }
  const x = ra === 2 ? a.getTime() : a;
  const y = ra === 2 ? b.getTime() : b;
  return x < y ? -1 : x > y ? 1 : 0;
}

const validKey = (key) => {
  // Sparse indexes normally omit these values; do not allocate an exception per miss.
  if (key === undefined || key === null) return false;
  try { compareKeys(key, key); return true; }
  catch { return false; }
};

function keyAt(record, keyPath) {
  if (Array.isArray(keyPath)) {
    const parts = keyPath.map((path) => keyAt(record, path));
    return parts.every((part) => part !== undefined) ? parts : undefined;
  }
  const value = keyPath.split(".").reduce((object, part) => (object == null ? undefined : object[part]), record);
  return validKey(value) ? value : undefined;
}

class NameList {
  constructor(names = []) { this.names = [...names].sort(); }
  get length() { return this.names.length; }
  item(index) { return this.names[index] ?? null; }
  contains(name) { return this.names.includes(name); }
  [Symbol.iterator]() { return this.names[Symbol.iterator](); }
}

/** A store's contents: records ordered by key, and its index definitions. */
class StoreState {
  constructor(keyPath, autoIncrement = false) {
    this.keyPath = keyPath;
    this.autoIncrement = autoIncrement;
    this.nextKey = 1;
    this.records = [];
    this.indexes = new Map();
  }
  copy() {
    const copy = new StoreState(this.keyPath, this.autoIncrement);
    copy.nextKey = this.nextKey;
    copy.records = this.records.map(({ key, value }) => ({ key, value }));
    copy.indexes = new Map([...this.indexes].map(([name, index]) => [name, { ...index }]));
    return copy;
  }
  find(key) {
    return this.records.findIndex((entry) => compareKeys(entry.key, key) === 0);
  }
  inRange(query) {
    if (query === undefined || query === null) return this.records;
    if (query instanceof KeyRange) return this.records.filter(({ key }) => query.includes(key));
    return this.records.filter(({ key }) => compareKeys(key, query) === 0);
  }
  indexed(name, query) {
    const index = this.indexes.get(name);
    const entries = this.records
      .map((entry) => ({ ...entry, indexKey: keyAt(entry.value, index.keyPath) }))
      .filter(({ indexKey }) => indexKey !== undefined)
      .sort((a, b) => compareKeys(a.indexKey, b.indexKey) || compareKeys(a.key, b.key));
    if (query === undefined || query === null) return entries;
    if (query instanceof KeyRange) return entries.filter(({ indexKey }) => query.includes(indexKey));
    return entries.filter(({ indexKey }) => compareKeys(indexKey, query) === 0);
  }
  put(value, explicitKey) {
    let key = this.keyPath !== null && this.keyPath !== undefined ? keyAt(value, this.keyPath) : explicitKey;
    if (key === undefined && this.autoIncrement) key = this.nextKey++;
    if (key === undefined) throw new DOMError("DataError", "The record has no valid key.");
    for (const [name, index] of this.indexes) {
      if (!index.unique) continue;
      const indexKey = keyAt(value, index.keyPath);
      if (indexKey === undefined) continue;
      const clash = this.records.find((entry) => compareKeys(entry.key, key) !== 0 && keyAt(entry.value, index.keyPath) !== undefined && compareKeys(keyAt(entry.value, index.keyPath), indexKey) === 0);
      if (clash) throw new DOMError("ConstraintError", `A record with this ${name} already exists.`);
    }
    const at = this.find(key);
    if (at >= 0) this.records[at] = { key, value };
    else {
      this.records.push({ key, value });
      this.records.sort((a, b) => compareKeys(a.key, b.key));
    }
    return key;
  }
  delete(query) {
    const doomed = new Set(this.inRange(query));
    this.records = this.records.filter((entry) => !doomed.has(entry));
  }
}

export class KeyRange {
  constructor(lower, upper, lowerOpen = false, upperOpen = false) {
    Object.assign(this, { lower, upper, lowerOpen, upperOpen });
  }
  static only(key) { return new KeyRange(key, key); }
  static bound(lower, upper, lowerOpen, upperOpen) { return new KeyRange(lower, upper, lowerOpen, upperOpen); }
  static lowerBound(lower, open) { return new KeyRange(lower, undefined, open, false); }
  static upperBound(upper, open) { return new KeyRange(undefined, upper, false, open); }
  includes(key) {
    if (this.lower !== undefined) {
      const order = compareKeys(key, this.lower);
      if (order < 0 || (order === 0 && this.lowerOpen)) return false;
    }
    if (this.upper !== undefined) {
      const order = compareKeys(key, this.upper);
      if (order > 0 || (order === 0 && this.upperOpen)) return false;
    }
    return true;
  }
}

class Request {
  constructor(source, transaction) {
    this.source = source;
    this.transaction = transaction;
    this.readyState = "pending";
    this.result = undefined;
    this.error = null;
    this.onsuccess = null;
    this.onerror = null;
  }
}

class Cursor {
  constructor(request, entries, store, index) {
    this.request = request;
    this.entries = entries;
    this.store = store;
    this.index = index;
    this.position = 0;
  }
  get key() { return this.index ? this.entries[this.position].indexKey : this.entries[this.position].key; }
  get primaryKey() { return this.entries[this.position].key; }
  get value() { return clone(this.entries[this.position].value); }
  continue() {
    this.position += 1;
    this.store.transaction.queue(this.request, () => (this.position < this.entries.length ? this : null));
  }
  delete() {
    const key = this.primaryKey;
    return this.store.request(() => { this.store.state(true).delete(key); }, { write: true, operation: "delete" });
  }
  update(value) {
    return this.store.put(value);
  }
}

class Index {
  constructor(store, name) {
    this.objectStore = store;
    this.name = name;
    const index = store.state().indexes.get(name);
    this.keyPath = index.keyPath;
    this.unique = Boolean(index.unique);
  }
  get(query) { return this.objectStore.request(() => clone(this.objectStore.state().indexed(this.name, query)[0]?.value)); }
  getAll(query) { return this.objectStore.request(() => this.objectStore.state().indexed(this.name, query).map(({ value }) => clone(value))); }
  count(query) { return this.objectStore.request(() => this.objectStore.state().indexed(this.name, query).length, { operation: "count" }); }
  openCursor(query) {
    const request = new Request(this, this.objectStore.transaction);
    this.objectStore.transaction.place(request, () => {
      const cursor = new Cursor(request, this.objectStore.state().indexed(this.name, query), this.objectStore, this);
      return cursor.entries.length ? cursor : null;
    }, { operation: "cursor", store: this.objectStore.name });
    return request;
  }
}

class ObjectStore {
  constructor(transaction, name) {
    this.transaction = transaction;
    this.name = name;
  }
  state(writing = false) { return this.transaction.stateOf(this.name, writing); }
  get keyPath() { return this.state().keyPath; }
  get autoIncrement() { return this.state().autoIncrement; }
  get indexNames() { return new NameList(this.state().indexes.keys()); }
  request(work, options = {}) {
    const request = new Request(this, this.transaction);
    this.transaction.place(request, work, { store: this.name, ...options });
    return request;
  }
  writable() {
    if (this.transaction.mode === "readonly") throw new DOMError("ReadOnlyError", "The transaction is read-only.");
  }
  put(value, key) {
    this.writable();
    const record = clone(value);
    const state = this.state();
    const keyed = state.keyPath !== null && state.keyPath !== undefined ? keyAt(record, state.keyPath) : key;
    if (keyed === undefined && !state.autoIncrement) throw new DOMError("DataError", "The record has no valid key.");
    return this.request(() => this.state(true).put(record, key), { write: true, operation: "put" });
  }
  add(value, key) {
    this.writable();
    const record = clone(value);
    return this.request(() => {
      const state = this.state(true);
      const keyed = state.keyPath ? keyAt(record, state.keyPath) : key;
      if (keyed !== undefined && state.find(keyed) >= 0) throw new DOMError("ConstraintError", "A record with this key already exists.");
      return state.put(record, key);
    }, { write: true, operation: "put" });
  }
  delete(query) {
    this.writable();
    return this.request(() => { this.state(true).delete(query); }, { write: true, operation: "delete" });
  }
  clear() {
    this.writable();
    return this.request(() => { this.state(true).records = []; }, { write: true, operation: "clear" });
  }
  get(query) { return this.request(() => clone(this.state().inRange(query)[0]?.value)); }
  getAll(query) { return this.request(() => this.state().inRange(query).map(({ value }) => clone(value))); }
  getAllKeys(query) { return this.request(() => this.state().inRange(query).map(({ key }) => key)); }
  count(query) { return this.request(() => this.state().inRange(query).length, { operation: "count" }); }
  openCursor(query) {
    const request = new Request(this, this.transaction);
    this.transaction.place(request, () => {
      const cursor = new Cursor(request, this.state().inRange(query).map((entry) => ({ ...entry })), this);
      return cursor.entries.length ? cursor : null;
    }, { operation: "cursor", store: this.name });
    return request;
  }
  index(name) {
    if (!this.state().indexes.has(name)) throw new DOMError("NotFoundError", `No index ${name} on ${this.name}.`);
    return new Index(this, name);
  }
  createIndex(name, keyPath, options = {}) {
    if (this.transaction.mode !== "versionchange") throw new DOMError("InvalidStateError", "Indexes are created during an upgrade.");
    this.state(true).indexes.set(name, { keyPath, unique: Boolean(options.unique), multiEntry: Boolean(options.multiEntry) });
    return this.index(name);
  }
  deleteIndex(name) {
    if (this.transaction.mode !== "versionchange") throw new DOMError("InvalidStateError", "Indexes are deleted during an upgrade.");
    this.state(true).indexes.delete(name);
  }
}

class Transaction {
  constructor(database, names, mode) {
    this.db = database;
    this.names = names;
    this.mode = mode;
    this.error = null;
    this.oncomplete = null;
    this.onerror = null;
    this.onabort = null;
    this.requests = [];
    this.written = new Map();
    this.finished = false;
    this.started = false;
    this.active = true;
    this.running = false;
    // Active until the task that created it ends, as in a browser.
    later(() => { this.active = false; this.pump(); });
  }
  get objectStoreNames() { return new NameList(this.names); }
  objectStore(name) {
    if (this.finished) throw new DOMError("InvalidStateError", "The transaction has finished.");
    if (!this.names.includes(name)) throw new DOMError("NotFoundError", `${name} is not in this transaction.`);
    return new ObjectStore(this, name);
  }
  stateOf(name, writing) {
    if (this.written.has(name)) return this.written.get(name);
    const committed = this.db.factory.stores(this.db.name).get(name);
    if (!writing) return committed;
    const copy = committed.copy();
    this.written.set(name, copy);
    return copy;
  }
  place(request, work, options = {}) {
    if (this.finished || !this.active) throw new DOMError("TransactionInactiveError", "The transaction is not active.");
    const fault = this.db.factory.faultFor(options.operation ?? "get", options.store);
    if (fault?.sync) throw new DOMError(fault.name, fault.message);
    this.queue(request, fault ? () => { throw new DOMError(fault.name, fault.message); } : work);
  }
  queue(request, work) {
    request.readyState = "pending";
    this.requests.push({ request, work });
    this.pump();
  }
  pump() {
    if (this.running || this.finished) return;
    if (!this.started) {
      if (!this.db.factory.mayStart(this)) return;
      this.started = true;
    }
    const next = this.requests.shift();
    if (!next) {
      if (!this.active) this.commit();
      return;
    }
    this.running = true;
    later(() => {
      this.running = false;
      if (this.finished) return;
      const { request, work } = next;
      let failed = false;
      try { request.result = work(); }
      catch (error) { failed = true; request.error = error; }
      request.readyState = "done";
      this.active = true;
      let prevented = false;
      const event = { type: failed ? "error" : "success", target: request, preventDefault: () => { prevented = true; }, stopPropagation() {} };
      try { (failed ? request.onerror : request.onsuccess)?.call(request, event); }
      catch (error) { if (!failed) { failed = true; request.error = error; } }
      if (failed && !prevented) {
        this.error = request.error;
        this.onerror?.call(this, { type: "error", target: request });
        this.abort(request.error);
        return;
      }
      // Promise callbacks that follow the event may still use the transaction.
      later(() => { this.active = false; this.pump(); });
      this.pump();
    });
  }
  commit() {
    if (this.finished) return;
    this.finished = true;
    const stores = this.db.factory.stores(this.db.name);
    for (const [name, state] of this.written) stores.set(name, state);
    if (this.written.size) this.db.factory.changed(this.db.name);
    this.db.factory.done(this);
    later(() => this.oncomplete?.call(this, { type: "complete", target: this }));
  }
  abort(error) {
    if (this.finished) throw new DOMError("InvalidStateError", "The transaction has already finished.");
    this.finished = true;
    this.error = error ?? new DOMError("AbortError", "The transaction was aborted.");
    this.written.clear();
    const pending = this.requests.splice(0);
    this.db.factory.done(this);
    later(() => {
      for (const { request } of pending) {
        request.readyState = "done";
        request.error = new DOMError("AbortError", "The transaction was aborted.");
        request.onerror?.call(request, { type: "error", target: request, preventDefault() {} });
      }
      this.onabort?.call(this, { type: "abort", target: this });
    });
  }
}

class Database {
  constructor(factory, name, version) {
    this.factory = factory;
    this.name = name;
    this.version = version;
    this.closed = false;
    this.onversionchange = null;
    this.onclose = null;
    this.upgrade = null;
  }
  get objectStoreNames() {
    return new NameList(this.factory.stores(this.name).keys());
  }
  createObjectStore(name, options = {}) {
    if (!this.upgrade) throw new DOMError("InvalidStateError", "Stores are created during an upgrade.");
    const stores = this.factory.stores(this.name);
    if (stores.has(name)) throw new DOMError("ConstraintError", `${name} already exists.`);
    stores.set(name, new StoreState(options.keyPath ?? null, Boolean(options.autoIncrement)));
    this.upgrade.names.push(name);
    return this.upgrade.objectStore(name);
  }
  deleteObjectStore(name) {
    if (!this.upgrade) throw new DOMError("InvalidStateError", "Stores are deleted during an upgrade.");
    this.factory.stores(this.name).delete(name);
  }
  transaction(names, mode = "readonly") {
    if (this.closed) throw new DOMError("InvalidStateError", "The database is closed.");
    const list = Array.isArray(names) ? [...new Set(names)] : [names];
    const stores = this.factory.stores(this.name);
    for (const name of list) if (!stores.has(name)) throw new DOMError("NotFoundError", `No store ${name}.`);
    const transaction = new Transaction(this, list, mode);
    this.factory.begin(transaction);
    return transaction;
  }
  close() {
    this.closed = true;
    this.factory.connections.delete(this);
  }
}

class Factory {
  constructor() {
    this.databases = new Map();
    this.connections = new Set();
    this.running = [];
    this.faults = [];
    this.writes = new Map();
  }
  stores(name) {
    if (!this.databases.has(name)) this.databases.set(name, { version: 0, stores: new Map() });
    return this.databases.get(name).stores;
  }
  begin(transaction) { this.running.push(transaction); }
  done(transaction) {
    this.running = this.running.filter((candidate) => candidate !== transaction);
    for (const waiting of this.running) waiting.pump();
  }
  /** A transaction waits for earlier ones on the same stores when either of them writes. */
  mayStart(transaction) {
    for (const earlier of this.running) {
      if (earlier === transaction) return true;
      if (earlier.db.name !== transaction.db.name) continue;
      if (earlier.mode === "readonly" && transaction.mode === "readonly") continue;
      if (earlier.names.some((name) => transaction.names.includes(name))) return false;
    }
    return true;
  }
  changed(name) { this.writes.set(name, (this.writes.get(name) ?? 0) + 1); }

  open(name, version) {
    const request = new Request(null, null);
    request.onupgradeneeded = null;
    request.onblocked = null;
    later(() => {
      const entry = this.databases.get(name) ?? { version: 0, stores: new Map() };
      this.databases.set(name, entry);
      const target = version ?? Math.max(entry.version, 1);
      if (target < entry.version) {
        request.error = new DOMError("VersionError", "The requested version is older than the database.");
        request.readyState = "done";
        request.onerror?.call(request, { type: "error", target: request });
        return;
      }
      const database = new Database(this, name, target);
      const opened = () => {
        this.connections.add(database);
        request.result = database;
        request.readyState = "done";
        request.transaction = null;
        request.onsuccess?.call(request, { type: "success", target: request });
      };
      if (target === entry.version) { opened(); return; }
      for (const other of this.connections) if (other.name === name) other.onversionchange?.call(other, { type: "versionchange" });
      const before = new Map([...entry.stores].map(([storeName, state]) => [storeName, state.copy()]));
      const upgrade = new Transaction(database, [...entry.stores.keys()], "versionchange");
      // Upgrade changes apply to the database's stores directly; an abort restores them.
      upgrade.stateOf = (storeName) => entry.stores.get(storeName);
      database.upgrade = upgrade;
      request.result = database;
      request.transaction = upgrade;
      request.readyState = "done";
      try {
        request.onupgradeneeded?.call(request, { type: "upgradeneeded", oldVersion: entry.version, newVersion: target, target: request });
      }
      catch (error) {
        entry.stores = before;
        this.databases.set(name, entry);
        upgrade.finished = true;
        this.done(upgrade);
        request.error = error;
        request.onerror?.call(request, { type: "error", target: request });
        return;
      }
      upgrade.oncomplete = () => {
        database.upgrade = null;
        entry.version = target;
        opened();
      };
    });
    return request;
  }
  deleteDatabase(name) {
    const request = new Request(null, null);
    later(() => {
      this.databases.delete(name);
      request.readyState = "done";
      request.onsuccess?.call(request, { type: "success", target: request });
    });
    return request;
  }
  databasesList() {
    return Promise.resolve([...this.databases].map(([name, { version }]) => ({ name, version })));
  }

  /**
   * Makes the next matching request fail. `operation` is put, delete, clear, get, count or
   * cursor; `sync: true` throws when the request is made (as a bad key would), otherwise
   * the request fails when it runs.
   */
  fail({ operation, store, after = 0, sync = false, name = "UnknownError", message = "Injected failure." }) {
    this.faults.push({ operation, store, after, sync, name, message });
  }
  faultFor(operation, store) {
    const index = this.faults.findIndex((fault) => fault.operation === operation && (!fault.store || fault.store === store));
    if (index < 0) return undefined;
    const fault = this.faults[index];
    if (fault.after > 0) { fault.after -= 1; return undefined; }
    this.faults.splice(index, 1);
    return fault;
  }
  /** What a store holds right now, outside any transaction. */
  peek(name, store) {
    return (this.databases.get(name)?.stores.get(store)?.records ?? []).map(({ value }) => clone(value));
  }
}

/** A fresh, empty IndexedDB, installed as the global one. */
export function installIndexedDb() {
  const factory = new Factory();
  globalThis.indexedDB = {
    open: (name, version) => factory.open(name, version),
    deleteDatabase: (name) => factory.deleteDatabase(name),
    databases: () => factory.databasesList(),
    cmp: compareKeys,
  };
  globalThis.IDBKeyRange = KeyRange;
  return factory;
}
