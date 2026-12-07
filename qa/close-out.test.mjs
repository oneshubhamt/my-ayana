import assert from 'node:assert/strict';
import test from 'node:test';
import { freshApp, runtime, storedData } from './support/app.mjs';
const { Graph: G, Data: D } = runtime;
const id = n => G.uuid7(n, new Uint8Array(16));
const device = id(900), now = Date.parse('2026-10-24T12:00Z'), old = Date.parse('2024-10-24T12:00Z');
let serial = 1000;
const context = (wall = now) => ({ id: id(++serial), stamp: { wall, counter: serial, device }, at: { milliseconds: wall, zone: 'UTC' }, actor: { source: 'user', device } });
const empty = () => G.graphSnapshot({ records: [], links: [], settings: [], events: [] });
const draft = (id, kind, data, owner) => ({ id, kind, data, inbox: false, ...(owner ? { owner } : {}) });
const thing = (id, name = 'Camera') => draft(id, 'thing', { name, aliases: [], essential: false, quantity: 1 });
const journey = (id, name = 'Hampi') => draft(id, 'journey', { name, stay: 'short', zone: 'Asia/Kolkata', currency: 'INR', rates: [] });
const person = (id, name = 'Ravi') => draft(id, 'person', { name, aliases: [], contacts: [] });
const edit = (row, data = row.data) => draft(row.id, row.kind, data, row.owner);
const expect = row => ({ id: row.id, revision: row.revision });
const put = rows => ({ expect: rows.map(row => ({ id: row.id, revision: null })), put: rows });
const record = (s, id) => s.records.find(row => row.id === id);
const update = (s, id, data) => ({ expect: [expect(record(s, id))], put: [edit(record(s, id), data)] });
const apply = (s, action, wall = now) => G.planGraphAction(s, action, context(wall));
const initial = (rows, wall = old) => apply(empty(), put(rows), wall).snapshot;
const compact = s => G.compactHistory(s, now, id(++serial), context(now).stamp);

function equivalent(s, action) {
  const ctx = context(); let full, fast, fullError, fastError;
  try { full = G.planGraphAction(s, action, ctx); } catch (error) { fullError = error; }
  try { fast = G.planIncrementalAction(s, action, ctx); } catch (error) { fastError = error; }
  assert.equal(fastError?.constructor, fullError?.constructor, JSON.stringify(action));
  if (fullError) { assert.equal(fastError.message, fullError.message); return s; }
  assert.deepEqual(fast.snapshot, full.snapshot); assert.deepEqual(fast.event, full.event);
  assert.deepEqual(G.graphSnapshot(structuredClone(fast.snapshot)), full.snapshot, 'independent full decoder accepts the fast result');
  return fast.snapshot;
}

test('incremental and reference validation agree across disconnected edits, links, cycles, cascades and stale reads', () => {
  const J=id(1), K=id(2), T=id(3), U=id(4), C=id(5), Q=id(6);
  let s = initial([journey(J),journey(K),thing(T),thing(U),draft(C,'carried',{thing:T,condition:{state:'need'},quantity:1,maybe:false,toGet:false,acquired:false},J),person(Q)]);
  for (let i=0;i<35;i++) s=equivalent(s,update(s,i%2?T:U,{...record(s,i%2?T:U).data,quantity:i+2}));
  s=equivalent(s,{expect:[expect(record(s,J))],putLinks:[{from:J,role:'in',to:K}]});
  equivalent(s,{expect:[expect(record(s,K))],putLinks:[{from:K,role:'in',to:J}]});
  equivalent(s,{expect:[{id:T,revision:[]}],put:[thing(T,'stale')]});
  equivalent(s,{expect:[expect(record(s,Q))],putLinks:[{from:Q,role:'with',to:T}]});
  s=equivalent(s,{expect:[expect(record(s,T))],remove:[T]});
  assert.equal(record(s,C).deleted,true);
  equivalent(s,{expect:[expect(record(s,T))],put:[thing(T,'resurrection')]});
  s=equivalent(s,{expect:[expect(record(s,J))],remove:[J]});
  equivalent(s,{settings:[{key:'theme',value:'dark',expected:null}]});
});

