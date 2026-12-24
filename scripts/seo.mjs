import {createSite,groupRegions,esc,link} from './seo-library.mjs';
const base='https://juyuhannun.softm.net/';
const aliases={충청북도:'충북',충청남도:'충남',경상북도:'경북',경상남도:'경남',전라북도:'전북',전라남도:'전남'};
function normalize(s){
  const addr=String(s.roadAddress||s.address||'').trim();
  const [province,city]=addr.split(/\s+/);
  const area=aliases[province]||province.slice(0,2);
  if(!'서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ').includes(area)||!s.name||!s.id) return null;
  const params=new URLSearchParams({station:s.id});
  if(s.lat && s.lng) {params.set('slat',s.lat);params.set('slng',s.lng);}
  return {area,city:area!=='세종'&&/^[가-힣]{1,10}[시군구]$/.test(city)?city:null,addr,name:s.name,url:base+'?'+params};
}
export async function buildSeo(out,snapshot){
  const rows=snapshot.stations.map(normalize).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  if(snapshot.stations.length>1000 && rows.length<snapshot.stations.length*0.8) throw Error('Check station address coverage');
  const source='https://www.opinet.co.kr/';
  const summary='한국석유공사 오피넷 자료로 지역별 주유소 위치와 유종별 가격 기준시각을 확인하세요.';
  const site=createSite({out,base,name:'주유한눈',icon:'assets/icon.svg',
    existing:['','energy.html','data-status.html','download.html','privacy.html','delete-account.html'],
    footer:link(source,'한국석유공사 오피넷')+' · '+link(base+'data-status.html','자료 현황')+' · '+link(base+'guide/','가격 비교 FAQ')});
  const places=groupRegions(rows,r=>r.area);
  const root=['region/','지역별 주유소'];
  const route=key=>'region/'+key+'/';
  await site.page(...root,summary,site.list(places.map(([key,list])=>[route(key),`${key} 주유소 ${list.length}곳`]))+link(base,'지도에서 검색'));
  async function page(key,items,children,parents){
    const sample=items.slice(0,30);
    const title=key.replace('/',' ')+' 주유소';
    const desc=`${title} ${items.length}곳의 오피넷 자료를 바탕으로 위치와 주소를 안내합니다. 유종별 가격과 기준시각은 지도에서 확인하세요.`;
    const date=snapshot.coverage?.priceDate;
    const body=(date?`<p>가격 기준일 ${esc(date)}</p>`:'')+(children.length?'<h2>시·군·구별 찾기</h2>'+site.list(children):'')+
      `<h2>이름순 주유소 ${sample.length}곳</h2><ul>`+sample.map(s=>`<li>${link(s.url,s.name)}<br>${esc(s.addr)}</li>`).join('')+'</ul>'+link(base,'전체 지도 열기');
    await site.page(route(key),title,desc,body,parents,[{'@type':'ItemList',itemListElement:sample.map(({name,url},i)=>({'@type':'ListItem',position:i+1,name,url}))}]);
  }
  for(const [area,items] of places){
    const cities=groupRegions(items,r=>r.city);
    await page(area,items,cities.map(([city,list])=>[route(area+'/'+city),`${city} ${list.length}곳`]),[root]);
    for(const [city,list] of cities) await page(area+'/'+city,list,[],[root,[route(area),area+' 주유소']]);
  }
  await site.faqPage({route:'guide/',title:'주유소 가격 비교 FAQ',description:'가격 기준일과 수집 시각의 차이, 이동 비용과 실제 결제 가격을 확인하는 방법입니다.',intro:site.list([root]),entries:[
    ['가격 기준일과 수집 시각은 어떻게 다른가요?','기준일은 오피넷 일일 가격 자료가 가리키는 날짜입니다. 수집 시각은 주유한눈이 자료를 가져온 때이므로 두 시점이 다를 수 있습니다.'],
    ['멀리 있는 저렴한 주유소가 더 유리한가요?','리터당 가격 차이에 주유할 양을 곱한 금액과 추가 왕복 거리에서 발생하는 연료비·통행료를 비교하세요.'],
    ['표시 가격과 결제 가격이 다를 수 있나요?','같은 유종인지 확인하고 가격 보고 이후 변경이나 카드 할인 여부를 현장에서 확인하세요.']
  ]});
  console.log('SEO',await site.finish({summary,links:[['','주유소 지도'],root,['guide/','가격 비교 FAQ'],[source,'오피넷']],note:'지역 페이지는 빌드 시점의 자료이며 실시간 가격을 보장하지 않습니다.'}));
}
