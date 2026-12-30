import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {beginTrace,advanceTrace,finishTrace,emptyTrace,type TraceState} from '@/lib/precisionTrace';
import {fitPrecisionEllipse} from '@/lib/precisionEllipse';
import {validateOutline} from '@/lib/precisionGeometry';
type Point={x:number;y:number};
export type Face={label:string;file?:Blob;originalUri?:string};
export type TraceEvidence={traceMode?:'ellipse';drawnPoints?:Point[]};
export type Preview={previewId:string;sourceUrl:string;width:number;height:number;guide:Point[];profile:string;reason:string;inputMode:string;priorCorrection?:Correction|null};
export type Correction={correctionId:string;transparentUrl:string;sourceHash:string;inputMode:string;learningConsented?:boolean;contributionEligible?:boolean};
type Props={prepare:(file:Blob)=>Promise<Preview>;save:(id:string,points:Point[],evidence:TraceEvidence)=>Promise<Correction>;faces?:Face[];onMeasure?:(mm:string)=>void;onUse?:(face:Face,result:Correction)=>void|Promise<void>;consent:(id:string,consented:boolean)=>Promise<boolean>};
const path=(p:Point[])=>p.map(v=>v.x*1000+','+v.y*1000).join(' ');
export default function PrecisionTools({prepare,save,faces=[],onMeasure,onUse,consent}:Props){
 const [tab,setTab]=useState<'measure'|'outline'|null>(null),[width,setWidth]=useState(0),[span,setSpan]=useState(80),[reference,setReference]=useState(0);
 const [preview,setPreview]=useState<Preview>(),[trace,setTrace]=useState<TraceState>(emptyTrace),[face,setFace]=useState<Face>(),[fit,setFit]=useState<ReturnType<typeof fitPrecisionEllipse>>(),[consented,setConsented]=useState(false),[zoom,setZoom]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<Correction>();
 const ruler=useRef<HTMLDivElement>(null),active=useRef(false),drawing=useRef<TraceState>(emptyTrace()),operation=useRef(false);
 useEffect(()=>{if(tab!=='measure'||!ruler.current)return;const el=ruler.current,observer=new ResizeObserver(()=>{setWidth(el.clientWidth);setReference(0);setSpan(Math.min(80,el.clientWidth-20));});observer.observe(el);return()=>observer.disconnect();},[tab]);
 const measure=reference>0?Math.round(span/reference*200)/10:0;
 const points=fit?.points??trace.points;
 const update=(next:TraceState)=>{drawing.current=next;setTrace(next);setFit(undefined);};
 const go=async(selected:Face)=>{if(operation.current)return;operation.current=true;setBusy(true);setError('');setPreview(undefined);setResult(undefined);setFace(selected);setConsented(false);update(emptyTrace());setZoom(1);try{let file=selected.file;if(!file&&selected.originalUri){const r=await fetch(selected.originalUri,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error('Original unavailable');file=await r.blob();}if(!file)throw new Error('Choose an original');const p=await prepare(file);setPreview(p);if(p.priorCorrection){setResult(p.priorCorrection);setConsented(p.priorCorrection.learningConsented===true);}}catch(e){setError(e instanceof Error?e.message:'Preview unavailable. Original retained.');}finally{operation.current=false;setBusy(false);}};
 const run=async(fn:()=>Promise<void>)=>{if(operation.current)return;operation.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Correction failed. Original retained.');}finally{operation.current=false;setBusy(false);}};
 const submit=()=>run(async()=>{if(!preview||!trace.closed)return;validateOutline(points);const saved=await save(preview.previewId,points,fit?{traceMode:'ellipse',drawnPoints:fit.drawnPoints}:{});setResult(saved);setConsented(saved.learningConsented===true);});
 const add=(event:PointerEvent<SVGSVGElement>,start=false)=>{const b=event.currentTarget.getBoundingClientRect(),p={x:(event.clientX-b.left)/b.width,y:(event.clientY-b.top)/b.height},size={width:b.width,height:b.height};if(start){const next=beginTrace(drawing.current,p,size);update(next.state);active.current=next.accepted;}else if(active.current)update(advanceTrace(drawing.current,p,size));};
 const smooth=()=>{if(!preview)return;try{setFit(fitPrecisionEllipse(trace.points,preview.width,preview.height));setError('');}catch(e){setError(e instanceof Error?e.message:'Cannot fit this rim');}};
 const canUse=!!onUse&&!!face&&faces.some(f=>f.file?f.file===face.file:f.originalUri===face.originalUri);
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
 {faces.map(f=><button type="button" key={f.label} disabled={busy} style={button} onClick={()=>void go(f)}>Trace {f.label}</button>)}
 <label style={{display:'block',margin:'8px 0'}}>Or choose a JPEG / PNG <input disabled={busy} type="file" accept="image/jpeg,image/png" onChange={e=>{const f=e.target.files?.[0];if(f)void go({label:f.name,file:f});e.target.value='';}}/></label>
 {preview&&!result&&<><p style={{fontSize:13}}>{preview.profile} · {preview.inputMode==='archived-original'?'original raster':'orientation-normalized working copy'} · {preview.reason}</p>
 <label>Zoom <input type="range" min={1} max={3} step={.25} value={zoom} disabled={busy} onChange={e=>setZoom(Number(e.target.value))}/></label>
 <div style={{overflow:'auto',maxHeight:'65vh',background:'#202020'}}><svg aria-label="Trace the coin perimeter" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{display:'block',width:zoom*100+'%',aspectRatio:preview.width+'/'+preview.height,touchAction:'none',cursor:'crosshair'}} onPointerDown={e=>{if(busy||active.current||!e.isPrimary)return;e.currentTarget.setPointerCapture(e.pointerId);add(e,true);}} onPointerMove={e=>{if(active.current&&e.isPrimary)add(e);}} onPointerUp={e=>{if(e.isPrimary){if(active.current)add(e);active.current=false;update(finishTrace(drawing.current));}}} onPointerCancel={()=>{active.current=false;update(finishTrace(drawing.current));}}>
 <image href={preview.sourceUrl} width={1000} height={1000} preserveAspectRatio="none" pointerEvents="none"/>
 <polygon points={path(preview.guide)} stroke="#f4b942" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" pointerEvents="none"/>
 <polyline points={path(points)} stroke="#35eb7a" strokeWidth={2} fill="none" vectorEffect="non-scaling-stroke" pointerEvents="none"/>
 {points.length>=3&&trace.closed&&<polygon points={path(points)} stroke="#35eb7a" strokeWidth={1} fill="#35eb7a18" vectorEffect="non-scaling-stroke" pointerEvents="none"/>}
 {trace.points.length>0&&<><circle cx={trace.points[0].x*1000} cy={trace.points[0].y*1000} r={9} fill="#35eb7a" pointerEvents="none"/>{!trace.closed&&<circle cx={trace.points[trace.points.length-1].x*1000} cy={trace.points[trace.points.length-1].y*1000} r={8} fill="#f4b942" pointerEvents="none"/>}</>}
 </svg></div><p role="status">{trace.message}</p>{fit?.warning&&<p>Check the fitted oval carefully; it differs from the drawn rim.</p>}
 <button type="button" style={button} disabled={busy||!trace.closed} onClick={()=>fit?setFit(undefined):smooth()}>{fit?'Keep actual outline':'Smooth to ellipse'}</button>
 <button type="button" style={button} disabled={busy||!points.length} onClick={()=>{update(emptyTrace());setResult(undefined);}}>Clear / redraw</button><button type="button" style={button} disabled={busy||!trace.closed} onClick={()=>void submit()}>Confirm rim &amp; generate PNG</button>
 </>}
 {result&&<div><p>Corrected outline. Your original remains unchanged.</p><img src={result.transparentUrl} alt="Corrected transparent coin" style={{width:'min(220px,100%)',background:'repeating-conic-gradient(#aaa 0% 25%,#eee 0% 50%) 50% / 16px 16px'}}/>{canUse&&<button type="button" style={button} disabled={busy} onClick={()=>void run(async()=>{await onUse!(face!,result);setTab(null);})}>Use corrected image</button>}<button type="button" style={button} disabled={busy} onClick={()=>{setResult(undefined);update(emptyTrace());}}>Redraw instead</button>{(result.contributionEligible||consented)&&<><p>Optional: share your original and confirmed outline for owner-reviewed engine improvement.</p><button type="button" style={button} disabled={busy} onClick={()=>void run(async()=>setConsented(await consent(result.correctionId,!consented)))}>{consented?'Withdraw learning consent':'Contribute to improve NumisEdge'}</button></>}<button type="button" style={button} onClick={()=>void download()}>Download PNG</button></div>}
 </div>}
 {busy&&<p role="status">Processing — original retained…</p>}{error&&<p role="alert">{error}</p>}
 </section>;
}
