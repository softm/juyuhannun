const fixtureStation={
  id:'T01',name:'시험 주유소',address:'경기도 안양시',brand:'',
  facilities:{self:true,carWash:true,maintenance:true,convenience:true},
  prices:{B027:{price:1599,priceUpdatedAt:'2000-01-01T00:00:00Z',fetchedAt:'2000-01-01T00:00:00Z'}}
};
window.detailFixture={
  root:'#detail-content',scroller:()=>$('detail-content'),
  badge:'#detail-content [data-hn-badge="caution"]',target:'[data-detail-tab=detail]',
  expected:[['[data-hn-badge="caution"]','24시간 경과'],['.fuel-price-blue','가격 미제공']],
  async open(){
    state.fuel='B027';
    state.all=[fixtureStation];
    await selectStation(fixtureStation.id);
  },
  prepare(){document.querySelector(this.target).click();},
  refresh(){
    fixtureStation.prices.B027.price=1610;
    renderDetail();
    if($('detail-content').querySelector('[data-detail-panel=detail]').hidden)throw Error('lost detail tab');
  }
};
