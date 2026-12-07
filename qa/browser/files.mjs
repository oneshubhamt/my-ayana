import assert from 'node:assert/strict';
import fs from 'node:fs';
import {before,after,afterEach,test} from 'node:test';
// OPFS requires a secure served origin, even when the ordinary browser suite uses file URLs.
process.env.AYANA_QA_HTTP = '1';
const {browserFor,find} = await import('../support/browser.mjs');
import {freshApp,runtime} from '../support/app.mjs';
const pages=browserFor({before,after,afterEach});
async function fixture(){const app=freshApp(),trip=await app.trips.create({name:'Hampi',kind:'short',timeZone:'Asia/Kolkata'}),doc=await app.documents.create({title:'Passport',kind:'passport',reusable:true}); const backup=await app.backup.exportBackup();return{data:{...backup.data,...backup.graph},trip,doc};}
async function upload(page,kind){await page.waitFor(`document.querySelector('[data-add-file]')`, 'The file sheet is ready.');await page.evaluate(`(async()=>{
 let blob,name;
 if(${JSON.stringify(kind)}==='image'){const c=document.createElement('canvas');c.width=5000;c.height=40;c.getContext('2d').fillRect(0,0,5000,40);blob=await new Promise(r=>c.toBlob(r,'image/png'));name='wide-photo.png';}
 else if(${JSON.stringify(kind)}==='audio'){const b=new ArrayBuffer(60),v=new DataView(b),a=new Uint8Array(b);const put=(s,o)=>[...s].forEach((c,i)=>a[o+i]=c.charCodeAt(0));put('RIFF',0);v.setUint32(4,52,true);put('WAVEfmt ',8);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put('data',36);v.setUint32(40,16,true);blob=new Blob([b]);name='voice.wav';}
 else{blob=new Blob(['%PDF-1.4\\n1 0 obj<</Type/Catalog>>endobj\\n%%EOF']);name='ticket.pdf';}
 const transfer=new DataTransfer();transfer.items.add(new File([blob],name,{type:'text/plain'}));const input=document.querySelector('[data-add-file]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true;
})()`);await page.waitFor(`document.querySelector('[data-add-file]') && !document.querySelector('[data-add-file]').disabled`,'Ingestion finishes.',20000);}
async function openStored(page,id){
 const selector=`[data-act=open-file][data-id="${id}"]`;
 await page.waitFor(`document.querySelector(${JSON.stringify(selector)})`,'The stored file is listed.');await page.click(selector);
 await page.waitFor(`document.querySelector('${page.sheet} [data-act=file-details]')`,'The verified file preview is ready.');
}
async function fileRows(page){return(await page.rawStored()).records.filter(row=>row.kind==='file'&&!row.deleted);}
test('an image is normalized in a worker, verified in OPFS, thumbnailed and survives reload',async()=>{
 const page=await pages.open(),{data,doc}=await fixture();await page.seed(data,'#/documents','documents');await page.click(`[data-act=document][data-id="${doc.id}"]`);await page.sheetOpen();await page.click(`${page.sheet} [data-act=files]`);await upload(page,'image');
 const [row]=await fileRows(page);assert.equal(row.owner,doc.id);assert.equal(row.data.width,4096);assert.ok(row.data.width*row.data.height<=12_000_000);assert.equal(row.data.type,'image/webp');
 assert.equal(await page.evaluate(`(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('files'),f=await(await dir.getFileHandle(${JSON.stringify(row.id)})).getFile();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(v=>v.toString(16).padStart(2,'0')).join('')})()`),row.data.hash);
 await page.reload();await page.click(`[data-act=document][data-id="${doc.id}"]`);await page.sheetOpen();await page.click(`${page.sheet} [data-act=files]`);await page.waitFor(`document.querySelector('.file-thumbnail')?.naturalWidth>0`,'A cached thumbnail is shown.');
 await openStored(page,row.id);await page.waitFor(`document.querySelector('.file-preview')?.naturalWidth>0`,'The image opens.');
 await page.click(`${page.sheet} [data-act=remove-file]`);await page.click(`${page.sheet} [data-act=yes]`);await page.until(async()=>!(await fileRows(page)).length,'Removal is saved.');await page.click(['.toast button','Undo']);await page.until(async()=>(await fileRows(page)).length===1,'Undo restores its identity and bytes.');
 await page.reload();await page.go('#/settings','settings');const archive=await page.download('[data-act=export]');
 await page.evaluate(`(async()=>{await(await navigator.storage.getDirectory()).removeEntry('files',{recursive:true});return true})()`);
 await page.chooseFile('[data-restore-file]',archive);await page.waitFor(`document.querySelector('${page.sheet} [data-act=yes]')`,'The image archive is verified.');await page.click(`${page.sheet} [data-act=yes]`);await page.waitFor(`${find(['.toast','Restored'])} !== undefined`,'The image archive restores.');
 await page.click('[data-act=files]');await openStored(page,row.id);await page.waitFor(`document.querySelector('.file-preview')?.naturalWidth===4096`,'The normalized image survives complete restoration.');
});
test('audio plays locally and a complete archive restores files after browser storage loss',async()=>{
 const page=await pages.open(),{data}=await fixture();await page.seed(data,'#/settings','settings');await page.click('[data-act=files]');await upload(page,'audio');const [row]=await fileRows(page);assert.equal(row.data.type,'audio/wav');assert.equal(row.inbox,true);
 await openStored(page,row.id);await page.waitFor(`document.querySelector('audio')?.readyState>=1`,'Native audio metadata loads.');
 await page.reload();await page.go('#/settings','settings');const path=await page.download('[data-act=export]'),bytes=fs.readFileSync(path);assert.equal(bytes.subarray(0,8).toString(),'AYAF01\r\n');
 const parsed=await runtime.Data.inspectArchive(new Blob([bytes]));assert.equal(parsed.contents.size,1);
 await page.evaluate(`(async()=>{const root=await navigator.storage.getDirectory();await root.removeEntry('files',{recursive:true});return true})()`);
 await page.chooseFile('[data-restore-file]',path);await page.waitFor(`document.querySelector('${page.sheet} [data-act=yes]')`,'Restore is reviewed.');await page.click(`${page.sheet} [data-act=yes]`);
 // A damaged current state cannot be represented by a verified safety snapshot; restoration must still repair it.
 await page.waitFor(`${find(['.toast','Restored'])} !== undefined`,'The verified archive repairs missing bytes.');
 await page.click('[data-act=files]');await openStored(page,row.id);await page.waitFor(`document.querySelector('audio')?.readyState>=1`,'Audio plays after restoration.');
});
test('a PDF remains visible when its bytes go missing, with a clear recovery message',async()=>{
 const page=await pages.open(),{data}=await fixture();await page.seed(data,'#/settings','settings');await page.click('[data-act=files]');await upload(page,'pdf');const [row]=await fileRows(page);assert.equal(row.data.type,'application/pdf');
 await page.evaluate(`(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('files');await dir.removeEntry(${JSON.stringify(row.id)});return true})()`);
 await openStored(page,row.id);await page.waitFor(`document.querySelector('${page.sheet} [role=alert]')?.textContent.includes('missing')`,'Missing bytes are reported.');assert.equal((await fileRows(page)).length,1);
});
test('a journey attachment becomes a file-only note, keeps its shows link and opens from the journal',async()=>{
 const page=await pages.open(),{data,trip,doc}=await fixture();await page.seed(data,`#/trip/${trip.id}`,'trip');await page.click('[data-act=edit-trip]');await page.sheetOpen();await page.click(`${page.sheet} [data-act=files]`);await upload(page,'pdf');let [row]=await fileRows(page);assert.equal(row.owner,trip.id);
 await openStored(page,row.id);await page.click(`${page.sheet} [data-act=file-details]`);await page.waitFor(`document.querySelector('${page.sheet} [name=shows]')`,'File details are ready.');
 await page.submitForm(`${page.sheet} form`,{name:'Temple ticket.pdf',shows:doc.id});await page.until(async()=>(await fileRows(page))[0].data.name==='Temple ticket.pdf','The name is saved.');
 await page.waitFor(`!document.querySelector('[data-act=file-details]')`,'Details and preview close.');await openStored(page,row.id);await page.click(`${page.sheet} [data-act=file-note]`);
 await page.until(async()=>(await page.rawStored()).records.some(x=>x.kind==='note'&&!x.deleted),'A file-only note is created.');let raw=await page.rawStored();const note=raw.records.find(x=>x.kind==='note'&&!x.deleted);row=(await fileRows(page))[0];assert.equal(row.owner,note.id);assert.equal(note.owner,trip.id);assert.equal(note.data.text,'');assert.ok(raw.links.some(x=>!x.deleted&&x.from===row.id&&x.role==='shows'&&x.to===doc.id));
 await page.reload();await page.go(`#/trip/${trip.id}/journal`,'trip-section');await page.click(`[data-act=edit][data-id="${note.id}"]`);await page.sheetOpen();await page.click(`${page.sheet} [data-act=files]`);await openStored(page,row.id);await page.waitFor(`${find([`${page.sheet} a`,'Open PDF'])} !== undefined`,'The original file opens from its note.');
});
