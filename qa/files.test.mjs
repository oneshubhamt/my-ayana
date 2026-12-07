import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { freshApp, runtime, storedData } from './support/app.mjs';
const { Data:D, Graph:G } = runtime;
class Files {
  originals = new Map(); thumbnails = new Map(); fail; corrupt = false; hold;
  available() { return true; }
  async read(id, thumb=false) { if (this.fail==='read') throw new Error('read fault'); return (thumb?this.thumbnails:this.originals).get(id); }
  async write(id, blob, thumb=false) { if(this.hold) await this.hold(); if(this.fail==='write') throw new Error('write fault'); (thumb?this.thumbnails:this.originals).set(id,this.corrupt?new Blob(['bad']):new Blob([await blob.arrayBuffer()],{type:blob.type})); }
  async keys(thumb=false) { if(this.fail==='keys') throw new Error('scan fault'); return [...(thumb?this.thumbnails:this.originals).keys()]; }
  async remove(id,thumb=false) { (thumb?this.thumbnails:this.originals).delete(id); }
}
const setup = () => { const base=freshApp(), storage=new Files(); return {...runtime.composeServices(base.database,false,undefined,storage),idb:base.idb,bytes:storage}; };
const pdf = (text='ticket') => new Blob([`%PDF-1.4\n${text}\n%%EOF`],{type:'text/plain'});
const audio = () => new Blob(['RIFF',new Uint8Array(4),'WAVEfmt ',new Uint8Array(24)]);
const liveFiles = async app => app.database.graph.byKind('file');
const checkpointRows = async () => new D.IndexedDbCheckpointRepository().list();
const added = async (app,owner) => (await app.files.add(pdf(),'Ticket.pdf',owner)).record;

