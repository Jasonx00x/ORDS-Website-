import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {makeGuard} from './netlify/lib/camo-capacity.mjs';
const root='https://example.test';
const fields={name:'Test Buyer',email:'buyer@example.test',color:'Camo',size:'M',quantity:'1','contact-consent':'yes','form-name':'hoodie-reservation'};
const post=(override={},path='/hoodie-reservation',attempt=randomUUID())=>new Request(root+path,{method:'POST',headers:{'X-ORDS-Reservation-Attempt':attempt},body:new URLSearchParams({...fields,...override})});
function fixtures() {
  const rows=new Map();
  const handler=makeGuard(()=>({
    get:async key=>rows.get(key)??null,
    set:async (key,val,options)=>{
      assert.equal(options.onlyIfNew,true);
      await Promise.resolve();
      if (rows.has(key)) return {modified:false};
      rows.set(key,val);
      return {modified:true};
    }
  }));
  return {rows,handler};
}
test('Concurrent attempts claim only three per size, including alternate submit paths',async()=>{
  const {rows,handler}=fixtures();
  const attempts=['M','L','XL'].flatMap(size=>Array.from({length:12},(_,i)=>post({size},i%2?'/hoodie-reservation':'/')));
  const results=await Promise.all(attempts.map(r=>handler(r)));
  assert.equal(results.filter(x=>x===undefined).length,9);
  assert.equal(results.filter(x=>x?.status===409).length,27);
  assert.equal(rows.size,9);
  const out=await handler(new Request(root+'/hoodie-reservation-availability'));
  assert.deepEqual(await out.json(),{remaining:{M:0,L:0,XL:0},smallPreorderOpen:true});
});
test('Rejected sizes, counts, bot fields and duplicate quantity do not claim slots',async()=>{
  const {handler,rows}=fixtures();
  for(const override of [{size:'2XL'},{quantity:'2'},{quantity:'0'},{'bot-field':'x'},{email:'invalid'}]) assert.equal((await handler(post(override))).status,400);
  const dup=new URLSearchParams(fields);dup.append('quantity','3');
  assert.equal((await handler(new Request(root+'/',{method:'POST',headers:{'X-ORDS-Reservation-Attempt':randomUUID()},body:dup}))).status,400);
  assert.equal(rows.size,0);
});
test('Existing non-reservation forms pass untouched, and expired QA stays closed',async()=>{
  const {handler,rows}=fixtures();
  assert.equal(await handler(post({'form-name':'consultation'})),undefined);
  assert.equal((await handler(post({'form-name':'hoodie-reservation-preview'}))).status,410);
  assert.equal(rows.size,0);
});
test('Unavailable storage fails closed; confirmed claims never get overwritten',async()=>{
  const handler=makeGuard(()=>{throw Error('simulation');});
  assert.equal((await handler(post())).status,503);
  assert.equal((await handler(new Request(root+'/hoodie-reservation-availability'))).status,503);
  const f=fixtures();
  assert.equal(await f.handler(post()),undefined);
  assert.deepEqual(await (await f.handler(new Request(root+'/hoodie-reservation-availability'))).json(),{remaining:{M:2,L:3,XL:3},smallPreorderOpen:true});
});

test('Retries with the same attempt ID cannot consume another slot or report success',async()=>{
  const {handler,rows}=fixtures();
  const attempt=randomUUID();
  const result=await Promise.all([handler(post({},'/hoodie-reservation',attempt)),handler(post({},'/',attempt))]);
  assert.equal(result.filter(x=>x===undefined).length,1);
  const duplicate=result.find(Boolean);
  assert.equal(duplicate.status,409);
  assert.equal((await duplicate.json()).code,'already-attempted');
  assert.equal(rows.size,1);
  assert.equal((await handler(post({},'/', ''))).status,400);
});

test('Small uses a separate preorder request and rejects a concurrent duplicate',async()=>{
  const {handler,rows}=fixtures();
  const id=randomUUID();
  const results=await Promise.all([handler(post({size:'S'},'/hoodie-reservation',id)),handler(post({size:'S'},'/',id.toUpperCase()))]);
  assert.equal(results.filter(x=>x===undefined).length,1);
  assert.equal((await results.find(Boolean).json()).code,'already-attempted');
  assert.deepEqual([...rows.keys()],[`preorder/S/${id}`]);
  const out=await handler(new Request(root+'/hoodie-reservation-availability'));
  assert.deepEqual(await out.json(),{remaining:{M:3,L:3,XL:3},smallPreorderOpen:true});
});
