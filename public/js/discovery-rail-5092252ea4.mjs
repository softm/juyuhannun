export function districtName(address){
  const words=String(address??'').normalize('NFKC').trim().split(/\s+/)
  const i=words.findIndex((w,i)=>i<2&&w!=='대구'&&/^[가-힣]+[시군구]$/.test(w)&&!/(광역시|특별시|자치시)$/.test(w))
  if(i<0)return ''
  return words[i].endsWith('시')&&/^[가-힣]+구$/.test(words[i+1])?words[i]+' '+words[i+1]:words[i]
}

// A public query rectangle is independent of the receiver's screen dimensions.
export function readSearchArea(value) {
  if(typeof value!=='string'||value.length>100)return null;
  const parts=value.split(',');
  if(parts.length!==4||parts.some(x=>!/^\d{1,3}(?:\.\d+)?$/.test(x)))return null;
  const [south,west,north,east]=parts.map(Number);
  if(south<0||south>=north||north>90||west<0||west>=east||east>180)return null;
  return {south,west,north,east};
}
export function writeSearchArea(params,area) {
  const value=['south','west','north','east'].map(k=>area?.[k]).join(',');
  if(readSearchArea(value))params.set('area',value);
  else params.delete('area');
}

export function mountDiscoveryRail(ui,{region,district,sort,input,reset,share,total,submit}) {
  const root=ui.root,doc=root.ownerDocument,win=doc.defaultView;
  const dialog=doc.querySelector('dialog.service-filters');
  const sidebar=root.querySelector('.hn-sidebar-controls'),form=root.querySelector('.hn-search');
  const tools=root.querySelector('.hn-tools'),count=tools?.querySelector('.hn-count');
  if(!dialog||!sidebar||!form||!count||!region||!input||!sort)return;
  const scope=new win.AbortController(),options={signal:scope.signal};
  const element=(tag,cls,label)=>{
    const n=doc.createElement(tag);n.className=cls;
    if(label)n.setAttribute('aria-label',label);
    return n;
  };
  const row=element('div','hn-discovery-region');
  const query=element('input','hn-discovery-query','검색어');
  query.type='search';query.placeholder=input.placeholder||'이름 또는 주소 검색';
  const mirrors=[];
  const mirror=(source,label)=>{
    const select=element('select','hn-discovery-select',label);
    select.addEventListener('change',()=>{
      source.value=select.value;source.dispatchEvent(new win.Event('change',{bubbles:true}));
    },options);
    let previous;
    mirrors.push(()=>{
      const html=source.innerHTML;
      if(previous!==html){select.replaceChildren(...Array.from(source.options,o=>o.cloneNode(true)));previous=html}
      select.value=source.value;select.disabled=source.disabled;
    });
    return select;
  };
  const originals=[];
  for(const [source,label] of [[region,'시도·검색 범위'],[district,'시군구']]){
    if(!source)continue;
    row.append(mirror(source,label));
    const field=source.closest('label')||source;
    field.classList.add('hn-rail-original');originals.push(field);
  }
  const shareButton=element('button','hn-discovery-share','현재 지도 공유');
  shareButton.type='button';shareButton.textContent='공유';
  shareButton.addEventListener('click',share,options);
  const sortSelect=mirror(sort,'결과 정렬');
  count.after(shareButton,sortSelect);
  const done=dialog.querySelector(':scope > button:last-child');
  const clear=element('button','hn-discovery-reset','검색 조건 초기화');
  clear.type='button';clear.textContent='초기화';
  clear.addEventListener('click',()=>{dirty=false;query.value='';input.value='';reset()},options);
  row.append(clear);
  const media=win.matchMedia('(max-width:1000px)');
  function sync(){
    for(const update of mirrors)update();
    if(total && total!==count)shareButton.title=total.textContent.trim()+' · 현재 지도 공유';
    if(doc.activeElement!==query&&!dirty)query.value=input.value;
  }
  let dirty=false;
  function layout(){
    if(dialog.open||media.matches){
      if(row.parentNode!==dialog)dialog.querySelector(':scope > strong').after(row,query);
    }else{
      if(row.parentNode!==sidebar)sidebar.prepend(row);
      query.remove();
    }
    if(!dialog.open){dirty=false;query.value=input.value}
    sync();
  }
  function apply(){
    if(dirty&&query.value!==input.value){input.value=query.value;submit()}
    dirty=false;
  }
  query.addEventListener('input',()=>{dirty=true},options);
  query.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();done.click()}},options);
  done.addEventListener('click',apply,options);
  done.textContent='조회';
  dialog.classList.add('hn-discovery-dialog');
  root.classList.add('hn-discovery-enabled');
  const observer=new win.MutationObserver(layout);
  observer.observe(dialog,{attributes:true,attributeFilter:['open']});
  for(const node of [region,district,sort,total].filter(Boolean)){
    observer.observe(node,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled']});
    node.addEventListener('change',sync,options);
  }
  media.addEventListener('change',layout,options);
  layout();
  return {sync,destroy(){
    scope.abort();observer.disconnect();
    for(const field of originals)field.classList.remove('hn-rail-original');
    for(const node of [row,query,shareButton,sortSelect])node.remove();
    dialog.classList.remove('hn-discovery-dialog');root.classList.remove('hn-discovery-enabled');
  }};
}

// The service supplies already loaded province records. Never synthesize districts.
export function districtFilter(field,initial=''){
  let current=initial,signature;
  const cache=new WeakMap();
  function name(row){
    if(!cache.has(row))cache.set(row,districtName(row.address));
    return cache.get(row);
  }
  return {
    get value(){return current},
    set(value){field.value=current=value},
    update(rows,ready){
      if(!ready)return;
      const values=[...new Set(rows.map(name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
      const key=JSON.stringify(values);
      if(!values.includes(current))current='';
      if(key!==signature){
        const option=(label,value)=>{const o=field.ownerDocument.createElement('option');o.value=value;o.textContent=label;return o};
        field.replaceChildren(option('전체 시군구',''),...values.map(value=>option(value,value)));
        field.disabled=!values.length;
        signature=key;
      }
      field.value=current;
    },
    select(rows){return current?rows.filter(row=>name(row)===current):rows}
  };
}