test('incremental validation includes global arithmetic, budget scopes and redirect targets', () => {
  const value = minor => ({ name:'Money',on:'2026-10-24',value:{state:'done',direction:'out',amount:{minor,currency:'INR'}} });
  let s=initial([draft(id(10),'money',value(Number.MAX_SAFE_INTEGER))]);
  equivalent(s,put([draft(id(11),'money',value(1))]));
  s=initial([person(id(12),'A'),person(id(13),'B'),person(id(14),'C')]);
  s=equivalent(s,{expect:[expect(record(s,id(12))),expect(record(s,id(13)))],remove:[id(12)],redirects:[{from:id(12),to:id(13)}]});
  s=equivalent(s,{expect:[expect(record(s,id(13))),expect(record(s,id(14)))],remove:[id(13)],redirects:[{from:id(13),to:id(14)}]});
  const P=id(15); s=equivalent(s,put([draft(P,'place',{name:'Cafe',aliases:[]})]));
  equivalent(s,{expect:[expect(record(s,P))],putLinks:[{from:P,role:'mentions',to:id(12)}]});
  s=initial([draft(id(16),'budget',{limit:{minor:100,currency:'INR'},span:{first:'2026-10-01',last:'2026-10-31'}})]);
  equivalent(s,put([draft(id(17),'budget',{limit:{minor:200,currency:'INR'},span:{first:'2026-10-01',last:'2026-10-31'}})]));
});

test('incremental proofs cannot be forged with a frozen malformed snapshot and action accessors never run', () => {
  const s=initial([thing(id(1))]); const bad=structuredClone(s); bad.records[0].data.quantity=-1;
  assert.throws(()=>G.planIncrementalAction(Object.freeze(bad),{},context()),G.ContractError);
  let called=false; assert.throws(()=>G.planIncrementalAction(s,{get put(){called=true;return[];}},context()),G.ContractError); assert.equal(called,false);
  assert.throws(()=>G.planIncrementalAction(s,{}, {...context(),id:s.events[0].id}),/reused/);
});

test('warm writes read settings only, failed transactions keep the previous proof, and a peer generation reloads', async () => {
  const app=freshApp(), graph=app.database.graph; await graph.commit(put([thing(id(1))]));
  const db=await app.database.open(), transact=db.transaction.bind(db), reads=[];
  db.transaction=(names,mode)=>{const tx=transact(names,mode),store=tx.objectStore.bind(tx);tx.objectStore=name=>{const os=store(name),get=os.getAll.bind(os);os.getAll=(...args)=>{reads.push(name);return get(...args);};return os;};return tx;};
  let row=(await graph.related(id(1))).record; reads.length=0;
  await graph.commit(update({records:[row]},row.id,{...row.data,quantity:2}));
  assert.deepEqual(reads,['settings']);
  row=(await graph.related(id(1))).record; app.idb.fail({operation:'put',store:'events',name:'QuotaExceededError'});
  await assert.rejects(graph.commit(update({records:[row]},row.id,{...row.data,quantity:3})),{name:'QuotaExceededError'});
  await graph.commit(update({records:[row]},row.id,{...row.data,quantity:4}));
  const peer=new D.GraphRepository(new D.AppDatabase()); await peer.commit(put([person(id(2))]));
  reads.length=0; await graph.setSetting('theme','dark');
  assert.ok(reads.includes('records')&&reads.includes('events'));
  assert.equal((await graph.byKind('person')).length,1);
});

test('global group names remain unique across disconnected write components', async () => {
  const app=freshApp(); await app.database.graph.commit(put([draft(id(1),'group',{name:'Clothes'})]));
  await assert.rejects(app.database.graph.commit(put([draft(id(2),'group',{name:' clothes '})])),/already exists/);
  assert.equal((await app.database.graph.byKind('group')).length,1);
});

test('journey screen directories use one transaction, include shared libraries, freeze results and invalidate currency', async () => {
  const app=freshApp(), graph=app.database.graph; await graph.commit(put([journey(id(1)),journey(id(2)),thing(id(3)),person(id(4))]));
  const db=await app.database.open(), transact=db.transaction.bind(db), calls=[];
  db.transaction=(names,mode)=>{calls.push({names,mode});return transact(names,mode);};
  const first=await graph.journeyDirectory(id(1));
  assert.deepEqual(calls,[{names:['records','links','settings'],mode:'readonly'}]);
  assert.equal(first.views.items.length,1);assert.equal(first.views.people.length,1);
  assert.ok(Object.isFrozen(first.views.items[0]));assert.ok(Object.isFrozen(first.views.items));
  assert.strictEqual(await graph.journeyDirectory(id(1)),first);
  await graph.setSetting('defaultCurrency','EUR');assert.equal((await graph.journeyDirectory(id(1))).defaultCurrency,'EUR');
  await graph.commit(put([person(id(5),'Meera')]));assert.equal((await graph.journeyDirectory(id(1))).views.people.length,2);
});

