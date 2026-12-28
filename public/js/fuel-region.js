import {normalizeSearchText} from './core.js';
import {districtName} from './discovery-rail-b426bf4149.mjs';

const provinceKeys = new Set('서울 부산 대구 인천 전남광주 대전 울산 세종 경기 강원 충북 충남 전북 경북 경남 제주'.split(' '));
const aliases = new Map([
  ['전남광주통합특별시','전남광주'], ['전남광주시','전남광주'], ['전남','전남광주'], ['광주','전남광주'],
  ['전북도','전북'], ['인천시','인천'], ['제주도','제주']
]);

export function fuelProvince(first) {
  const normalized = normalizeSearchText(first);
  const key = aliases.get(normalized) || normalized;
  return provinceKeys.has(key) ? key : '';
}

export function fuelRegion(address) {
  // Normalize the index only. Keep the original address for display and navigation.
  const text = String(address || '').normalize('NFKC').trim()
    .replace(/^(전남광주통합특별시|충청북도)(?=[가-힣]+[시군구](?:\s|$))/, '$1 ')
    .replace(/^충청\s+천안시(?=\s|$)/, '충남 천안시')
    .replace(/^세\s+전의면(?=\s|$)/, '세종 전의면');
  const [first, ...rest] = text.split(/\s+/);
  const province = fuelProvince(first);
  if (province === '전남광주' && rest[0] === '나주') rest[0] = '나주시';
  return {province, district:districtName(province ? rest.join(' ') : text)};
}
