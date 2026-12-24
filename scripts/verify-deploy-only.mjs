import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile,lstat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dataFiles=['public/data/stations.json','public/data/averages.json','public/data/highway.json','public/data/comparisons.json'];
const ledgerFiles=['.cache/opinet-quota.json','.cache/ex-quota.json'];
const nationwide='public/data/nationwide';
const required=[...dataFiles,...ledgerFiles,...['manifest','latest','search'].map(name=>`${nationwide}/${name}.json`)];
const root=fileURLToPath(new URL('../',import.meta.url));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

export function validateCachePair(dataKey='',quotaKey=''){
 const data=dataKey.match(/^fuel-data-v3-(\d+-\d+)$/);
 const quota=quotaKey.match(/^fuel-quota-v2-(\d+-\d+)$/);
 if(!data||!quota||data[1]!==quota[1])throw new Error('Deploy-only requires matching restored production data and quota caches');
 return data[1];
}

async function listFiles(base,path){
 const info=await lstat(join(base,path));
 if(info.isFile())return [path];
 if(!info.isDirectory())throw new Error(`Unexpected non-regular production path: ${path}`);
 const result=[];
 for(const name of (await readdir(join(base,path))).sort())result.push(...await listFiles(base,`${path}/${name}`));
 return result;
}

export async function snapshotProduction(base){
 const files=[...dataFiles,...ledgerFiles,...await listFiles(base,nationwide)].sort();
 const hashes={};
 for(const path of files){
  if(!(await lstat(join(base,path))).isFile())throw new Error(`Unexpected non-regular production path: ${path}`);
  const bytes=await readFile(join(base,path));
  if(required.includes(path)){
   const value=JSON.parse(bytes);
   if(!value||typeof value!=='object'||Array.isArray(value))throw new Error(`Invalid production JSON: ${path}`);
   if(ledgerFiles.includes(path)&&(value.version!==1||!/^\d{4}-\d{2}-\d{2}$/.test(value.day)||!Number.isSafeInteger(value.used)||value.used<0))throw new Error(`Invalid production quota ledger: ${path}`);
   if(path===`${nationwide}/manifest.json`&&!value.priceDate)throw new Error('Missing nationwide price date');
   if([ `${nationwide}/latest.json`,`${nationwide}/search.json` ].includes(path)&&(!Array.isArray(value.stations)||!value.stations.length))throw new Error(`Empty nationwide stations: ${path}`);
  }
  hashes[path]=digest(bytes);
 }
 for(const path of required)if(!Object.hasOwn(hashes,path))throw new Error(`Missing production file: ${path}`);
 return hashes;
}

export async function verifyUnchanged(base,before){
 const after=await snapshotProduction(base);
 if(JSON.stringify(before)!==JSON.stringify(after))throw new Error('Production data or API ledger changed during deploy-only build');
 for(const [path,hash] of Object.entries(before)){
  if(!path.startsWith('public/'))continue;
  const published=join(base,'dist',path.slice('public/'.length));
  if(digest(await readFile(published))!==hash)throw new Error(`Published production file differs from restored cache: ${path}`);
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  if(!process.env.RUNNER_TEMP)throw new Error('RUNNER_TEMP is required');
  const snapshot=join(process.env.RUNNER_TEMP,'juyuhannun-deploy-only-snapshot.json');
  if(process.argv[2]==='snapshot'){
   const pair=validateCachePair(process.env.DATA_CACHE_KEY,process.env.QUOTA_CACHE_KEY);
   const hashes=await snapshotProduction(root);
   await writeFile(snapshot,JSON.stringify(hashes),{mode:0o600});
   console.log(`Deploy-only cache pair ${pair}: ${Object.keys(hashes).length} production files and ledgers recorded`);
  }else if(process.argv[2]==='verify'){
   const before=JSON.parse(await readFile(snapshot,'utf8'));
   await verifyUnchanged(root,before);
   console.log('Deploy-only verified: restored data, both API ledgers and published data are unchanged');
  }else throw new Error('Expected snapshot or verify');
 }catch(error){console.error(`Deploy-only guard failed: ${error.message}`);process.exitCode=1;}
}