test('capture read sets preserve an unread concurrent payload edit while guarding read names and phantoms', () => {
  const a=id(1),b=id(2);const base=initial([person(a,'A'),person(b,'B')]);
  const reads=new G.GraphReadSet(base), viewed=reads.snapshot(base); assert.equal(viewed.records.find(row=>row.id===a).data.name,'A');
  const draft=apply(base,update(base,a,{...record(base,a).data,aliases:['Alpha']})).snapshot;
  const current=apply(base,update(base,b,{...record(base,b).data,name:'Bee'})).snapshot;
  const result=G.planGraphDraft(current,base,draft,context(),reads);
  assert.equal(record(result.snapshot,b).data.name,'Bee');assert.deepEqual(record(result.snapshot,a).data.aliases,['Alpha']);
  assert.throws(()=>reads.assert(apply(base,update(base,a,{...record(base,a).data,name:'Ay'})).snapshot),G.StaleGraphAction);
  assert.throws(()=>reads.assert(apply(base,put([person(id(3))])).snapshot),G.StaleGraphAction);
  assert.throws(()=>G.planGraphDraft(current,base,apply(base,update(base,b,{...record(base,b).data,aliases:['Beta']})).snapshot,context(),new G.GraphReadSet(base)),G.StaleGraphAction);
});

test('capture tracking covers descriptors, missing fields, object existence, arrays and derived draft reads', () => {
  const base=initial([journey(id(1))]);
  const reads=new G.GraphReadSet(base), rows=Object.getOwnPropertyDescriptor(reads.snapshot(base),'records').value;
  assert.equal('dates' in rows[0].data,false); assert.equal(Object.getOwnPropertyDescriptor(rows[0].data,'rates').value.length,0);
  const dated=apply(base,update(base,id(1),{...record(base,id(1)).data,dates:{first:'2026-10-24',last:'2026-10-24'}})).snapshot;
  assert.throws(()=>reads.assert(dated),G.StaleGraphAction);
  const present=new G.GraphReadSet(dated); assert.ok(present.snapshot(dated).records[0].data.dates); assert.throws(()=>present.assert(base),G.StaleGraphAction);
  const derived=new G.GraphReadSet(base);const planned=apply(base,update(base,id(1),{...record(base,id(1)).data,name:'Changed privately'})).snapshot;
  assert.equal(derived.snapshot(planned).records[0].data.name,'Changed privately');derived.assert(base);
  assert.deepEqual(Object.keys(derived.snapshot(planned).records[0].data),Object.keys(record(planned,id(1)).data));
  assert.equal(JSON.stringify(derived.snapshot(planned).records[0].data),JSON.stringify(record(planned,id(1)).data));
  derived.assert(base);
});

test('history keeps a UTC calendar year including the anniversary day and clamps leap day', () => {
  assert.equal(G.historyCutoff(Date.parse('2024-02-29T23:59Z')),Date.parse('2023-02-28T00:00Z'));
  assert.equal(G.historyCutoff(now),Date.parse('2025-10-24T00:00Z'));
  for(const bad of [NaN,Infinity,1e20])assert.throws(()=>G.historyCutoff(bad),G.ContractError);
  let s=initial([thing(id(1))],G.historyCutoff(now)-1);
  s=apply(s,update(s,id(1),{...record(s,id(1)).data,quantity:2}),G.historyCutoff(now)).snapshot;
  const result=compact(s);assert.equal(result.removed.length,1);assert.ok(result.snapshot.events.some(e=>G.isChange(e)&&e.stamp.wall===G.historyCutoff(now)));
});

test('compaction keeps first/latest facts, settings, recent undo and deletion redirects without deleted payloads', () => {
  const a=id(1),b=id(2),c=id(3);let s=initial([person(a,'First'),person(b,'Deleted'),thing(c)],old);
  s=apply(s,update(s,a,{...record(s,a).data,name:'Middle'}),old+1).snapshot;
  s=apply(s,update(s,a,{...record(s,a).data,name:'Latest'}),old+2).snapshot;
  s=apply(s,{settings:[{key:'theme',value:'dark',expected:null}]},old+3).snapshot;
  s=apply(s,{expect:[expect(record(s,b)),expect(record(s,a))],remove:[b],redirects:[{from:b,to:a}]},old+4).snapshot;
  const recent=apply(s,update(s,c,{...record(s,c).data,quantity:2})); s=recent.snapshot;
  const result=compact(s),summary=result.summary;
  assert.deepEqual(result.snapshot.records,s.records);assert.deepEqual(result.snapshot.links,s.links);
  const kept=summary.records.find(r=>r.latest.id===a);assert.equal(kept.first.data.name,'First');assert.equal(kept.latest.data.name,'Latest');
  const deleted=summary.records.find(r=>r.latest.id===b);assert.equal(deleted.first,null);assert.equal(deleted.latest.mergedInto,a);assert.equal(deleted.latest.data,undefined);
  assert.equal(summary.settings[0].latest.value,'dark');
  assert.equal(record(G.planGraphUndo(result.snapshot,recent.event.id,context()).snapshot,c).data.quantity,1);
  assert.throws(()=>G.planGraphUndo(result.snapshot,s.events[0].id,context()));
  assert.equal(compact(result.snapshot).summary,undefined);
  const again=G.compactHistory(result.snapshot,Date.parse('2028-10-24'),id(++serial),context(Date.parse('2028-10-24')).stamp);
  assert.equal(again.snapshot.events.filter(e=>e.type==='history').length,1);
});

