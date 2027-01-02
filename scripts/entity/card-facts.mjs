// Reference prices retain the same exclusion reason as the underlying list.
export function cardFacts(station,host){
  const tags=host.querySelectorAll('.card-sub span')
  return [host.querySelector('.confidence')?.textContent??station.confidence?.label,
    tags[0]?.textContent,station.facilities?.self==null?tags[1]?.textContent:null]
}
