import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Grid2X2, LockKeyhole, Maximize2, Minus, Pencil, Plus, RotateCcw, Search, Undo2, Users, X } from 'lucide-react'
import type { Guest, Table } from './types'

type Props = { tables: Table[]; guests: Guest[]; assign: (guestId: string, tableId: string | null) => void; updateTable: (id: string, patch: Partial<Table>) => void; addTable: () => void; addMainTable: () => void; hasMainTable: boolean; onToast: (s: string) => void; onList: () => void }
type Point = { x: number; y: number }
const clamp = (n: number) => Math.max(.25, Math.min(2, n))
const isCustom = (t: Table) => t.locked ?? !(/^第\s*\d+\s*桌$/.test(t.name) || /^T\d+$/.test(t.name))

export default function Floorplan({ tables, guests, assign, updateTable, addTable, addMainTable, hasMainTable, onToast, onList }: Props) {
  const viewport = useRef<HTMLDivElement>(null), dragRef = useRef<{ id: string; x: number; y: number; ox: number; oy: number } | null>(null), panRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const [zoom, setZoom] = useState(1), [pan, setPan] = useState<Point>({ x: 0, y: 0 }), [grid, setGrid] = useState(true), [snap, setSnap] = useState(true), [drawer, setDrawer] = useState(true), [search, setSearch] = useState(''), [tag, setTag] = useState('全部標籤'), [undo, setUndo] = useState<{ guestId: string; tableId: string | null } | null>(null), [renumber, setRenumber] = useState(false)
  const [rule, setRule] = useState<'position'|'created'|'manual'>('position'), [prefix, setPrefix] = useState('第 '), [suffix, setSuffix] = useState(' 桌'), [start, setStart] = useState(1), [tolerance, setTolerance] = useState(60), [skipCustom, setSkipCustom] = useState(true), [manual, setManual] = useState<string[]>([])
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [editingTable, setEditingTable] = useState<string | null>(null), [tableName, setTableName] = useState('')
  const seated = guests.filter(g => !!g.tableId), unseated = guests.filter(g => !g.tableId), tags = [...new Set(guests.map(g => g.tag))]
  const filtered = unseated.filter(g => (!search || `${g.name} ${g.note}`.toLowerCase().includes(search.toLowerCase())) && (tag === '全部標籤' || g.tag === tag))
  const occupants = (id: string) => guests.filter(g => g.tableId === id)
  const count = (id: string) => occupants(id).reduce((n, g) => n + g.partySize, 0)
  const simplified = tables.length > 100 && zoom < .5
  const changeAssign = (guest: Guest, tableId: string | null) => { setUndo({ guestId: guest.id, tableId: guest.tableId }); assign(guest.id, tableId) }
  const zoomAt = (next: number, x: number, y: number) => { const z = clamp(next); setPan(p => ({ x: x - (x - p.x) * z / zoom, y: y - (y - p.y) * z / zoom })); setZoom(z) }
  const fit = () => { if (!viewport.current || !tables.length) { setZoom(1); setPan({x:0,y:0}); return } const r=viewport.current.getBoundingClientRect(), leftInset=drawer?270:0, usableWidth=Math.max(120,r.width-leftInset), minX=Math.min(...tables.map(t=>t.position.x)), minY=Math.min(...tables.map(t=>t.position.y)), maxX=Math.max(...tables.map(t=>t.position.x+200)), maxY=Math.max(...tables.map(t=>t.position.y+200)); const z=clamp(Math.min((usableWidth-70)/(maxX-minX+70),(r.height-70)/(maxY-minY+70))); setZoom(z);setPan({x:leftInset+(usableWidth-(maxX-minX)*z)/2-minX*z,y:(r.height-(maxY-minY)*z)/2-minY*z}) }
  const wheel = (e: ReactWheelEvent<HTMLDivElement>) => { if ((e.target as HTMLElement).closest('.unseated-drawer')) return; e.preventDefault(); const r=e.currentTarget.getBoundingClientRect(); zoomAt(zoom*Math.exp(-e.deltaY*.0012),e.clientX-r.left,e.clientY-r.top) }
  const pointerDown = (e: ReactPointerEvent<HTMLDivElement>) => { if (e.button!==0 || (e.target as HTMLElement).closest('.floor-table,.unseated-drawer,button,input,select')) return; e.currentTarget.setPointerCapture(e.pointerId); panRef.current={x:e.clientX,y:e.clientY,ox:pan.x,oy:pan.y} }
  const pointerMove = (e: ReactPointerEvent<HTMLDivElement>) => { if(dragRef.current){const d=dragRef.current;let x=d.ox+(e.clientX-d.x)/zoom,y=d.oy+(e.clientY-d.y)/zoom;if(snap){x=Math.round(x/20)*20;y=Math.round(y/20)*20}updateTable(d.id,{position:{x,y}})}else if(panRef.current){const p=panRef.current;setPan({x:p.ox+e.clientX-p.x,y:p.oy+e.clientY-p.y})} }
  const pointerUp = () => { dragRef.current=null;panRef.current=null }
  const dropAt = (e: ReactDragEvent<HTMLDivElement>) => { e.preventDefault(); const id=e.dataTransfer.getData('text/guest-id'); if(!id||!viewport.current)return; const r=viewport.current.getBoundingClientRect(), x=(e.clientX-r.left-pan.x)/zoom, y=(e.clientY-r.top-pan.y)/zoom; const target=[...tables].sort((a,b)=>Math.hypot(a.position.x+100-x,a.position.y+100-y)-Math.hypot(b.position.x+100-x,b.position.y+100-y))[0]; if(target&&Math.hypot(target.position.x+100-x,target.position.y+100-y)<145){const g=guests.find(v=>v.id===id);if(g)changeAssign(g,target.id)} }
  const ordered = useMemo(() => { if(rule==='created')return [...tables].sort((a,b)=>(a.createdOrder||0)-(b.createdOrder||0)); if(rule==='manual'&&manual.length)return manual.map(id=>tables.find(t=>t.id===id)).filter((t):t is Table=>!!t); const sorted=[...tables].sort((a,b)=>a.position.y-b.position.y), rows:Table[][]=[]; for(const t of sorted){let row=rows.find(v=>Math.abs(v[0].position.y-t.position.y)<=tolerance);if(!row){row=[];rows.push(row)}row.push(t)}return rows.flatMap(row=>row.sort((a,b)=>a.position.x-b.position.x)) },[tables,rule,manual,tolerance])
  const preview = useMemo(()=>{let n=start;return ordered.map(t=>{const excluded=skipCustom&&isCustom(t);return {id:t.id,old:t.name,next:excluded?t.name:`${prefix}${n++}${suffix}`,excluded}})},[ordered,start,prefix,suffix,skipCustom])
  const runRenumber = () => {preview.forEach(p=>{if(!p.excluded)updateTable(p.id,{name:p.next,locked:false})});setRenumber(false);onToast('桌次已重新編號')}
  const saveTableName = (id: string) => { const name=tableName.trim(); if(name) updateTable(id,{name,locked:true}); setEditingTable(null) }
  useEffect(()=>{if(renumber)setManual(tables.map(t=>t.id))},[renumber,tables])
  useEffect(()=>{const down=(e:KeyboardEvent)=>{if(e.code==='Space'&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLSelectElement)){e.preventDefault();setSpaceHeld(true)}};const up=(e:KeyboardEvent)=>{if(e.code==='Space')setSpaceHeld(false)};window.addEventListener('keydown',down);window.addEventListener('keyup',up);return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up)}},[])
  return <div className="floorplan-shell">
    <div className="floor-toolbar">
      <div className="floor-toolbar-left">
        <div className="segmented"><button className="active">排位</button><button onClick={onList}>名單／列表</button></div>
        <span className="floor-total">{tables.length} 桌 · {seated.reduce((n,g)=>n+g.partySize,0)} / {tables.reduce((n,t)=>n+t.capacity,0)} 席</span>
      </div>
      <div className="floor-tools">
        <button className={`canvas-tool ${grid?'tool-on':''}`} title="切換格線" onClick={()=>setGrid(!grid)}><Grid2X2 size={15}/></button>
        <label className="snap-toggle"><input type="checkbox" checked={snap} onChange={e=>setSnap(e.target.checked)}/>對齊格線</label>
        <button className="button button-light renumber-btn" onClick={()=>setRenumber(true)}>重新編號</button>
      </div>
    </div>
    <div className="floor-workarea floor-reference-layout">
      <div ref={viewport} className={`floor-viewport ${grid?'with-grid':''} ${spaceHeld?'space-pan':''} ${panRef.current?'panning':''}`} onWheel={wheel} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onDragOver={e=>e.preventDefault()} onDrop={dropAt} style={{'--grid-size':`${20*zoom}px`} as CSSProperties}>
        <div className="floor-world" style={{transform:`translate(${pan.x}px,${pan.y}px) scale(${zoom})`}}>
          {tables.map(t=>{
            const people=occupants(t.id), allocated=count(t.id), over=allocated>t.capacity, dragging=dragRef.current?.id===t.id
            const slots=Math.min(16,Math.max(8,t.capacity)), filled=people.flatMap(g=>Array.from({length:g.partySize},()=>g))
            return <div key={t.id} className={`floor-table ${over?'is-overloaded':''} ${dragging?'is-dragging':''} ${simplified?'is-simple':''}`} style={{left:t.position.x,top:t.position.y}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.stopPropagation();const id=e.dataTransfer.getData('text/guest-id');const g=guests.find(v=>v.id===id);if(g)changeAssign(g,t.id)}} onPointerDown={e=>{if(e.button!==0)return;e.stopPropagation();if((e.target as HTMLElement).closest('[draggable="true"],button'))return;e.currentTarget.setPointerCapture(e.pointerId);if(spaceHeld){panRef.current={x:e.clientX,y:e.clientY,ox:pan.x,oy:pan.y};return}dragRef.current={id:t.id,x:e.clientX,y:e.clientY,ox:t.position.x,oy:t.position.y}}} onPointerUp={pointerUp}>
              {simplified ? <div className="floor-simple-body"><b>{t.name}</b><span>{allocated} / {t.capacity} 席</span></div> : <>
                <div className="floor-table-title">{editingTable===t.id?<input className="floor-name-input" autoFocus value={tableName} aria-label="桌次名稱" onChange={e=>setTableName(e.target.value)} onPointerDown={e=>e.stopPropagation()} onBlur={()=>saveTableName(t.id)} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape')setEditingTable(null)}}/>:<><span>{t.name}</span><button type="button" className="name-edit" title="修改桌次名稱／號碼" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setTableName(t.name);setEditingTable(t.id)}}><Pencil size={11}/></button><button type="button" title={isCustom(t)?'取消鎖定桌名':'鎖定桌名'} className={`lock-toggle ${isCustom(t)?'locked':''}`} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();updateTable(t.id,{locked:!isCustom(t)})}}><LockKeyhole size={12}/></button></>}</div>
                <div className={`floor-table-stage shape-${t.shape}`}>
                  {Array.from({length:slots},(_,i)=>{const a=(i/slots)*Math.PI*2-Math.PI/2, g=filled[i]||null;return <div key={i} className={`floor-seat ${g?'occupied':''} ${g?.side==='groom'?'side-groom':g?.side==='bride'?'side-bride':''}`} style={{left:100+Math.cos(a)*77-(g?28:18),top:100+Math.sin(a)*77-16}} title={g?`${g.name}（${g.side==='groom'?'男方':g.side==='bride'?'女方':'未設定'}）· ${g.partySize} 位`:'空位'} draggable={!!g} onDragStart={e=>g&&e.dataTransfer.setData('text/guest-id',g.id)}>{g?g.name:<Plus size={13}/>}</div>})}
                  <div className="floor-table-center"><b>{people.length?`${allocated}/${t.capacity}`:'空桌'}</b>{people.length>0&&<small>已安排座位</small>}</div>
                </div>
                <div className="floor-table-status"><span>{allocated} / {t.capacity} 席</span>{over&&<em>超載 {allocated-t.capacity}</em>}</div>
              </>}
            </div>
          })}
        </div>
        <div className="canvas-hint">空白處拖曳平移 · 滾輪縮放 · 拖曳桌次移動{simplified&&<b> · 簡化顯示</b>}</div>
        <div className="canvas-add-actions"><button className="canvas-add-table" onClick={addTable}><Plus size={15}/>新增桌次</button><button className="canvas-add-table main-table-add" disabled={hasMainTable} onClick={addMainTable}><Plus size={15}/>主桌</button></div>
        {drawer&&<aside className="unseated-drawer">
          <div className="drawer-brand"><span>排位畫布</span><button title="收合抽屜" onClick={()=>setDrawer(false)}><X size={15}/></button></div>
          <div className="drawer-head"><div><b>未安排 {unseated.reduce((n,g)=>n+g.partySize,0)} 人</b><span>{unseated.length} 組賓客</span></div><ChevronDown size={15}/></div>
          <label className="drawer-search"><Search size={14}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜尋賓客…"/></label>
          <select className="drawer-tag" value={tag} onChange={e=>setTag(e.target.value)}><option>全部標籤</option>{tags.map(t=><option key={t}>{t}</option>)}</select>
          <div className="drawer-list" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();const id=e.dataTransfer.getData('text/guest-id');const g=guests.find(v=>v.id===id);if(g)changeAssign(g,null)}}>{filtered.map(g=><div className={`drawer-guest ${g.side==='groom'?'side-groom':g.side==='bride'?'side-bride':''}`} key={g.id} draggable onDragStart={e=>e.dataTransfer.setData('text/guest-id',g.id)}><span className="drawer-grip">⠿</span><span className="drawer-avatar">{g.name.slice(0,1)}</span><span className="drawer-guest-main"><b>{g.name}</b><small>{g.side==='groom'?'男方':g.side==='bride'?'女方':'未設定'} · {g.tag} · {g.partySize} 位</small></span><Users size={13}/></div>)}{!filtered.length&&<div className="drawer-empty">沒有未安排賓客</div>}</div>
          <div className="drawer-actions"><button onClick={()=>addTable()}><Plus size={14}/>圓桌</button><button onClick={onList}><Users size={14}/>名單</button></div>
        </aside>}
        {!drawer&&<button className="drawer-open" onClick={()=>setDrawer(true)}><Users size={15}/>未入座（{unseated.length}）</button>}
        <div className={`canvas-zoom-dock ${drawer?'drawer-offset':''}`}><button title="Fit to View" onClick={fit}><Maximize2 size={15}/></button><i/><button title="縮小" onClick={()=>zoomAt(zoom/1.2,(viewport.current?.clientWidth||0)/2,(viewport.current?.clientHeight||0)/2)}><Minus size={15}/></button><span>{Math.round(zoom*100)}%</span><button title="放大" onClick={()=>zoomAt(zoom*1.2,(viewport.current?.clientWidth||0)/2,(viewport.current?.clientHeight||0)/2)}><Plus size={15}/></button><i/><button title="重置視角 100%" onClick={()=>{setZoom(1);setPan({x:0,y:0})}}><RotateCcw size={14}/></button></div>
      </div>
    </div>
    {undo&&<button className="undo-seat" onClick={()=>{assign(undo.guestId,undo.tableId);setUndo(null);onToast('已復原上一步座位安排')}}><Undo2 size={15}/>復原上一步</button>}
    {renumber&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setRenumber(false)}><section className="modal renumber-modal"><div className="modal-head"><div><h2>重新編號桌次</h2><p>預覽確認後才會套用，賓客座位會依桌次 ID 保持不變。</p></div><button className="close-button" onClick={()=>setRenumber(false)}><X size={19}/></button></div><label className="renumber-label">排序方式<select value={rule} onChange={e=>setRule(e.target.value as typeof rule)}><option value="position">依畫布位置（由上到下、由左到右）</option><option value="created">依建立順序</option><option value="manual">手動調整順序</option></select></label>{rule==='position'&&<label className="renumber-label">同行 Y 容差：{tolerance}px<input type="range" min="0" max="160" step="10" value={tolerance} onChange={e=>setTolerance(Number(e.target.value))}/></label>}<div className="form-row"><label className="renumber-label">前綴<input value={prefix} onChange={e=>setPrefix(e.target.value)}/></label><label className="renumber-label">後綴<input value={suffix} onChange={e=>setSuffix(e.target.value)}/></label></div><label className="renumber-label">起始數字<input type="number" value={start} onChange={e=>setStart(Number(e.target.value)||1)}/></label><label className="skip-check"><input type="checkbox" checked={skipCustom} onChange={e=>setSkipCustom(e.target.checked)}/>略過鎖定或自訂名稱（如主桌、VIP 桌）</label><div className="renumber-preview"><div className="preview-head"><span>舊桌名</span><span/><span>新桌名</span><span>{preview.length} 桌</span></div>{preview.map((p,i)=><div className="preview-row" key={p.id}><span>{p.old}{p.excluded&&<LockKeyhole size={11}/>}</span><span>→</span><span>{p.next}</span>{rule==='manual'&&<span className="manual-buttons"><button disabled={i===0} onClick={()=>setManual(v=>{const a=[...v];[a[i-1],a[i]]=[a[i],a[i-1]];return a})}><ArrowUp size={13}/></button><button disabled={i===preview.length-1} onClick={()=>setManual(v=>{const a=[...v];[a[i],a[i+1]]=[a[i+1],a[i]];return a})}><ArrowDown size={13}/></button></span>}</div>)}</div><div className="modal-actions"><button className="button button-light" onClick={()=>setRenumber(false)}>取消</button><button className="button button-dark" onClick={runRenumber}>確認重新編號</button></div></section></div>}
  </div>
}

