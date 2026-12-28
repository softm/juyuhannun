import assert from 'node:assert/strict';
import test from 'node:test';
import {fuelRegion,fuelProvince} from '../public/js/fuel-region.js';

test('published and historic province names share one filter',()=>{
  for(const name of ['광주광역시','전남광주통합특별시','전남광주시','전남광주','전라남도','광주','전남']){
    assert.equal(fuelProvince(name),'전남광주');
  }
  assert.deepEqual(fuelRegion('전남광주통합특별시 광산구 동곡로'),{province:'전남광주',district:'광산구'});
  assert.deepEqual(fuelRegion('전남광주통합특별시신안군 압해읍'),{province:'전남광주',district:'신안군'});
  assert.deepEqual(fuelRegion('경기 광주시 중앙로'),{province:'경기',district:'광주시'});
  assert.deepEqual(fuelRegion('충청북도청주시 상당구'),{province:'충북',district:'청주시 상당구'});
  assert.deepEqual(fuelRegion(''),{province:'',district:''});
});