test('byte signatures govern PDF/audio types and unsupported containers fail closed', async()=>{
  for(const [value,type] of [[pdf(),'application/pdf'],[audio(),'audio/wav'],[new Blob(['ID3',new Uint8Array(20)]),'audio/mpeg'],[new Blob(['fLaC',new Uint8Array(20)]),'audio/flac'],[new Blob(['OggS',new Uint8Array(20),'OpusHead']),'audio/ogg'],[new Blob([new Uint8Array(4),'ftypM4A ',new Uint8Array(20)]),'audio/mp4'],[new Blob([new Uint8Array([0x1a,0x45,0xdf,0xa3]),'webm']),'audio/webm']]) { assert.equal(await D.identifyFile(value),type); }
  await assert.rejects(D.identifyFile(new Blob(['plain text'],{type:'image/png'})),/Choose/);
  await assert.rejects(D.identifyFile(new Blob([new Uint8Array(4),'ftypheic'])),/HEIC/);
  await assert.rejects(D.identifyFile(new Blob([new Uint8Array(4),'ftypisom'])),/Choose/);
  await assert.rejects(D.identifyFile(new Blob(['OggS','theora'])),/Choose/);
  await assert.rejects(D.identifyFile(new Blob(['%PDF-',new Uint8Array(64*1024**2)])),/64 MiB/);
});
test('copied native and incremental SHA-256 match standard vectors and arbitrary chunk boundaries', async()=>{
  for(const length of [0,1,55,56,63,64,65,10000]) { const bytes=Buffer.alloc(length,97), expected=createHash('sha256').update(bytes).digest('hex'); const hash=new D.Sha256(); for(let offset=0;offset<length;offset+=17) hash.update(bytes.subarray(offset,offset+17)); assert.equal(hash.hex(),expected); assert.equal(await D.hashBlob(new Blob([bytes])),expected); assert.throws(()=>hash.update(bytes),/finished/); }
});
test('file payload checks MIME, sizes, dimensions, paths and checksums',()=>{
  const data={name:'scan',type:'image/png',size:23,hash:'a'.repeat(64),width:20,height:10}; assert.equal(G.fileData(data).width,20);
  for(const patch of [{hash:'bad'},{size:0},{width:5000},{width:4096,height:4096},{height:undefined},{name:'a\nfile'},{type:'application/pdf'},{size:13*1024**2}]) assert.throws(()=>G.fileData({...data,...patch}),G.ContractError);
});
test('add verifies bytes before one graph event; owned files cascade and Undo restores readable bytes',async()=>{
  const app=setup(), doc=await app.documents.create({title:'Passport',kind:'passport',reusable:true}), before=await app.database.graph.snapshot();
  const {record,undo}=await app.files.add(pdf(),'scan.pdf',doc.id);
  assert.equal(record.owner,doc.id); assert.equal(record.inbox,false); assert.equal(record.data.type,'application/pdf');
  assert.equal((await app.database.graph.snapshot()).events.length,before.events.length+1);
  assert.equal(await (await app.files.open(record.id)).blob.text(),await pdf().text());
  await app.files.undo(undo); assert.equal((await liveFiles(app)).length,0); assert.equal((await app.files.sweep()).removed,0,'undo history protects bytes');
  const again=await added(app,doc.id); await app.documents.delete(doc.id); assert.equal((await liveFiles(app)).length,0); assert.ok(app.bytes.originals.has(again.id));
});
for(const fault of ['write','corrupt','records','events','settings']) test(`failed file creation leaves no metadata on ${fault} failure`,async()=>{
  const app=setup(), before=await storedData(app);
  if(fault==='write')app.bytes.fail='write';else if(fault==='corrupt')app.bytes.corrupt=true;else app.idb.fail({operation:'put',store:fault,name:'QuotaExceededError'});
  await assert.rejects(added(app)); assert.deepEqual(await storedData(app),before);
  app.bytes.fail=undefined; app.bytes.corrupt=false; await app.files.sweep(); assert.equal(app.bytes.originals.size,0);
});
test('owner deletion during ingestion rejects publication and the orphan is collectible',async()=>{
  const app=setup(), doc=await app.documents.create({title:'Ticket',kind:'other',reusable:true});
  app.bytes.hold=async()=>{app.bytes.hold=undefined;await app.documents.delete(doc.id);};
  await assert.rejects(added(app,doc.id)); assert.equal((await liveFiles(app)).length,0); assert.equal((await app.files.sweep()).removed,1);
});
test('cleanup serializes behind publication and cannot reclaim a file being written',async()=>{
  const app=setup(); let resume, entered; const started=new Promise(r=>entered=r); app.bytes.hold=()=>new Promise(r=>{resume=r;entered();});
  const adding=added(app); await started; let collected=false; const collecting=app.files.sweep().then(x=>{collected=true;return x;});
  await new Promise(r=>setTimeout(r,10)); assert.equal(collected,false); resume(); const row=await adding; await collecting; assert.ok(app.bytes.originals.has(row.id));
});
test('unowned audio waits in the inbox and moves with its identity and bytes intact',async()=>{
  const app=setup(), trip=await app.trips.create({name:'Goa',kind:'short',timeZone:'Asia/Kolkata'}), {record}=await app.files.add(audio(),'waves.wav');
  assert.ok((await app.inbox.catalog()).items.some(row=>row.id===record.id));
  await assert.rejects(app.inbox.organize(record.id,{destination:'note'}),/file|File/);
  await app.inbox.organize(record.id,{destination:'keep',tripId:trip.id}); assert.equal((await app.files.list(trip.id))[0].id,record.id);
  assert.equal((await app.files.open(record.id)).blob.type,'audio/wav');
});
test('file content is immutable while names and shows links are editable',async()=>{
  const app=setup(), row=await added(app), person=await app.people.create({name:'Meera'});
  await app.files.describe(row.id,row.revision,'Receipt.pdf',[person.id]);
  assert.equal((await liveFiles(app))[0].data.name,'Receipt.pdf');assert.equal((await app.database.graph.related(row.id)).outgoing[0].role,'shows');
  const next=(await liveFiles(app))[0];await assert.rejects(app.database.graph.commit({expect:[{id:row.id,revision:next.revision}],put:[{id:row.id,kind:'file',inbox:true,data:{...next.data,hash:'b'.repeat(64)}}]}),/original bytes/);
  await assert.rejects(app.files.remove(row.id,row.revision),G.StaleGraphAction);
});
test('a missing or damaged file is retained and reported; incomplete exports and snapshots fail',async()=>{
  const app=setup(), row=await added(app);app.bytes.originals.delete(row.id);
  await assert.rejects(app.files.open(row.id),/missing/); await assert.rejects(app.backup.exportFile(),/missing/);await assert.rejects(app.safety.capture(),/missing/);
  assert.equal((await app.files.sweep()).removed,0); assert.equal((await liveFiles(app)).length,1);
  app.bytes.originals.set(row.id,pdf('damage'));await assert.rejects(app.files.open(row.id),/damaged/);
});
test('file-complete archive restores identities, bytes, links, history and audio into an empty browser',async()=>{
  const app=setup(), trip=await app.trips.create({name:'Goa',kind:'short',timeZone:'Asia/Kolkata'}), row=await added(app,trip.id); await app.files.add(audio(),'waves.wav',trip.id);
  const snapshot=await app.backup.exportBackup(), artifact=await app.backup.exportFile(); assert.match(artifact.filename,/\.ayana$/); assert.ok(artifact.content instanceof Blob);
  assert.throws(()=>app.backup.encodeBackup(snapshot),/file-complete/);await assert.rejects(app.backup.restoreBackup(JSON.stringify(snapshot)),/file bytes/);
  const target=setup();await target.backup.restoreFile(artifact.content); assert.deepEqual((await target.backup.exportBackup()).graph,snapshot.graph); assert.equal(await (await target.files.open(row.id)).blob.text(),await pdf().text());
});
test('archive corruption, truncation and trailing bytes are rejected before any restore writes',async()=>{
  const source=setup();await added(source);const bytes=new Uint8Array(await (await source.backup.exportFile()).content.arrayBuffer());
  for(const where of [0,20,50,bytes.length-1]) {const target=setup(), before=await storedData(target), bad=bytes.slice();bad[where]^=1; await assert.rejects(target.backup.restoreFile(new Blob([bad])));assert.deepEqual(await storedData(target),before);assert.equal(target.bytes.originals.size,0);}
  for(const value of [bytes.subarray(0,bytes.length-1),new Uint8Array([...bytes,0])]) await assert.rejects(setup().backup.restoreFile(new Blob([value])));
});
test('failed graph restore leaves current records intact and only collectible staged bytes',async()=>{
  const source=setup();await added(source);const archive=(await source.backup.exportFile()).content;
  const target=setup();await target.people.create({name:'Keep me'});const before=await storedData(target);target.idb.fail({operation:'put',store:'records',name:'QuotaExceededError'});
  await assert.rejects(target.backup.restoreFile(archive));assert.deepEqual(await storedData(target),before);assert.equal((await target.files.sweep()).removed,1);
});
test('snapshots pin immutable file bytes after live data is replaced, and can restore them',async()=>{
  const app=setup(), empty=await app.backup.exportBackup(), row=await added(app);await app.safety.capture(Temporal.Instant.from('2026-10-22T08:00:00Z'));const saved=(await app.safety.list())[0];
  assert.equal('files' in (await checkpointRows())[0].payload.envelope,false,'snapshot names graph identities; it does not duplicate bytes');
  await app.backup.restoreBackup(JSON.stringify(empty));assert.equal((await app.files.sweep()).removed,0);await app.safety.restore(saved.id,Temporal.Instant.from('2026-10-22T10:00:00Z'));assert.equal((await app.files.open(row.id)).blob.size,row.data.size);
});
test('failed retention scans delete no bytes, including unreferenced orphans',async()=>{
  const app=setup();const orphan=G.uuid7();app.bytes.originals.set(orphan,pdf());app.bytes.fail='keys';await assert.rejects(app.files.sweep(),/scan fault/);assert.ok(app.bytes.originals.has(orphan));
  app.bytes.fail=undefined;const repository=new D.IndexedDbCheckpointRepository();await repository.save({id:'bad',createdAt:new Date().toISOString(),payload:{envelope:{graph:{}}}});await assert.rejects(app.files.sweep());assert.ok(app.bytes.originals.has(orphan));
});
test('repair from a verified archive restores missing bytes without changing the file identity',async()=>{
  const app=setup(), row=await added(app), archive=(await app.backup.exportFile()).content;app.bytes.originals.delete(row.id);await app.backup.restoreFile(archive);assert.equal((await app.files.open(row.id)).record.id,row.id);
});
test('unavailable OPFS does not prevent ordinary data from working',async()=>{
  assert.equal(new D.OpfsFileStorage().available(),false); const app=freshApp();await app.people.create({name:'Ravi'});await assert.rejects(app.files.add(pdf(),'ticket.pdf'),/localhost/);assert.equal((await app.people.catalog()).length,1);
});
test('bare file metadata cannot bypass the verified-byte publication boundary',async()=>{
 const app=setup(),id=G.uuid7();await assert.rejects(app.database.graph.commit({expect:[{id,revision:null}],put:[{id,kind:'file',inbox:true,data:{name:'fake.pdf',type:'application/pdf',size:20,hash:'a'.repeat(64)}}]}),/written and verified/);assert.equal((await liveFiles(app)).length,0);
});
test('file-only notes preserve the attachment identity and checked Undo restores its prior owner',async()=>{
 const app=setup(),trip=await app.trips.create({name:'Goa',kind:'short',timeZone:'Asia/Kolkata'}),file=await added(app,trip.id),event=await app.files.makeNote(file.id,file.revision);
 const note=(await app.database.graph.byKind('note'))[0];assert.equal(note.data.text,'');assert.equal(note.owner,trip.id);assert.equal((await liveFiles(app))[0].owner,note.id);
 const projected=(await app.remember.catalog(trip.id)).journalEntries[0];await app.remember.updateJournalEntry(projected.id,{type:'note',content:'',pinnedToToday:true});
 await assert.rejects(app.files.undo(event),G.StaleGraphAction);
 await assert.rejects(app.remember.saveNote({text:''}),/words or a file/);
});
test('pre-restore recovery preserves metadata and explicitly labels unavailable files without replacing a complete snapshot',async()=>{
 const app=setup(),file=await added(app);await app.safety.capture(Temporal.Instant.from('2026-10-22T08:00:00Z'));app.bytes.originals.delete(file.id);
 await app.safety.captureBeforeRestore(Temporal.Instant.from('2026-10-22T08:01:00Z'));const rows=await app.safety.list();assert.equal(rows.length,2);assert.equal(rows[0].unavailableFiles,1);assert.equal(rows[1].unavailableFiles,undefined);
 await assert.rejects(app.safety.restore(rows[0].id),/missing/);
});

