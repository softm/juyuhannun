import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {MANIFEST_URL,manifestUrl,evaluateCollectionHealth,verifyCollectionHealth,reportCollectionHealth} from '../scripts/verify-collection-health.mjs';

const ready=()=>({priceDate:'2026-12-21',fetchedAt:'2026-12-21T16:52:54.318Z',collection:{eligible:true,expectedDateAvailable:true,lastDownloadStatus:'ready'},lpg:{status:'ready'}});

test('production URL uses the custom-domain root and isolates workflow reruns',()=>{
 assert.equal(MANIFEST_URL,'https://juyuhannun.softm.net/data/nationwide/manifest.json');
 assert.equal(manifestUrl({runId:'50993104154',runAttempt:'2'}),`${MANIFEST_URL}?run=50993104154&attempt=2`);
});

test('all legacy collection/LPG outcomes remain identical and do not mutate source dates',()=>{
 const values=[true,false,undefined,null,0,1,''];
 for(const eligible of values)for(const expectedDateAvailable of values)for(const lastDownloadStatus of ['ready','error','fallback',undefined])for(const lpgStatus of ['ready','error',undefined]){
  const manifest={...ready(),collection:{eligible,expectedDateAvailable,lastDownloadStatus},lpg:{status:lpgStatus}};
  const before=structuredClone(manifest);
  const incomplete=!eligible||!expectedDateAvailable||lastDownloadStatus==='error';
  const result=evaluateCollectionHealth(manifest);
  assert.equal(result.status,incomplete?'collection_incomplete':lpgStatus!=='ready'?'lpg_warning':'ready');
  assert.equal(result.exitCode,incomplete?1:0);
  assert.deepEqual(manifest,before);
 }
 for(const collection of [undefined,null,{}])assert.equal(evaluateCollectionHealth({...ready(),collection}).exitCode,1);
 assert.equal(evaluateCollectionHealth({...ready(),lpg:undefined}).status,'lpg_warning');
});

