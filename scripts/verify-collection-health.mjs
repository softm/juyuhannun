import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

export const MANIFEST_URL='https://juyuhannun.softm.net/data/nationwide/manifest.json';
const object=value=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);

export function manifestUrl({runId,runAttempt}={}){
 const url=new URL(MANIFEST_URL);
 if(runId)url.searchParams.set('run',runId);
 if(runAttempt)url.searchParams.set('attempt',runAttempt);
 return url.href;
}

// Preserve the former pages.yml policy exactly. Do not refresh timestamps,
// recalculate source dates, or treat a deployment as a successful collection.
export function evaluateCollectionHealth(manifest){
 const c=manifest.collection;
 if(!c?.eligible||!c?.expectedDateAvailable||c?.lastDownloadStatus==='error'){
  return {status:'collection_incomplete',exitCode:1,message:'사이트 배포와 별개로 전국 최신 가격 수집이 미완료입니다. 기준일='+manifest.priceDate};
 }
 if(manifest.lpg?.status!=='ready'){
  return {status:'lpg_warning',exitCode:0,message:'휘발유·경유 최신 자료는 게시됐지만 LPG 전국 자료 수집은 실패했습니다. 기존/지역 LPG 자료를 유지하고 다음 시간별 실행에서 재시도합니다.'};
 }
 return {status:'ready',exitCode:0,message:'전국 가격 자료가 기존 최신성 판정 조건을 통과했습니다.'};
}

export async function verifyCollectionHealth({url=MANIFEST_URL,fetchImpl=fetch,retries=3,timeoutMs=15000,retryDelayMs=1000,wait=sleep}={}){
 for(let attempt=1;attempt<=retries+1;attempt++){
  const responseInfo={requestedUrl:String(url),finalUrl:null,httpStatus:null,contentType:null,attempt};
  let retryable=false,code='NETWORK_ERROR';
  try{
   const response=await fetchImpl(url,{redirect:'follow',headers:{Accept:'application/json'},signal:AbortSignal.timeout(timeoutMs)});
   Object.assign(responseInfo,{finalUrl:response.url,httpStatus:response.status,contentType:response.headers.get('content-type')});
   if(!response.ok){
    code='HTTP_ERROR';
    retryable=[408,429].includes(response.status)||response.status>=500;
    await response.body?.cancel();
    throw new Error(code);
   }
   if(!/^application\/(?:[\w.+-]+\+)?json(?:\s*;|\s*$)/i.test(responseInfo.contentType??'')){
    code='CONTENT_TYPE_ERROR';
    await response.body?.cancel();
    throw new Error(code);
   }
   const body=await response.text();
   code='INVALID_JSON';
   const manifest=JSON.parse(body);
   code='INVALID_MANIFEST';
   if(!object(manifest))throw new Error(code);
   return {...evaluateCollectionHealth(manifest),response:responseInfo,priceDate:manifest.priceDate??null,
    fetchedAt:manifest.fetchedAt??null,collection:manifest.collection??null,lpgStatus:manifest.lpg?.status??null};
  }catch(error){
   if(error.name==='TimeoutError'||error.name==='AbortError'){code='TIMEOUT';retryable=true;}
   else if(code==='NETWORK_ERROR')retryable=true;
   if(retryable&&attempt<=retries){await wait(retryDelayMs*2**(attempt-1));continue;}
   return {status:'verification_error',exitCode:2,code,response:responseInfo,
    message:'배포된 manifest 응답 검증에 실패했습니다. 유가 수집 성공·실패는 판정하지 못했습니다.'};
  }
 }
}

export function reportCollectionHealth(result,logger=console){
 logger.log(JSON.stringify(result));
 const escape=value=>String(value).replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A');
 if(result.exitCode!==0)logger.error(`::error::${escape(result.message)}`);
 else if(result.status==='lpg_warning')logger.warn(`::warning::${escape(result.message)}`);
 return result.exitCode;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const url=manifestUrl({runId:process.env.GITHUB_RUN_ID,runAttempt:process.env.GITHUB_RUN_ATTEMPT});
 process.exitCode=reportCollectionHealth(await verifyCollectionHealth({url}));
}