test('cancellation during a byte write leaves no graph record and a collectible orphan',async()=>{
 const app=setup(),abort=new AbortController();app.bytes.hold=async()=>{abort.abort();};
 await assert.rejects(app.files.add(pdf(),'cancelled.pdf',undefined,abort.signal),{name:'AbortError'});
 assert.equal((await liveFiles(app)).length,0);assert.equal((await app.files.sweep()).removed,1);
});
test('raw graph restore also refuses file metadata whose bytes are unavailable',async()=>{
 const source=setup();await added(source);const backup=await source.backup.exportBackup(),target=setup(),before=await storedData(target);
 const repository=new D.BackupRepository(target.database,target.bytes);
 await assert.rejects(repository.restoreData(backup.data,backup.graph),/missing/);assert.deepEqual(await storedData(target),before);
});
test('archives cannot replace retained file identities with different bytes, even across conflicting snapshots',async()=>{
 const app=setup(),row=await added(app),before=await storedData(app),original=await app.backup.exportBackup(),changed=JSON.parse(JSON.stringify(original));
 const blob=pdf('other bytes'),hash=await D.hashBlob(blob),replace=record=>{if(record?.kind==='file'&&!record.deleted)record.data={...record.data,size:blob.size,hash};};
 changed.graph.records.forEach(replace);for(const event of changed.graph.events)if(G.isChange(event))for(const delta of event.records){replace(delta.before);replace(delta.after);}
 const bytes=new Files();bytes.originals.set(row.id,blob);const foreign=await D.makeArchive(changed,bytes);
 await assert.rejects(app.backup.restoreFile(foreign),/different bytes/);assert.deepEqual(await storedData(app),before);assert.equal(await app.bytes.originals.get(row.id).text(),await pdf().text());
 const repository=new D.IndexedDbCheckpointRepository();
 for(const [id,envelope] of [['first',original],['conflict',changed]])await repository.save({id,createdAt:new Date().toISOString(),payload:{envelope}});
 await assert.rejects(app.backup.restoreFile((await app.backup.exportFile()).content),/snapshots disagree/);assert.deepEqual(await storedData(app),before);
});

