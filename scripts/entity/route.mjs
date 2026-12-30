// Run after the host has injected runtime configuration and versioned its assets.
// Does not modify the root entry, manifest, crawler settings or service worker.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

export async function buildEntityRoute(directory,color){
  assert.match(color,/^#[0-9a-f]{6}$/i)
  const root=resolve(directory)
  const target=resolve(root,'new')
  const read=name=>readFile(new URL(name,import.meta.url))
  const lock=JSON.parse(await read('map.lock.json'))
  const assets={}
  await mkdir(target,{recursive:true})
  for(const ext of ['css','mjs']){
    const name='entity.'+ext,bytes=await read(name)
    const hash=createHash('sha256').update(bytes).digest('hex')
    assert.equal(hash,lock.outputs[name],name)
    assets[ext]='entity-'+lock.version+'-'+hash.slice(0,12)+'.'+ext
    await writeFile(resolve(target,assets[ext]),bytes)
  }
  const html=await readFile(resolve(root,'index.html'),'utf8')
  assert.match(html,/<html\b/i)
  assert.doesNotMatch(html,/<base\b/i)
  const preview=html.replace(/<meta\b[^>]*name=["']robots["'][^>]*>/gi,'')
    .replace(/<html\b/i,'<html data-entity="./new/'+assets.mjs+'"')
    .replace(/<head(\s[^>]*)?>/i,'$&<base href="../"><meta name="robots" content="noindex,nofollow">')
    .replace('</head>','<link rel="stylesheet" href="./new/'+assets.css+'"><style>html[data-entity]{--entity-color:'+color+'}</style></head>')
  assert.ok(preview.includes('<base href="../">')&&preview.includes(assets.css))
  await writeFile(resolve(target,'index.html'),preview)
}
