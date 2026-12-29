// Rectangles are in viewport CSS pixels. Only the connected component of the
// pressed marker participates, including chains of overlapping targets.
export function overlappingMarkerKeys(pins, key) {
  const seed = pins.find(pin => pin.key === key)
  if (!seed) return []
  const group = new Set([seed])
  for (const a of group) {
    for (const b of pins) {
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) group.add(b)
    }
  }
  return Array.from(group, pin => pin.key)
}

const styles = `
dialog[data-hn-picker] {
  position:fixed;inset:0;margin:auto;width:min(390px,calc(100vw - 24px));height:fit-content;
  max-width:100%;max-height:85vh;max-height:85dvh;box-sizing:border-box;padding:0;
  border:0;border-radius:18px;background:#fff;color:#172c42;overflow:hidden;
  box-shadow:0 12px 50px #10263942;font:15px/1.4 system-ui,sans-serif;text-align:left
}
dialog[data-hn-picker][open]{display:flex;flex-direction:column}
dialog[data-hn-picker]::backdrop{background:#10263966}
dialog[data-hn-picker] header{position:static;display:flex;flex:none;align-items:center;justify-content:space-between;
  padding:8px 12px 8px 18px;background:white;color:inherit;font:bold 17px/1.4 system-ui,sans-serif}
dialog[data-hn-picker] section{margin:0;padding:0 10px 10px;overflow:auto;overscroll-behavior:contain;min-height:0}
dialog[data-hn-picker] button{display:flex;align-items:center;min-height:46px;width:auto;height:auto;gap:12px;
  padding:8px 10px;margin:0;border:0;border-radius:10px;color:#075d54;background:white;
  font:600 15px/1.45 system-ui,sans-serif;cursor:pointer;text-align:left;white-space:normal}
dialog[data-hn-picker] section button{width:100%;min-height:58px;color:#162c42}
dialog[data-hn-picker] button:is(:hover,:focus-visible){background:#eaf6f3}
dialog[data-hn-picker] button:focus-visible{outline:2px solid #08785b;outline-offset:-2px}
dialog[data-hn-picker] b{flex:none;padding:5px 8px;border-radius:9px;background:#075d54;color:white;font-size:13px}
dialog[data-hn-picker] span{min-width:0;overflow-wrap:anywhere}
dialog[data-hn-picker] small{display:block;color:#506778;font-size:13px;font-weight:400;margin-top:3px}
`

// opt-in, one instance per map. Never reparent a map icon or synthesize SDK clicks.
export function createMarkerPicker(host, {keyOf = el => el.dataset.hnKey, choices, select}) {
  let dialog
  function close() {
    if (!dialog) return
    dialog.close()
    dialog.remove()
    dialog = null
  }
  function candidates(key) {
    const pins = []
    const seen = new Set()
    for (const node of host.querySelectorAll('[data-hn-rank]')) {
      const rank = Number(node.dataset.hnRank)
      if (!Number.isInteger(rank) || rank < 1 || rank > 5) continue
      const id = keyOf(node)
      if (id == null || seen.has(id)) continue
      const r = node.getBoundingClientRect()
      if (!(r.width > 0 && r.height > 0)) continue
      seen.add(id)
      // Measure the fixed target, never the animated child. Include the raised
      // badge and at least a 44 px touch area, independently of zoom and DPR.
      const dx = Math.max(0, (44-r.width)/2), dy = Math.max(0, (44-r.height)/2)
      pins.push({key:id,rank,left:r.left-dx-10,right:r.right+dx,top:r.top-dy-16,bottom:r.bottom+dy})
    }
    const connected = new Set(overlappingMarkerKeys(pins, key))
    const rows = []
    for (const pin of pins) {
      if (!connected.has(pin.key)) continue
      for (const item of choices(pin.key, pin.rank) ?? []) {
        if (item.id == null) continue
        const rank = item.rank === undefined ? pin.rank : item.rank
        rows.push({...item, key:pin.key, rank})
      }
    }
    return rows.sort((a,b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
  }
  function open(key) {
    if (dialog?.open) return true
    if (!host?.ownerDocument || !host.querySelectorAll) return false
    const list = candidates(key)
    if (list.length < 2) return false
    const doc = host.ownerDocument
    const make = (tag, text) => {
      const el = doc.createElement(tag)
      if (text != null) el.textContent = text
      return el
    }
    const panel = make('dialog')
    if (typeof panel.showModal !== 'function') return false
    panel.dataset.hnPicker = ''
    panel.setAttribute('aria-label','겹친 장소 선택')
    const header = make('header','겹친 장소 선택 · '+list.length+'곳')
    const dismiss = make('button','닫기')
    dismiss.type = 'button'
    dismiss.onclick = close
    header.append(dismiss)
    const body = make('section')
    for (const item of list) {
      const button = make('button')
      button.type = 'button'
      const title = make('span',item.name || String(item.id))
      if (item.detail) title.append(make('small', item.detail))
      button.append(make('b',item.rank == null ? '같은 위치' : item.rank+'위'),title)
      button.onclick = () => {
        if (dialog !== panel) return
        const current = candidates(key).find(row => row.key === item.key && row.id === item.id && row.rank === item.rank)
        close()
        if (current) select(current.id, current.key)
      }
      body.append(button)
    }
    panel.append(make('style',styles),header,body)
    panel.addEventListener('keydown',e => e.stopPropagation())
    panel.addEventListener('cancel',e => {e.preventDefault();close()})
    panel.addEventListener('click',e => {if (e.target === panel) close()})
    panel.addEventListener('close',() => {if (dialog === panel) close()},{once:true})
    doc.body.append(panel)
    dialog = panel
    panel.showModal()
    return true
  }
  return {open,close}
}
