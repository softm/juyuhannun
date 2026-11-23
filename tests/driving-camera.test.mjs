import test from 'node:test';
import assert from 'node:assert/strict';
import {MapController} from '../public/js/map.js';

function cameraHarness(t, provider = 'naver') {
  let center = {lat:37.41,lng:126.91}, zoom = 15, size = {width:393,height:851};
  let nextFrame = 0;
  const frames = new Map(), calls = {markers:0,viewport:0,stops:0};
  t.mock.method(globalThis, 'setTimeout', () => 0);
  t.mock.method(globalThis, 'clearTimeout', () => {});
  const globals = {requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,naver:globalThis.naver};
  t.after(() => Object.assign(globalThis,globals));
  globalThis.requestAnimationFrame = fn => {frames.set(++nextFrame,fn);return nextFrame;};
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  globalThis.naver = {maps:{Size:class {constructor(width,height){Object.assign(this,{width,height});}}}};
  const controller = Object.create(MapController.prototype);
  Object.assign(controller, {
    provider, ready:true, _destroyed:false, _navigationRevision:0,
    _driveWatchId:1, _driveMotion:{phase:'active'}, _drivePoint:{lat:37.42651,lng:126.88121},
    _driveHeading:0, _driveSpeed:8, _driveZoomMode:'manual', _driveManualZoom:15,
    canvas:{clientWidth:393,clientHeight:851,getBoundingClientRect:()=>({width:558,height:1208})},
    getCenter:()=>({...center}), getBounds:()=>({south:center.lat-.01,north:center.lat+.01,west:center.lng-.01,east:center.lng+.01}),
    _naverPoint:point=>({...point}),
    _scheduleMarkers:()=>calls.markers++, _scheduleViewportChange:()=>calls.viewport++,
    map:{
      getZoom:()=>zoom, setZoom:value=>{zoom=value;},
      setCenter:point=>{center={...point};}, panTo:point=>{center={...point};},
      setView:([lat,lng],value)=>{center={lat,lng};zoom=value;},
      setSize:value=>{size=value;}, invalidateSize:()=>{}, stop:()=>calls.stops++,
    },
  });
  return {controller,calls,center:()=>({...center}),zoom:()=>zoom,size:()=>size,
    moveCamera:point=>{center={...point};},
    flush:()=>{const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());}};
}

for (const provider of ['naver','leaflet']) {
  for (const phase of ['active','paused']) {
    test(`${provider}: closing details restores ${phase} driving from the latest GPS without another fix`, t => {
      const h=cameraHarness(t,provider), c=h.controller;
      c._driveMotion.phase=phase;
      // The vehicle has moved while the station was open; never restore its old camera.
      c._drivePoint={lat:37.43,lng:126.88};c._driveHeading=90;
      assert.equal(c.recenterDriving(),true);
      assert.ok(Math.abs(h.center().lat-c._drivePoint.lat)<.00001);
      assert.ok(h.center().lng>c._drivePoint.lng,'keep the forward-looking driving camera');
      assert.equal(h.zoom(),15,'preserve manual zoom');
      assert.deepEqual(c._queryCenter,h.center());
      assert.equal(c._navigationRevision,1);
      assert.equal(h.calls.stops,1,'cancel a station pan still in flight');
      assert.ok(h.calls.markers&&h.calls.viewport);
    });
  }

  test(`${provider}: a queued sheet resize cannot restore the selected station after recentering`, t => {
    const h=cameraHarness(t,provider), c=h.controller;
    c.resize();
    c.recenterDriving();const restored=h.center();
    h.flush();
    assert.deepEqual(h.center(),restored);
    assert.equal(h.zoom(),15);
    if(provider==='naver')assert.deepEqual({...h.size()},{width:393,height:851},'ignore the scaled CSS bounding rectangle');
  });

  test(`${provider}: unknown heading centers on GPS and automatic zoom still follows speed`, t => {
    const h=cameraHarness(t,provider), c=h.controller;
    c._driveHeading=null;c._driveZoomMode='auto';c._driveSpeed=15;
    c.recenterDriving();
    assert.deepEqual(h.center(),c._drivePoint);
    assert.equal(h.zoom(),13);
  });
}

test('a delayed close never restarts stopped/candidate driving or uses an invalid GPS point', t => {
  const h=cameraHarness(t), c=h.controller, original=h.center();
  for(const phase of ['off','candidate']){
    c._driveMotion.phase=phase;
    assert.equal(c.recenterDriving(),false);
  }
  c._driveMotion.phase='active';c._driveWatchId=null;
  assert.equal(c.recenterDriving(),false);
  c._driveWatchId=1;c._drivePoint={lat:NaN,lng:127};
  assert.equal(c.recenterDriving(),false);
  c._drivePoint={lat:37.5,lng:127};c._destroyed=true;
  assert.equal(c.recenterDriving(),false);
  assert.deepEqual(h.center(),original);
  assert.equal(h.calls.markers,0);
});
