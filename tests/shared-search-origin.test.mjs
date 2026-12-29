import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {writeSearchArea} from '../public/js/discovery-rail-b426bf4149.mjs';

test('list and map links use the origin used for distance order, not the sheet camera offset',()=>{
 const src=readFileSync(new URL('../public/js/app.js',import.meta.url),'utf8');
 const share=src.slice(src.indexOf('function shareFuelMap(){')).split('\n}')[0]+'\n}';
 const state={mapReady:true,view:'nearby',center:{lat:37.5665,lng:126.978},driving:{active:false},fuel:'B027',sort:'distance',brand:[],priceLevels:[],bounds:{south:37.1,north:38.1,west:126.7,east:127.3}};
 let mode='list-sheet',params;
 const probe=runInNewContext('('+share+')',{URL,state,location:new URL('https://example.org/?private=secret'),map:{getCenter:()=>({lat:37.367974,lng:126.966248}),map:{getZoom:()=>10}},
  province:'서울',district:'',document:{},$:id=>({dataset:{fuelView:'cards'},getAttribute:()=>null}),writeSearchArea,mobileMapView:{getMode:()=>mode},openLinkActions:(_,link)=>{params=new URL(link.url).searchParams}});
 probe();
 assert.equal(params.get('mapLat'),'37.5665');assert.equal(params.get('mapLng'),'126.978');
 assert.equal(params.get('mode'),'list');assert.equal(params.get('province'),'서울');assert.equal(params.get('sort'),'distance');
 assert.ok(params.has('area'));assert.ok(!params.has('private'));
 mode='default';state.center={lat:37.49,lng:126.99};probe();
 assert.equal(params.get('mapLat'),'37.49');assert.ok(!params.has('mode'));
 state.driving.active=true;probe();assert.equal(params.get('mapLat'),'37.367974');assert.ok(!params.has('area'));
});
