import {FUEL_TYPES,BRANDS,distanceMeters,getFuelPrice,freshness,formatTime,money,stationNavigationURL} from './core.js'

// Only /new/ loads this module. Keep device comparisons out of account favorites.
const comparisonKey='juyu:new:compared:v1'
export function fuelComparisonStore(read,save){
  const saved=read(comparisonKey,[])
  const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,50}$/.test(id)
  const ids=new Set(Array.isArray(saved)?saved.filter(valid):[])
  return {ids,persist:()=>save(comparisonKey,[...ids].filter(valid))}
}

export function basisDate(p){
  if(!p)return null
  if(['daily_current_file','daily_price_file'].includes(p.priceTimeStatus))
    return p.sourceDate?.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')
  if(!Number.isFinite(Date.parse(p.priceUpdatedAt)))return null
  return new Date(Date.parse(p.priceUpdatedAt)+9*3600000).toISOString().slice(0,10)
}
export function connect({mountEntityWorkspace,metric,badge,group,row,action,link},
  {$,state,mobileMapView,toggleFavorite,comparedIds,toggleFuelComparison,shareStation,stationHours,openRouteNavigation}){
  function describe(s,full){
    const fuel=FUEL_TYPES.find(f=>f.code===state.fuel).name
    const p=getFuelPrice(s,state.fuel),f=s.facilities||{}
    const current=p&&freshness(p.priceUpdatedAt,p.fetchedAt,Date.now(),p.priceTimeStatus,p.sourceDate)
    const d=distanceMeters(state.driving.active&&state.driving.point||state.center,s)
    const route=state.view==='route',verified=route&&s.detour?.verified===true
    const via=route&&$('detail-content').querySelector('[data-action="route-nav"]')
    const routeInfo=route?[s.routeRank&&'추천 '+s.routeRank+'위',
      Number.isFinite(s.progressMeters)&&'출발 후 '+(s.progressMeters/1000).toFixed(1)+'km',
      verified&&Number.isFinite(s.detour.durationSeconds)?'우회 +'+Math.ceil(s.detour.durationSeconds/60)+'분':'우회시간 미확인',
      Number.isFinite(s.proximityMeters)&&'경로에서 '+(s.proximityMeters/1000).toFixed(1)+'km',
      verified&&Number.isFinite(s.detour.distanceMeters)&&'+'+(s.detour.distanceMeters/1000).toFixed(1)+'km'].filter(Boolean).join(' · '):''
    const other=route?'':FUEL_TYPES.flatMap(t=>{
      if(t.code===state.fuel)return []
      const price=getFuelPrice(s,t.code)
      if(!price)return []
      const valid=freshness(price.priceUpdatedAt,price.fetchedAt,Date.now(),price.priceTimeStatus,price.sourceDate).eligible
      return [t.name+' '+money(price.price)+'원'+(valid?'':' (참고)')]
    }).join(' · ')
    const basic={title:s.name,subtitle:[s.roadAddress||s.address,routeInfo,other].filter(Boolean).join('\n'),address:s.roadAddress||s.address,category:BRANDS[s.brand]||s.brand||'주유소',
      selected:state.selected===s.id,favorite:state.favorites.has(s.id),compared:comparedIds.has(String(s.id)),
      metrics:[metric('price',fuel+' (원/L)',p&&money(p.price)+'원'),metric('distance','직선거리',
        Number.isFinite(d)?d<1000?Math.round(d)+'m':(d/1000).toFixed(1)+'km':null),metric('date','가격 기준일',basisDate(p))],
      badges:[badge(route&&s.routeFastest&&'우회 최소'),badge(route&&s.routeLowest&&'경로 최저가'),badge(p&&!current?.eligible&&'참고 가격','warning'),badge(f.self===true?'셀프':f.self===false?'일반 주유':null),
        badge(f.carWash&&'세차 가능'),badge(f.convenience&&'편의점'),badge(f.maintenance&&'정비 가능'),badge(BRANDS[s.brand])]}
    if(!full)return basic
    const prices=FUEL_TYPES.flatMap(t=>{
      const value=getFuelPrice(s,t.code)
      return value?[row(t.name,money(value.price)+'원/L · '+(basisDate(value)||'기준일 미확인'))]:[]
    })
    const facilities=[['셀프 주유',f.self],['세차',f.carWash],['정비',f.maintenance],['편의점',f.convenience]]
      .filter(([,v])=>typeof v==='boolean').map(([k,v])=>row(k,v?'있음':'없음'))
    const tel=String(s.phone||'').replace(/[^+0-9]/g,'')
    return {...basic,sections:[
      group('home','홈','주유소 정보',[row('상표',BRANDS[s.brand]||s.brand),row('운영시간',stationHours(s)),row('경유',routeInfo),row('전화',s.phone),row('가격 상태',current?.label),
        row('수집 시각',p&&formatTime(p.fetchedAt))],!current?.eligible?'참고 가격은 최저가 추천에서 제외됩니다.':'오피넷 · 현장 가격과 다를 수 있습니다.'),
      group('prices','유가','유종별 가격',prices),group('facilities','편의','편의시설',facilities)
    ],actions:[link('전화','phone','tel:'+tel),action('공유','share',()=>shareStation(s.id)),
      via?action('경유 길안내','directions',()=>openRouteNavigation(s.id),true):link('길찾기','directions',stationNavigationURL(s),true)]}
  }
  return mountEntityWorkspace({list:$('results'),dialog:$('detail-dialog'),primary:'.card-main',describe,
    change:(kind,s)=>kind==='favorite'?toggleFavorite(s.id):toggleFuelComparison(String(s.id)),
    close:()=>mobileMapView.isMobile()?mobileMapView.closeDetail():$('detail-dialog').close(),content:$('detail-content'),
    rowActions:[{selector:'[data-action="share"]',label:'공유'},{selector:'[data-action="route-nav"]',label:'경유 길안내'}],
    shortcuts:[
      {label:'주소 복사',selector:'[data-action="copy-address"]',icon:'copy',click:true},
      {label:'다른 주유소',selector:'[data-action="show-list"]',icon:'list',click:true},
      {label:'가격 상세',selector:'[data-detail-tab="detail"]',icon:'price',activate:true}
    ],more:'가격 상세 · 주소 복사 · 다른 주유소'})
}
