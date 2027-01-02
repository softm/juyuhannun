// Run after the host has injected runtime configuration and versioned its assets.
// Does not modify the root entry, manifest, crawler settings or service worker.
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

export async function buildEntityRoute(directory,color,site='https://preview.invalid/'){
  assert.match(color,/^#[0-9a-f]{6}$/i)
  const root=resolve(directory)
  const target=resolve(root,'new')
  const read=name=>readFile(new URL(name,import.meta.url))
  const lock=JSON.parse(await read('map.lock.json'))
  if(lock.cardFactsHash){
    const profile=createHash('sha256').update(await read('card-facts.mjs')).digest('hex')
    assert.equal(profile,lock.cardFactsHash,'Rebuild the service card facts bundle')
  }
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
  const pages=await buildEntityPages(root,site)
  const preview=previewPage(documentLinks(html,'index.html',site,pages),'../')
    .replace(/<html\b/i,'<html data-entity="./new/'+assets.mjs+'"')
    .replace('</head>','<link rel="stylesheet" href="./new/'+assets.css+'"><style>html[data-entity]{--entity-color:'+color+'}</style></head>')
  assert.ok(preview.includes('<base href="../">')&&preview.includes(assets.css))
  await writeFile(resolve(target,'index.html'),preview)
}


// Anchor paths and asset paths have different bases in the preview. Only
// rewrite documents we actually publish. Keep API, download and external URLs.
function documentLinks(html,file,site,pages){
  const root=new URL(site),source=new URL(file,root)
  const prefix='../'.repeat(file.split('/').length-1)+'new/'
  return html.replace(/(<a\b[^>]*?\s+href\s*=\s*)(["'])([^"']*)\2/gi,(tag,attr,q,raw)=>{
    if(!raw||/^\s*(?:javascript|mailto|tel|data):/i.test(raw))return tag
    let u
    try{u=new URL(raw,source)}catch{return tag}
    if(u.origin!==root.origin||u.username||u.password||!u.pathname.startsWith(root.pathname))return tag
    let path=u.pathname.slice(root.pathname.length)
    const filePath=path.endsWith('/')||!path?path+'index.html':path
    if(!pages.has(filePath)){
      try{if(!pages.has(decodeURI(filePath)))return tag}catch{return tag}
    }
    if(path==='index.html')path=''
    return attr+q+prefix+path+u.search+u.hash+q
  })
}
function previewPage(html,base){
  assert.match(html,/<head(\s[^>]*)?>/i)
  assert.doesNotMatch(html,/<base\b/i)
  return html.replace(/<meta\b[^>]*name=["']robots["'][^>]*>/gi,'')
    .replace(/<head(\s[^>]*)?>/i,'$&<base href="'+base+'"><meta name="robots" content="noindex,nofollow">')
}

// Some sites generate their regional directory after building the map.
export async function buildEntityPages(directory,site){
  const root=resolve(directory)
  const pages=new Set(['index.html'])
  async function collect(path){
    let entries
    try{entries=await readdir(resolve(root,path),{withFileTypes:true})}
    catch(e){if(e.code==='ENOENT')return;throw e}
    for(const entry of entries){
      const name=path+entry.name
      if(entry.isDirectory()&&(path||['region','guide'].includes(name)))await collect(name+'/')
      if(entry.isFile()&&/\.html$/.test(name)&&(path||/^(data-status|privacy|delete-account|energy|download)\.html$/.test(name)))pages.add(name)
    }
  }
  await collect('')
  for(const name of pages){
    if(name==='index.html')continue
    const target=resolve(root,'new',name)
    const html=await readFile(resolve(root,name),'utf8')
    const parts=name.split('/').slice(0,-1)
    const base='../'.repeat(parts.length+1)+(parts.length?parts.join('/')+'/':'')
    await mkdir(dirname(target),{recursive:true})
    const body=previewPage(documentLinks(html,name,site,pages),base)
    await writeFile(target,body)
  }
  return pages
}
