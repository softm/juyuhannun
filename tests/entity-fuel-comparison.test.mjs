import assert from 'node:assert/strict'
import test from 'node:test'
import {fuelComparisonStore} from '../public/js/entity-profile.js'

test('reload preserves comparison order, individual removal and an empty list independently of favorites',()=>{
  const favorites={version:2,items:[{id:'A0005103'}]}
  const data=new Map([['juyu:favorites:v2',favorites]])
  const open=()=>fuelComparisonStore((key,empty)=>data.get(key)??empty,(key,value)=>data.set(key,value))
  let store=open()
  assert.equal(store.ids.size,0)
  for(const id of ['A0005103','A0000123','A0005103'])store.ids.add(id)
  store.persist()
  store=open()
  assert.deepEqual([...store.ids],['A0005103','A0000123'])
  store.ids.delete('A0005103')
  store.persist()
  assert.deepEqual([...open().ids],['A0000123'])
  store.ids.clear()
  store.persist()
  assert.deepEqual([...open().ids],[])
  assert.equal(data.get('juyu:favorites:v2'),favorites)
  assert.deepEqual([...data.keys()],['juyu:favorites:v2','juyu:new:compared:v1'])
})

test('loading invalid local values neither fabricates rows nor overwrites storage',()=>{
  const open=value=>fuelComparisonStore(()=>value,()=>assert.fail('unexpected write on load'))
  for(const value of [false,'bad',42,{id:'A'}])assert.equal(open(value).ids.size,0)
  assert.deepEqual([...open([null,{},1,'','<bad>','a'.repeat(51),'A0005103']).ids],['A0005103'])
})