for (const store of ['events','settings']) test(`history compaction rolls back on ${store} failure and round-trips through backup 9`,async()=>{
  const app=freshApp(),s=initial([person(id(1))]);await new D.BackupRepository(app.database).restoreData({},s);
  const before=await storedData(app);app.idb.fail({operation:'put',store,name:'QuotaExceededError'});
  await assert.rejects(app.database.graph.compactHistory(now),{name:'QuotaExceededError'});assert.deepEqual(await storedData(app),before);
  assert.equal((await app.database.graph.compactHistory(now)).removed,1);
  const backup=await app.backup.exportBackup();assert.equal(backup.formatVersion,9);assert.equal(backup.graph.events[0].type,'history');
  await app.backup.restoreBackup(JSON.stringify(backup));assert.deepEqual((await app.backup.exportBackup()).graph,backup.graph);
  await app.database.graph.commit(put([thing(id(2))]));assert.equal((await app.database.graph.snapshot()).records.length,2);
});

test('history summaries reject malformed ranges, duplicate identities and unsupported fields', () => {
  const summary=compact(initial([thing(id(1))])).summary;
  for(const change of [s=>s.records.push(s.records[0]),s=>s.records[0].first={...s.records[0].first,id:id(9)},s=>s.records[0].latest.stamp.wall=now+1,s=>s.extra=true,s=>s.records=[]]) {
    const bad=structuredClone(summary);change(bad);assert.throws(()=>G.historyEvent(bad),G.ContractError);
  }
});

test('history compaction preserves observation evidence and forgetting preserves operational summaries', async () => {
  const app=freshApp();await app.database.graph.setSetting('learning','on');
  await app.capture.save({kind:'note',text:'Quiet morning'},undefined,'Quiet morning');
  // The capture can be saved without a reader observation; create consented evidence through the reader service.
  const intent={kind:'person',text:'Ravi',names:['Ravi']};
  const evidence=await app.corrections.prepare(G.readingEvidence({utterance:'met Ravi',engine:'lattice',engineVersion:'test',modelVersion:'test',semanticsVersion:'capture-v2/graph-v1',observedAt:{milliseconds:now,zone:'UTC'},context:{screen:'home'},selected:intent,candidates:[{reading:intent}],spans:[],offered:[],picked:[],uncertainty:{scope:'unavailable'},sampling:'all-committed-v1',action:'kept'}));
  await app.capture.save(intent,undefined,'met Ravi',Temporal.Instant.fromEpochMilliseconds(now),{prepared:evidence});
  const observations=(await app.database.graph.snapshot()).events.filter(G.isObservation);assert.equal(observations.length,1);
  await app.database.graph.compactHistory(Date.parse('2030-01-01'));
  assert.deepEqual((await app.database.graph.snapshot()).events.filter(G.isObservation),observations);
  await app.corrections.forget();const after=await app.database.graph.snapshot();
  assert.equal(after.events.filter(G.isObservation).length,0);assert.equal(after.events.filter(e=>e.type==='history').length,1);
  await app.safety.capture();assert.equal((await new D.IndexedDbCheckpointRepository().list())[0].payload.envelope.graph.events.filter(e=>e.type==='history').length,1);
});

test('restore verifies semantic moment identities in both complete and compacted history', async () => {
  const namespace=id(700),nominal={day:'2024-10-24'},momentId=await G.occurrenceId(namespace,nominal);
  const s=initial([draft(momentId,'moment',{name:'Kept',nominal,nominalIntent:namespace})]);
  for(const source of [s,compact(s).snapshot]) {
    const bad=structuredClone(source),event=bad.events[0],entry=G.isChange(event)?event.records[0].after:event.records[0].latest;
    const forged={...entry,data:{...entry.data,nominalIntent:id(701)}};
    if(G.isChange(event))event.records[0].after=forged;else event.records[0].latest=forged;
    assert.equal(record(bad,momentId).data.nominalIntent,namespace,'the current record remains valid');
    const app=freshApp(),before=await storedData(app);
    await assert.rejects(new D.BackupRepository(app.database).restoreData({},bad),/semantic identity/);
    assert.deepEqual(await storedData(app),before);
  }
});
