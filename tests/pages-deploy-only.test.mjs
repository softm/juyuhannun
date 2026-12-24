import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {validateCachePair,snapshotProduction,verifyUnchanged} from '../scripts/verify-deploy-only.mjs';

const workflow=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
const step=name=>{
 const start=workflow.indexOf(`      - name: ${name}\n`);
 assert.notEqual(start,-1,name);
 return workflow.slice(start).split(/\n      - /)[0];
};
const condition=name=>step(name).match(/^        if: (.*)$/m)?.[1];
const collections=['Collect official prices or preserve explicit unavailable state','Collect regional averages and highway fuel data','Collect nationwide lowest-price comparison samples','Enrich missing station coordinates within the shared daily quota','Geocode business addresses missing coordinates'];
const nationwide=['Check nationwide source date and collect when due','Republish nationwide map with address geocodes'];
const cacheWrites=['Preserve failed CSV and page diagnostics','Save consumed quota even after collection failure','Preserve last collection result'];
const collect="(github.event_name == 'schedule' || github.event_name == 'workflow_dispatch')";
const general=collect+" && github.event.schedule != '47 * * * *' && github.event.schedule != '17 18 * * *'";

test('push never collects, republishes or saves caches; scheduled and manual policy is preserved',()=>{
 for(const name of collections)assert.equal(condition(name),general);
 for(const name of nationwide)assert.equal(condition(name),collect);
 for(const name of cacheWrites)assert.equal(condition(name),"always() && "+collect+(name===cacheWrites[2]?" && steps.restore_data.outcome == 'success'":""));
 assert.deepEqual([...workflow.matchAll(/- cron: '([^']+)'/g)].map(m=>m[1]),['17 18 * * *','17 0,7,10 * * *','47 * * * *']);
 assert.match(step(nationwide[0]),/NATIONWIDE_FORCE_REFRESH: .*github\.event_name == 'workflow_dispatch'/);
 for(const name of ['Restore last collected data','Restore shared daily call ledger','Verify actual map availability and price freshness','Upload website'])assert.equal(condition(name),"github.event_name != 'pull_request'");
 assert.equal(condition('Remove checkout fallbacks before deploy-only cache restore'),"github.event_name == 'push'");
 assert.ok(workflow.indexOf('name: Remove checkout fallbacks')<workflow.indexOf('name: Restore last collected data'));
 assert.equal(condition('Guard restored production data and quota for deploy-only push'),"github.event_name == 'push'");
 assert.equal(condition('Verify production data and quota unchanged before upload'),"github.event_name == 'push'");
 assert.match(step('Guard restored production data and quota for deploy-only push'),/restore_data\.outputs\.cache-matched-key/);
 assert.match(step('Guard restored production data and quota for deploy-only push'),/restore_quota\.outputs\.cache-matched-key/);
 assert.ok(workflow.indexOf('name: Guard restored production')<workflow.indexOf('name: Collect official'));
 assert.ok(workflow.indexOf('name: Build for project root')<workflow.indexOf('name: Verify production data and quota unchanged'));
 assert.ok(workflow.indexOf('name: Verify production data and quota unchanged')<workflow.indexOf('name: Upload website'));
 assert.match(workflow,/run: node scripts\/verify-collection-health\.mjs/);
});

test('only matched non-legacy production cache pairs may be deployed',()=>{
 assert.equal(validateCachePair('fuel-data-v3-123-1','fuel-quota-v2-123-1'),'123-1');
 for(const pair of [['','fuel-quota-v2-123-1'],['fuel-data-v3-123-1',''],['fuel-data-v3-123-1','fuel-quota-v2-123-2'],['fuel-data-v3-123-1','opinet-quota-v1-123-1']])assert.throws(()=>validateCachePair(...pair));
});

async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'deploy-only-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const write=async (path,value)=>{const full=join(root,path);await mkdir(dirname(full),{recursive:true});await writeFile(full,JSON.stringify(value));};
 for(const name of ['stations','averages','highway','comparisons'])await write(`public/data/${name}.json`,{status:'ready'});
 for(const name of ['opinet','ex'])await write(`.cache/${name}-quota.json`,{version:1,day:'2026-12-23',used:17});
 for(const name of ['latest','search'])await write(`public/data/nationwide/${name}.json`,{stations:[{id:'test'}]});
 await write('public/data/nationwide/manifest.json',{priceDate:'2026-12-23'});
 await write('public/data/nationwide/history/test.json',{historical:true});
 await cp(join(root,'public'),join(root,'dist'),{recursive:true});
 return {root,write};
}

test('preserves exact data, history and both ledgers while allowing new generated build assets',async t=>{
 const {root,write}=await fixture(t);
 const before=await snapshotProduction(root);
 await write('dist/data/status.json',{generated:true});
 await verifyUnchanged(root,before);
 assert.equal(Object.keys(before).length,10);
});

test('fails closed if a ledger is missing or malformed, or nationwide snapshot is empty',async t=>{
 const {root,write}=await fixture(t);
 await rm(join(root,'.cache/ex-quota.json'));
 await assert.rejects(snapshotProduction(root));
 await write('.cache/ex-quota.json',{version:1,day:'2026-12-23',used:-1});
 await assert.rejects(snapshotProduction(root),/Invalid production quota ledger/);
 await write('.cache/ex-quota.json',{version:1,day:'2026-12-23',used:17});
 await write('public/data/nationwide/search.json',{stations:[]});
 await assert.rejects(snapshotProduction(root),/Empty nationwide stations/);
});

test('fails closed on changed ledger, added history, or mismatched published data',async t=>{
 const {root,write}=await fixture(t);
 const before=await snapshotProduction(root);
 await write('.cache/opinet-quota.json',{version:1,day:'2026-12-23',used:18});
 await assert.rejects(verifyUnchanged(root,before),/changed during/);
 await write('.cache/opinet-quota.json',{version:1,day:'2026-12-23',used:17});
 await write('public/data/nationwide/history/new.json',{added:true});
 await assert.rejects(verifyUnchanged(root,before),/changed during/);
 await rm(join(root,'public/data/nationwide/history/new.json'));
 await write('dist/data/nationwide/manifest.json',{priceDate:'2026-12-22'});
 await assert.rejects(verifyUnchanged(root,before),/differs from restored cache/);
});