test('yearly compaction releases deleted file bytes only after snapshots stop retaining them',async()=>{
 const app=setup(),pinned=await added(app);await app.safety.capture(Temporal.Instant.from('2026-10-24T08:00Z'));
 const unpinned=await added(app);await app.files.remove(pinned.id,pinned.revision);await app.files.remove(unpinned.id,unpinned.revision);
 assert.equal((await app.files.sweep()).removed,0,'full action history protects both');
 const result=await app.maintenance.run(Temporal.Instant.from('2030-01-01T00:00Z'));
 assert.ok(result.changes>0);assert.equal(result.files,1);assert.ok(app.bytes.originals.has(pinned.id));assert.equal(app.bytes.originals.has(unpinned.id),false);
 const graph=await app.database.graph.snapshot();assert.equal(G.retainedFiles(graph).length,0);
 const saved=(await app.safety.list())[0];await app.safety.restore(saved.id);assert.equal((await app.files.open(pinned.id)).record.id,pinned.id);
});
test('live file metadata in compacted history remains byte-verified in a complete backup',async()=>{
 const app=setup(),row=await added(app);await app.database.graph.compactHistory(Date.parse('2030-01-01'));
 assert.equal(G.retainedFiles(await app.database.graph.snapshot()).length,1);
 const archive=(await app.backup.exportFile()).content;await app.backup.restoreFile(archive);
 assert.equal((await app.files.open(row.id)).record.id,row.id);
 app.bytes.originals.delete(row.id);await assert.rejects(app.backup.exportFile(),/missing/);
});