test('real HTTP redirects, HTML, invalid JSON, HTTP failures and timeouts are classified separately',async t=>{
 let flakyCalls=0;
 const server=createServer((req,res)=>{
  if(req.url==='/redirect'){res.writeHead(301,{Location:'/ready','Content-Type':'text/html'});res.end('<html>Moved</html>');return;}
  if(req.url==='/timeout')return;
  if(req.url==='/body-timeout'){res.writeHead(200,{'Content-Type':'application/json'});res.flushHeaders();res.write('{');return;}
  if(req.url==='/flaky'&&++flakyCalls===1){res.writeHead(503);res.end('temporarily unavailable');return;}
  const cases={
   '/html':[200,'text/html','<html>Unexpected page</html>'],
   '/missing':[404,'text/html','<html>Not found</html>'],
   '/unavailable':[503,'text/html','<html>Unavailable</html>'],
   '/rate-limit':[429,'text/plain','slow down'],
   '/invalid':[200,'application/json','{invalid'],
   '/html-as-json':[200,'application/json','<html>Unexpected page</html>'],
   '/empty':[200,'application/json',''],
   '/array':[200,'application/json','[]'],
   '/null':[200,'application/json','null'],
   '/no-type':[200,null,JSON.stringify(ready())],
   '/stale':[200,'application/json',JSON.stringify({...ready(),collection:{eligible:false,expectedDateAvailable:false,lastDownloadStatus:'error'}})],
   '/lpg':[200,'application/json',JSON.stringify({...ready(),lpg:{status:'error'}})],
  };
  const [status,type,body]=cases[req.url]??[200,'application/json; charset=utf-8',JSON.stringify(ready())];
  res.writeHead(status,type?{'Content-Type':type}:{});res.end(body);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.closeAllConnections();server.close();});
 const base=`http://127.0.0.1:${server.address().port}`;
 const check=(path,options={})=>verifyCollectionHealth({url:base+path,retries:0,timeoutMs:1000,...options});
 await t.test('301 follows through to JSON and reports the final URL',async()=>{
  const result=await check('/redirect');
  assert.equal(result.status,'ready');assert.equal(result.exitCode,0);
  assert.equal(result.response.requestedUrl,base+'/redirect');assert.equal(result.response.finalUrl,base+'/ready');
  assert.equal(result.response.httpStatus,200);assert.equal(result.fetchedAt,ready().fetchedAt);
 });
 for(const [path,code] of [['/html','CONTENT_TYPE_ERROR'],['/missing','HTTP_ERROR'],['/invalid','INVALID_JSON'],['/html-as-json','INVALID_JSON'],['/empty','INVALID_JSON'],['/array','INVALID_MANIFEST'],['/null','INVALID_MANIFEST'],['/no-type','CONTENT_TYPE_ERROR']]){
  await t.test(path,async()=>{
   const result=await check(path,{retries:3,wait:async()=>assert.fail('permanent response errors must not retry')});
   assert.equal(result.status,'verification_error');assert.equal(result.exitCode,2);assert.equal(result.code,code);
   assert.equal(result.response.attempt,1);assert.ok(!('collection' in result));
  });
 }
 for(const path of ['/timeout','/body-timeout'])await t.test(path,async()=>{
  const result=await check(path,{timeoutMs:30});assert.equal(result.code,'TIMEOUT');assert.equal(result.exitCode,2);
 });
 await t.test('transient HTTP errors have bounded retries',async()=>{
  for(const path of ['/unavailable','/rate-limit']){
   const delays=[];
   const result=await check(path,{retries:3,wait:async ms=>delays.push(ms)});
   assert.equal(result.code,'HTTP_ERROR');assert.equal(result.response.attempt,4);assert.deepEqual(delays,[1000,2000,4000]);
  }
  const recovered=await check('/flaky',{retries:3,wait:async()=>{}});
  assert.equal(recovered.status,'ready');assert.equal(recovered.response.attempt,2);
 });
 await t.test('stale national collection fails; LPG-only failure remains warning',async()=>{
  const stale=await check('/stale');assert.equal(stale.status,'collection_incomplete');assert.equal(stale.exitCode,1);
  const lpg=await check('/lpg');assert.equal(lpg.status,'lpg_warning');assert.equal(lpg.exitCode,0);
 });
});

test('network failure retries are bounded and cannot be mistaken for collection failure',async()=>{
 let calls=0;
 const result=await verifyCollectionHealth({fetchImpl:async()=>{calls++;throw new TypeError('fetch failed');},wait:async()=>{}});
 assert.equal(calls,4);assert.equal(result.status,'verification_error');assert.equal(result.code,'NETWORK_ERROR');assert.equal(result.exitCode,2);
});

test('Actions annotations and CLI exit codes distinguish validation, collection and LPG',()=>{
 for(const [status,exitCode,channel] of [['verification_error',2,'error'],['collection_incomplete',1,'error'],['lpg_warning',0,'warn'],['ready',0,null]]){
  const messages={log:[],warn:[],error:[]};
  const logger=Object.fromEntries(Object.keys(messages).map(key=>[key,value=>messages[key].push(value)]));
  assert.equal(reportCollectionHealth({status,exitCode,message:'first\n::warning::second%'},logger),exitCode);
  assert.equal(messages.log.length,1);
  assert.equal(messages.error.length,channel==='error'?1:0);assert.equal(messages.warn.length,channel==='warn'?1:0);
  if(channel)assert.match(messages[channel][0],/first%0A::warning::second%25/);
 }
});

test('Pages job invokes the tested verifier and retains deployment/PR separation',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 const health=workflow.split('\n  collection-health:\n')[1];
 assert.match(health,/if: github.event_name != 'pull_request'/);assert.match(health,/needs: deploy/);
 assert.match(health,/actions\/checkout@v7/);assert.match(health,/node-version: '24'/);
 assert.match(health,/run: node scripts\/verify-collection-health\.mjs/);
 assert.doesNotMatch(health,/continue-on-error|collect:nationwide|npm install/);
 assert.doesNotMatch(workflow,/softm\.github\.io\/juyuhannun\/(?:data\/nationwide\/manifest\.json|data-status\.html)/);
});
