/** Diagnostic synthetic benchmark; build first, then run `node qa/graph-benchmark.mjs`.
 * Seven samples compare pure planners on one warm immutable snapshot. This does not
 * include IndexedDB, browser rendering or capture planning, and sets no timing budget.
 * Disconnected Things intentionally demonstrate the small-component case; a journey
 * linked through shared libraries may require validating the whole connected graph.
 */
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { Graph as G } from '../.build/qa-runtime.mjs';
const id=n=>G.uuid7(n,new Uint8Array(16)),device=id(1),wall=Date.parse('2024-01-01');let serial=2000;
const context=()=>({id:id(++serial),stamp:{wall,counter:serial,device},actor:{source:'user',device},at:{milliseconds:wall,zone:'UTC'}});
const records=[],events=[];
for(let i=0;i<500;i++){
 let s=G.graphSnapshot({records:[],links:[],settings:[],events:[]}),rid=id(i+10);
 for(let j=0;j<20;j++)s=G.planGraphAction(s,{expect:[{id:rid,revision:s.records[0]?.revision??null}],put:[{id:rid,kind:'thing',inbox:false,data:{name:`Thing ${i}`,aliases:[],essential:false,quantity:j+1}}]},context()).snapshot;
 records.push(...s.records);events.push(...s.events);
}
const checked=G.checkedState({records,events,links:[],settings:[]}),row=checked.records[0];
const action={expect:[{id:row.id,revision:row.revision}],put:[{id:row.id,kind:row.kind,inbox:false,data:{...row.data,quantity:21}}]};
const timings={},ctx=context();let full,fast;
for(const [name,plan] of [['full',G.planGraphAction],['component',G.planIncrementalAction]]){
 const samples=[];for(let i=0;i<7;i++){const start=performance.now(),result=plan(checked,action,ctx);samples.push(performance.now()-start);if(name==='component')fast=result;else full=result;}
 timings[name]={medianMs:samples.sort((a,b)=>a-b)[3],samples:7};
}
assert.equal(fast.validation.records.length,1);assert.deepEqual(full.snapshot,fast.snapshot);
const stamp={wall:Date.parse('2026-10-24'),counter:0,device},start=performance.now(),compacted=G.compactHistory(checked,stamp.wall,id(++serial),stamp);
console.log(JSON.stringify({records:records.length,retainedChanges:events.length,componentRecords:fast.validation.records.length,timings,compaction:{milliseconds:performance.now()-start,eventsBefore:checked.events.length,eventsAfter:compacted.snapshot.events.length,firstLatestRanges:compacted.summary.records.length}},null,2));
