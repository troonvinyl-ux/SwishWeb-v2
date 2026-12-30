import {useEffect,useRef,useState,type PointerEvent} from 'react';
type Point={x:number;y:number};
export type Preview={previewId:string;sourceUrl:string;width:number;height:number;guide:Point[];profile:string;reason:string;inputMode:string};
export type Correction={correctionId:string;transparentUrl:string;inputMode:string};
type Props={prepare:(file:Blob)=>Promise<Preview>;save:(id:string,points:Point[])=>Promise<Correction>;faces?:{label:string;file:Blob}[];onMeasure?:(mm:string)=>void};
const path=(p:Point[])=>p.map(v=>v.x*1000+','+v.y*1000).join(' ');
export default function PrecisionTools({prepare,save,faces=[],onMeasure}:Props){
 const [tab,setTab]=useState<'measure'|'outline'|null>(null),[width,setWidth]=useState(0),[span,setSpan]=useState(80),[reference,setReference]=useState(0);
 const [preview,setPreview]=useState<Preview>(),[points,setPoints]=useState<Point[]>([]),[zoom,setZoom]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<Correction>();
 const ruler=useRef<HTMLDivElement>(null),active=useRef(false),drawing=useRef<Point[]>([]),operation=useRef(false);
 useEffect(()=>{if(tab!=='measure'||!ruler.current)return;const el=ruler.current,observer=new ResizeObserver(()=>{setWidth(el.clientWidth);setReference(0);setSpan(Math.min(80,el.clientWidth-20));});observer.observe(el);return()=>observer.disconnect();},[tab]);
 const measure=reference>0?Math.round(span/reference*200)/10:0;
 const go=async(file:Blob)=>{if(operation.current)return;operation.current=true;setBusy(true);setError('');setPreview(undefined);setResult(undefined);setPoints([]);drawing.current=[];setZoom(1);try{setPreview(await prepare(file));}catch(e){setError(e instanceof Error?e.message:'Preview unavailable. Original retained.');}finally{operation.current=false;setBusy(false);}};
 const submit=async()=>{if(!preview||operation.current||points.length<3)return;operation.current=true;setBusy(true);setError('');try{setResult(await save(preview.previewId,points));}catch(e){setError(e instanceof Error?e.message:'Correction failed. Original retained.');}finally{operation.current=false;setBusy(false);}};
 const add=(event:PointerEvent<SVGSVGElement>)=>{const b=event.currentTarget.getBoundingClientRect(),p={x:(event.clientX-b.left)/b.width,y:(event.clientY-b.top)/b.height},last=drawing.current[drawing.current.length-1];if(p.x<=0||p.x>=1||p.y<=0||p.y>=1||drawing.current.length>=2000||last&&Math.hypot(p.x-last.x,p.y-last.y)<.001)return;drawing.current=[...drawing.current,p];setPoints(drawing.current);};
 const download=async()=>{if(!result)return;try{const r=await fetch(result.transparentUrl);if(!r.ok)throw new Error('Corrected PNG link expired. Save the outline again.');const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download='numisedge-corrected.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(String(e));}};
 const button={padding:'9px 13px',border:'1px solid currentColor',borderRadius:8,margin:3,minHeight:44} as const;
 return <section style={{border:'1px solid #8885',borderRadius:12,padding:12,margin:'12px 0'}}>
 <h2 style={{fontWeight:600,marginBottom:6}}>NumisPrecision tools</h2>
 <button type="button" style={button} disabled={busy} onClick={()=>setTab(tab==='measure'?null:'measure')}>Digital caliper</button><button type="button" style={button} disabled={busy} onClick={()=>setTab(tab==='outline'?null:'outline')}>Redraw coin outline</button>
 {tab==='measure'&&<div style={{paddingTop:8}}>
 <p>{reference?'Place the protected coin centrally and align the two markers with opposite edges. Rotate the coin to find its widest span.':'Use a real ruler to adjust the line to exactly 20 mm, then confirm calibration.'}</p>
 <p style={{fontSize:13}}>Use a screen protector; lift the coin rather than sliding it. Recalibrate after changing display scale, zoom or orientation. This is an estimate, not laboratory calipers.</p>
 <div ref={ruler} style={{width:'100%',height:174,background:'#f7f7f7',color:'#111',position:'relative',marginTop:10,overflow:'hidden',borderRadius:8}}><div style={{position:'absolute',left:width/2-span/2,top:16,width:span,height:140,borderLeft:'2px solid #147d59',borderRight:'2px solid #147d59'}}><div style={{position:'absolute',top:8,left:0,right:0,borderTop:'2px solid #147d59'}}/></div><span style={{position:'absolute',bottom:5,left:0,right:0,textAlign:'center',fontWeight:600}}>{reference?measure.toFixed(1)+' mm':'20 mm reference'}</span></div>
 <label>Adjust marker separation<input aria-label="Marker separation" style={{width:'100%',display:'block'}} type="range" min={12} max={Math.max(12,width-20)} step={1} value={span} onChange={e=>setSpan(Number(e.target.value))}/></label>
 <button type="button" style={button} disabled={!width} onClick={()=>{if(reference)setReference(0);else setReference(span);}}>{reference?'Recalibrate':'Confirm 20 mm calibration'}</button>
 {reference>0&&onMeasure&&<button type="button" style={button} onClick={()=>{onMeasure(measure.toFixed(1));setTab(null);}}>Use {measure.toFixed(1)} mm</button>}
 </div>}
 {tab==='outline'&&<div style={{paddingTop:8}}>
 <p>Choose the original face. Trace the complete outer rim with your S Pen, finger or mouse. The amber guide is only a proposed detector outline; follow the actual rim, not the shadow.</p>
 {faces.map(f=><button type="button" key={f.label} disabled={busy} style={button} onClick={()=>void go(f.file)}>Trace {f.label}</button>)}
 <label style={{display:'block',margin:'8px 0'}}>Or choose a JPEG / PNG <input disabled={busy} type="file" accept="image/jpeg,image/png" onChange={e=>{const f=e.target.files?.[0];if(f)void go(f);e.target.value='';}}/></label>
 {preview&&<><p style={{fontSize:13}}>{preview.profile} · {preview.inputMode==='archived-original'?'original raster':'orientation-normalized working copy'} · {preview.reason}</p>
 <label>Zoom <input type="range" min={1} max={3} step={.25} value={zoom} disabled={busy} onChange={e=>setZoom(Number(e.target.value))}/></label>
 <div style={{overflow:'auto',maxHeight:'65vh',background:'#202020'}}><svg aria-label="Trace the coin perimeter" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{display:'block',width:zoom*100+'%',aspectRatio:preview.width+'/'+preview.height,touchAction:'none',cursor:'crosshair'}} onPointerDown={e=>{if(busy||active.current||!e.isPrimary)return;e.currentTarget.setPointerCapture(e.pointerId);active.current=true;add(e);}} onPointerMove={e=>{if(active.current&&e.isPrimary)add(e);}} onPointerUp={e=>{if(e.isPrimary){if(active.current)add(e);active.current=false;}}} onPointerCancel={()=>{active.current=false;}}>
 <image href={preview.sourceUrl} width={1000} height={1000} preserveAspectRatio="none" pointerEvents="none"/>
 <polygon points={path(preview.guide)} stroke="#f4b942" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" pointerEvents="none"/>
 <polyline points={path(points)} stroke="#35eb7a" strokeWidth={2} fill="none" vectorEffect="non-scaling-stroke" pointerEvents="none"/>
 {points.length>=3&&!active.current&&<polygon points={path(points)} stroke="#35eb7a" strokeWidth={1} fill="#35eb7a18" vectorEffect="non-scaling-stroke" pointerEvents="none"/>}
 </svg></div>
 <button type="button" style={button} disabled={busy||!points.length} onClick={()=>{drawing.current=[];setPoints([]);setResult(undefined);}}>Clear / redraw</button><button type="button" style={button} disabled={busy||points.length<3} onClick={()=>void submit()}>Confirm rim &amp; generate PNG</button>
 </>}
 {result&&<div><p>Corrected PNG saved privately alongside the source and candidate guide. It is not automatically applied to inventory or used to train the detector.</p><img src={result.transparentUrl} alt="Corrected transparent coin" style={{width:'min(220px,100%)',background:'repeating-conic-gradient(#aaa 0% 25%,#eee 0% 50%) 50% / 16px 16px'}}/><button type="button" style={button} onClick={()=>void download()}>Download PNG</button></div>}
 </div>}
 {busy&&<p role="status">Processing — original retained…</p>}{error&&<p role="alert">{error}</p>}
 </section>;
}
