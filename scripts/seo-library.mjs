import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// @softm/hannun-seo-geo v1.0.0. CI checks out this commit outside the web root.
const commit = '6b5299c6a51e825acd0cfc103ba07c3ff0dc574a';
const modulePath = new URL('../.seo-geo/index.mjs', import.meta.url);
const source = await readFile(modulePath).catch(async error => {
  if (error.code !== 'ENOENT') throw error;
  const response = await fetch('https://raw.githubusercontent.com/softm/hannun-seo-geo/'+commit+'/index.mjs', {signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw Error('SEO module HTTP '+response.status);
  return Buffer.from(await response.arrayBuffer());
});
if (createHash('sha256').update(source).digest('hex') !== 'c68a790dba07f596f3772e69da137ba3f22f3b7a47d411d450c5cfc2f20be28b') throw Error('Unexpected SEO module checksum');
export const {createSite,groupRegions,esc,link,schema} = await import('data:text/javascript;base64,'+source.toString('base64'));
