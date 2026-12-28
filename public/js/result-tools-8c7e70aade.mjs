// Opt-in toolbar. Reuse service-owned collections and detail actions.
export function mountResultTools(host,{compare,views,onView}={}) {
  const doc=host.ownerDocument;
  const bar=doc.createElement('div');
  bar.className='hn-result-tools';
  if(views?.length && onView){
    const select=doc.createElement('select');
    select.setAttribute('aria-label','목록 보기 방식');
    for(const [value,label] of views){
      const option=doc.createElement('option');
      option.value=value;
      option.textContent=label;
      select.append(option);
    }
    select.onchange=()=>onView(select.value);
    bar.append(select);
  }
  const open=doc.createElement('button');
  open.type='button';
  if(compare){open.onclick=compare;bar.append(open)}
  host.after(bar);
  return {sync(count){
    open.textContent='비교함 '+count+'곳 보기';
    open.disabled=!count;
  },destroy(){bar.remove()}};
}
