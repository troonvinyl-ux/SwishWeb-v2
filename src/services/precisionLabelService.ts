import { precisionLabel as P, type PrecisionDpi, type PrecisionLayout } from '@/constants/precisionLabel';

export interface LabelPoint { x: number; y: number }
export interface LabelShape { ink: boolean; rect?: { x: number; y: number; width: number; height: number }; points?: LabelPoint[]; role: string }
export interface LabelDrawing { widthMm: number; heightMm: number; shapes: LabelShape[] }
type Stroke = number[][];
interface Glyph { advance: number; strokes: Stroke[] }
const n = (value: number) => Number(value.toFixed(6));
const line = (...points: number[][]): Stroke => points;
const arc = (cx: number, cy: number, rx: number, ry: number, from = 0, to = 360): Stroke =>
  Array.from({ length: 25 }, (_, i) => { const t = (from + (to - from) * i / 24) * Math.PI / 180; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
// Outlined, single-stroke thermal lettering. No font substitution or remote fonts in any export.
const glyphs: Record<string, Glyph> = {
  ' ': { advance: .4, strokes: [] },
  '0': { advance: .72, strokes: [arc(.3, .5, .28, .48)] },
  '1': { advance: .55, strokes: [line([.05,.23],[.25,.02],[.25,.98]),line([.05,.98],[.45,.98])] },
  '2': { advance: .72, strokes: [arc(.3,.25,.28,.23,180,360),line([.58,.25],[.55,.42],[.02,.98],[.58,.98])] },
  '3': { advance: .72, strokes: [arc(.27,.26,.28,.24,-110,90),arc(.27,.74,.28,.24,-90,110)] },
  '4': { advance: .72, strokes: [line([.48,.98],[.48,.02],[.02,.68],[.62,.68])] },
  '5': { advance: .72, strokes: [line([.58,.02],[.04,.02],[.04,.46],[.28,.46]),arc(.28,.72,.29,.26,-90,160)] },
  '6': { advance: .72, strokes: [arc(.3,.7,.28,.28),line([.02,.7],[.02,.35],[.16,.09],[.43,.02],[.55,.09])] },
  '7': { advance: .72, strokes: [line([.02,.02],[.6,.02],[.2,.98])] },
  '8': { advance: .72, strokes: [arc(.3,.25,.25,.23),arc(.3,.74,.28,.24)] },
  '9': { advance: .72, strokes: [arc(.3,.3,.28,.28),line([.58,.3],[.58,.65],[.44,.91],[.17,.98],[.05,.91])] },
  'A': { advance: .8, strokes: [line([.02,.98],[.33,.02],[.64,.98]),line([.12,.66],[.54,.66])] },
  'C': { advance: .8, strokes: [arc(.35,.5,.33,.48,45,315)] },
  'E': { advance: .74, strokes: [line([.6,.02],[.02,.02],[.02,.98],[.6,.98]),line([.02,.48],[.5,.48])] },
  'I': { advance: .42, strokes: [line([.16,.02],[.16,.98])] },
  'N': { advance: .83, strokes: [line([.02,.98],[.02,.02],[.65,.98],[.65,.02])] },
  'O': { advance: .83, strokes: [arc(.34,.5,.32,.48)] },
  'P': { advance: .76, strokes: [line([.02,.98],[.02,.02],[.3,.02]),arc(.3,.27,.3,.25,-90,90),line([.3,.52],[.02,.52])] },
  'R': { advance: .8, strokes: [line([.02,.98],[.02,.02],[.3,.02]),arc(.3,.27,.3,.25,-90,90),line([.3,.52],[.02,.52]),line([.28,.52],[.65,.98])] },
  'S': { advance: .76, strokes: [arc(.32,.26,.29,.24,35,250),line([.22,.49],[.43,.54]),arc(.32,.74,.29,.24,-70,155)] },
  'T': { advance: .8, strokes: [line([.02,.02],[.66,.02]),line([.34,.02],[.34,.98])] },
  'a': { advance: .72, strokes: [arc(.29,.66,.25,.32),line([.54,.34],[.54,.98])] },
  'c': { advance: .69, strokes: [arc(.3,.66,.27,.32,45,315)] },
  'h': { advance: .74, strokes: [line([.03,.02],[.03,.98]),arc(.3,.59,.27,.25,180,360),line([.57,.59],[.57,.98])] },
  'i': { advance: .31, strokes: [line([.1,.36],[.1,.98]),line([.1,.06],[.1,.14])] },
  'm': { advance: 1.05, strokes: [line([.03,.34],[.03,.98]),arc(.25,.56,.22,.22,180,360),line([.47,.56],[.47,.98]),arc(.69,.56,.22,.22,180,360),line([.91,.56],[.91,.98])] },
  'n': { advance: .74, strokes: [line([.03,.34],[.03,.98]),arc(.3,.59,.27,.25,180,360),line([.57,.59],[.57,.98])] },
  'o': { advance: .74, strokes: [arc(.3,.66,.27,.32)] },
  'p': { advance: .74, strokes: [line([.03,.34],[.03,1.15]),arc(.3,.66,.27,.32)] },
  's': { advance: .65, strokes: [arc(.27,.5,.24,.16,35,250),line([.18,.65],[.36,.68]),arc(.27,.82,.24,.16,-70,155)] },
  't': { advance: .56, strokes: [line([.2,.08],[.2,.83],[.26,.98],[.43,.98]),line([.02,.36],[.45,.36])] },
  'u': { advance: .74, strokes: [line([.03,.34],[.03,.72]),arc(.3,.72,.27,.26,0,180),line([.57,.34],[.57,.98])] },
  '.': { advance: .3, strokes: [line([.08,.9],[.08,.98])] },
};
const glyph = (c: string) => glyphs[c] ?? glyphs[c.toUpperCase()];
function textWidth(value: string, height: number) { return [...value].reduce((sum, c) => sum + (glyph(c)?.advance ?? .7), 0) * height; }
function rect(shapes: LabelShape[], x: number, y: number, width: number, height: number, ink = true, role = 'art') {
  shapes.push({ ink, role, rect: { x: n(x), y: n(y), width: n(width), height: n(height) } });
}
function polygon(shapes: LabelShape[], points: LabelPoint[], ink = true, role = 'art') { shapes.push({ ink, role, points: points.map(p => ({x:n(p.x),y:n(p.y)})) }); }
function stroke(shapes: LabelShape[], points: LabelPoint[], width: number, role: string) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i], length = Math.hypot(b.x-a.x,b.y-a.y);
    if (length === 0) continue;
    const dx = -(b.y-a.y) / length * width / 2, dy = (b.x-a.x) / length * width / 2;
    polygon(shapes,[{x:a.x+dx,y:a.y+dy},{x:b.x+dx,y:b.y+dy},{x:b.x-dx,y:b.y-dy},{x:a.x-dx,y:a.y-dy}],true,role);
  }
  // Filled round joins; identical geometry in SVG, PDF and one-bit PNG.
  for (const p of points) polygon(shapes,arc(p.x,p.y,width/2,width/2).map(([x,y])=>({x,y})),true,role);
}
function lettering(shapes: LabelShape[], value: string, x: number, y: number, height: number, width: number, role: string, rotate = false, xScale = 1) {
  let cursor = 0;
  for (const c of value) {
    const g = glyph(c); if (!g) throw new Error('Unsupported precision-label glyph: '+c);
    for (const path of g.strokes) stroke(shapes,path.map(([px,py])=>rotate?{x:x-py*height,y:y+cursor+px*height*xScale}:{x:x+cursor+px*height*xScale,y:y+py*height}),width,role);
    cursor += g.advance*height*xScale;
  }
}
export function rotateMarker(code: number): number {
  let result=0;
  for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(code & (1 << (y*4+x)))result|=1 << (x*4+3-y);
  return result;
}
export function markerDistance(a: number,b: number) { let bits=(a^b)&65535,count=0;while(bits){count+=bits&1;bits>>>=1;}return count; }
function rotations(code:number) { const out=[code];for(let i=0;i<3;i++)out.push(rotateMarker(out[out.length-1]));return out; }
/** Normative deterministic NPPS-1 dictionary: ascending 16-bit candidates, 6..10 white cells,
 * Hamming >=5 between ALL rotations (including its own). Black border, row-major LSB first. */
function markerDictionary() {
  const selected:number[]=[];
  for(let candidate=0;candidate<=65535&&selected.length<4;candidate++) {
    const weight=markerDistance(candidate,0);if(weight<6||weight>10)continue;
    const views=rotations(candidate);
    if(views.some((a,i)=>views.some((b,j)=>i!==j&&markerDistance(a,b)<5)))continue;
    if(selected.some(code=>rotations(code).some(a=>views.some(b=>markerDistance(a,b)<5))))continue;
    selected.push(candidate);
  }
  if(selected.length!==4)throw new Error('NPPS-1 dictionary generation failed');return selected;
}
export const precisionMarkerCodes=markerDictionary();
function labelShapes(): LabelShape[] {
  const shapes:LabelShape[]=[];
  rect(shapes,0,0,P.widthMm,P.heightMm,false,'paper');
  // Existing NumisPath identity: ringed N monogram and NumisPath wordmark, monochrome adaptation.
  const brandHeight=4.6, brandWidth=6.6+2+textWidth('NumisPath',brandHeight), start=(75-brandWidth)/2;
  polygon(shapes,arc(start+3.3,4.8,3.2,3.2).map(([x,y])=>({x,y})),true,'brand');
  polygon(shapes,arc(start+3.3,4.8,2.8,2.8).map(([x,y])=>({x,y})),false,'brand');
  lettering(shapes,'N',start+1.88,2.72,4.1,.46,'brand');
  lettering(shapes,'NumisPath',start+8.6,2.35,brandHeight,.4,'brand');
  rect(shapes,P.square.x,P.square.y,45,45,true,'coin-placement');
  // Baselines separate from the square: no marks ever enter the 45 mm black area.
  rect(shapes,P.verticalRuler.x-.1,P.verticalRuler.y,.2,45,true,'ruler');
  rect(shapes,P.horizontalRuler.x,P.horizontalRuler.y-.1,45,.2,true,'ruler');
  for(let mm=0;mm<=45;mm++) {
    const ten=mm%10===0,five=mm%5===0,len=ten?P.tickLengthsMm.ten:five?P.tickLengthsMm.five:P.tickLengthsMm.minor;
    const thick=five?P.tickWidthsMm.major:P.tickWidthsMm.minor;
    rect(shapes,P.verticalRuler.x-len,P.verticalRuler.y+mm-thick/2,len,thick,true,'vertical-tick-'+mm);
    rect(shapes,P.horizontalRuler.x+mm-thick/2,P.horizontalRuler.y,thick,len,true,'horizontal-tick-'+mm);
    if(ten) {
      const str=String(mm),h=1.7;
      lettering(shapes,str,7.3-textWidth(str,h)/2,10+mm-.85,h,.2,'ruler-number');
      lettering(shapes,str,15+mm-textWidth(str,h)/2,59.05,h,.2,'ruler-number');
    }
  }
  P.anchors.forEach((anchor,index)=> {
    const side=P.marker.sizeMm,left=anchor.x-side/2,top=anchor.y-side/2;
    rect(shapes,left-1,top-1,side+2,side+2,false,'marker-quiet-'+anchor.id);
    rect(shapes,left,top,side,side,true,'marker-border-'+anchor.id);
    for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(precisionMarkerCodes[index]&(1<<(y*4+x)))rect(shapes,left+(x+1)*.75,top+(y+1)*.75,.75,.75,false,'marker-payload-'+anchor.id);
  });
  const sideCopy='PRECISION SCAN',sideH=1.85;
  lettering(shapes,sideCopy,65,32.5-textWidth(sideCopy,sideH)/2,sideH,.22,'side-brand',true);
  const footer='numispath.com',footerH=2.85;
  lettering(shapes,footer,16.5,61.2,footerH,.28,'website',false,42/textWidth(footer,footerH));
  return shapes;
}
export function buildPrecisionDrawing(layout:PrecisionLayout='label'):LabelDrawing {
  const shapes=labelShapes();
  if(layout==='label')return {widthMm:75,heightMm:65,shapes};
  const sheet:LabelShape[]=[];rect(sheet,0,0,P.sheet.widthMm,P.sheet.heightMm,false,'sheet-paper');
  for(const placement of P.sheet.placements)for(const s of shapes)sheet.push(s.rect?{...s,rect:{...s.rect,x:n(s.rect.x+placement.x),y:n(s.rect.y+placement.y)}}:{...s,points:s.points!.map(p=>({x:n(p.x+placement.x),y:n(p.y+placement.y)}))});
  return {widthMm:P.sheet.widthMm,heightMm:P.sheet.heightMm,shapes:sheet};
}
export function createPrecisionSvg(layout:PrecisionLayout='label'):string {
  const d=buildPrecisionDrawing(layout);
  const elements=d.shapes.map(s=>s.rect?`<rect x="${s.rect.x}" y="${s.rect.y}" width="${s.rect.width}" height="${s.rect.height}" fill="${s.ink?P.ink:P.paper}"/>`:`<polygon points="${s.points!.map(p=>`${p.x},${p.y}`).join(' ')}" fill="${s.ink?P.ink:P.paper}"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${d.widthMm}mm" height="${d.heightMm}mm" viewBox="0 0 ${d.widthMm} ${d.heightMm}" role="img" aria-label="NumisPath Precision Scan label NPPS-1"><title>NumisPath Precision Scan NPPS-1</title><desc>75 by 65 millimetres; empty solid black 45 by 45 millimetre square; mathematical 1 millimetre rulers; four coded calibration targets. All viewBox coordinates are millimetres. Print at 100 percent.</desc>${elements}</svg>`;
}
export function precisionSpecification() {
  return {
    standard:P.version,units:'mm',label:{width:75,height:65},coordinateSystem:{origin:'top-left of label',x:'right',y:'down'},
    blackSquare:{...P.square,interior:'Solid black only; no marks, text, graphics or inferred circular boundary'},
    rulers:{vertical:{...P.verticalRuler,zeroAt:[12.5,10],positiveDirection:'down'},horizontal:{...P.horizontalRuler,zeroAt:[15,56.2],positiveDirection:'right'},graduations:1,longTicks:5,numberedTicks:10,range:[0,45],...P.tickLengthsMm},
    markerFamily:'NPPS-1 custom 4x4 payload, 6x6 total grid; NOT an ArUco/AprilTag dictionary',
    markers:P.anchors.map((a,i)=>({...a,centerMm:[a.x,a.y],outerCornersMm:[[a.x-2.25,a.y-2.25],[a.x+2.25,a.y-2.25],[a.x+2.25,a.y+2.25],[a.x-2.25,a.y+2.25]],sizeMm:4.5,quietZoneMm:1,cellMm:.75,payloadHex:precisionMarkerCodes[i].toString(16).padStart(4,'0'),payloadRows:Array.from({length:4},(_,y)=>Array.from({length:4},(_,x)=>(precisionMarkerCodes[i]>>(y*4+x))&1))})),
    payloadEncoding:'4x4 row-major, least-significant bit at top-left; 1 white, 0 black; one black cell border; normalize by nearest dictionary rotation; minimum rotational Hamming distance 5; reject >1 bit errors',
    geometry:{horizontalCenterSpanMm:65,verticalCenterSpanMm:54,diagonalCenterSpanMm:Math.hypot(65,54)},
    print:{scale:1,marginsMm:0,colors:[P.ink,P.paper],pdfPointsPerMm:72/25.4,pngDpi:P.pngDpi,verify:'Measure the 0 to 40 mm span on BOTH rulers with a physical ruler before use. Reject nonuniform scaling.'},
    sheet:P.sheet,
    futureOnly:{workflow:['Preserve the full original photo and metadata','Detect and decode all four markers; reject missing, ambiguous or clipped markers','Fit a planar homography from marker corners to millimetre coordinates; check reprojection residual and lens distortion','Use known geometry for separate horizontal/vertical pixel-to-mm mapping, not one global scale in the raw perspective photo','Use existing NumisEdge authentic contour on the original RGB photo; transform contour coordinates, never alter coin RGB pixels','Compute maximum and minimum Feret diameters, plus label-axis-aligned width and height; no circular fitting','OCR the digital display in the original full scale photo; verify grams, decimal point and stable/negative/overload states','Only populate the collection after user confirmation'],
      measurementDefinitions:{maximumDiameter:'Maximum Feret diameter: greatest separation of parallel supporting lines over all orientations',minimumDiameter:'Minimum Feret diameter: smallest separation of parallel supporting lines over all orientations',width:'Max x minus min x in the calibrated label coordinate system',height:'Max y minus min y in the calibrated label coordinate system'},
      limitations:['No scanner, OCR, homography or identification integration is implemented by this printable target','Raised thick coins are not coplanar with the label; account for height/parallax before precision claims','Curled labels, glare, focus loss, printer scaling and lens distortion invalidate precision','Do not impose circular geometry on irregular, hammered, square or polygonal coins; never reconstruct occluded boundaries']},
    weighing:'Attach only to a stationary, clean dry weighing plate without touching surrounding housing. Verify capacity/adhesive suitability, then tare the scale with the label attached. Check a known calibration weight; never infer weighing accuracy from this optical label.',
  };
}
// Small deterministic binary writers keep PDF and PNG offline, portable and dependency-free.
function ascii(value:string):Uint8Array { return Uint8Array.from([...value].map(c=>c.charCodeAt(0))); }
function join(parts:Uint8Array[]):Uint8Array { const out=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length;}return out; }
export function createPrecisionPdf(layout:PrecisionLayout='label'):Uint8Array {
  const d=buildPrecisionDrawing(layout),pt=72/25.4;
  const commands=['q',`${pt} 0 0 ${-pt} 0 ${d.heightMm*pt} cm`];let ink:boolean|null=null;
  for(const s of d.shapes) {
    if(s.ink!==ink){commands.push(s.ink?'0 g':'1 g');ink=s.ink;}
    if(s.rect){const r=s.rect;commands.push(`${r.x} ${r.y} ${r.width} ${r.height} re f`);}
    else{commands.push(s.points!.map((p,i)=>`${p.x} ${p.y} ${i?'l':'m'}`).join('\n')+'\nh f');}
  }
  commands.push('Q');const stream=commands.join('\n')+'\n';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(d.widthMm*pt)} ${n(d.heightMm*pt)}] /TrimBox [0 0 ${n(d.widthMm*pt)} ${n(d.heightMm*pt)}] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf='%PDF-1.4\n% NPPS-1 vector millimetre target\n';const offsets=[0];
  objects.forEach((object,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${object}\nendobj\n`;});
  const xref=pdf.length;pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';
  pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return ascii(pdf);
}
function u32(value:number):Uint8Array { return new Uint8Array([(value>>>24)&255,(value>>>16)&255,(value>>>8)&255,value&255]); }
function crc32(bytes:Uint8Array):number { let crc=0xffffffff;for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0; }
function chunk(type:string,data:Uint8Array):Uint8Array { const typed=join([ascii(type),data]);return join([u32(data.length),typed,u32(crc32(typed))]); }
function zlibStored(data:Uint8Array):Uint8Array {
  const parts:Uint8Array[]=[new Uint8Array([0x78,0x01])];let a=1,b=0;
  for(let i=0;i<data.length;i++){a=(a+data[i])%65521;b=(b+a)%65521;}
  for(let offset=0;offset<data.length;offset+=65535){const block=data.subarray(offset,offset+65535),len=block.length,inv=(~len)&65535;parts.push(new Uint8Array([offset+len===data.length?1:0,len&255,len>>>8,inv&255,inv>>>8]),block);}
  parts.push(u32((b*65536+a)>>>0));return join(parts);
}
/** Pixel-centre polygon rasterization: only 0/1 samples, never alpha, grayscale or antialiasing. */
export function createPrecisionPng(layout:PrecisionLayout='label',dpi:PrecisionDpi=600):Uint8Array {
  if(!(P.pngDpi as readonly number[]).includes(dpi))throw new Error('Use 203, 300 or 600 DPI.');
  const d=buildPrecisionDrawing(layout),scale=dpi/25.4,width=Math.round(d.widthMm*scale),height=Math.round(d.heightMm*scale),stride=Math.ceil(width/8);
  const raw=new Uint8Array((stride+1)*height);raw.fill(255);for(let y=0;y<height;y++)raw[y*(stride+1)]=0;
  const span=(y:number,from:number,to:number,ink:boolean)=>{
    if(y<0||y>=height)return;
    const lo=Math.max(0,Math.ceil(from-.5)),hi=Math.min(width,Math.ceil(to-.5));
    for(let x=lo;x<hi;x++){const pos=y*(stride+1)+1+(x>>>3),mask=1<<(7-(x&7));if(ink)raw[pos]&=~mask;else raw[pos]|=mask;}
  };
  for(const s of d.shapes) {
    if(s.rect){const r=s.rect;const top=Math.max(0,Math.ceil(r.y*scale-.5)),bottom=Math.min(height,Math.ceil((r.y+r.height)*scale-.5));for(let y=top;y<bottom;y++)span(y,r.x*scale,(r.x+r.width)*scale,s.ink);}
    else{
      const points=s.points!.map(p=>({x:p.x*scale,y:p.y*scale}));
      const top=Math.max(0,Math.ceil(Math.min(...points.map(p=>p.y))-.5)),bottom=Math.min(height,Math.ceil(Math.max(...points.map(p=>p.y))-.5));
      for(let y=top;y<bottom;y++){
        const at=y+.5,hits:number[]=[];
        for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];if((a.y<=at&&b.y>at)||(b.y<=at&&a.y>at))hits.push(a.x+(at-a.y)*(b.x-a.x)/(b.y-a.y));}
        hits.sort((a,b)=>a-b);for(let i=0;i+1<hits.length;i+=2)span(y,hits[i],hits[i+1],s.ink);
      }
    }
  }
  const header=join([u32(width),u32(height),new Uint8Array([1,0,0,0,0])]),ppm=Math.round(dpi/0.0254);
  return join([new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('pHYs',join([u32(ppm),u32(ppm),new Uint8Array([1])])),chunk('IDAT',zlibStored(raw)),chunk('IEND',new Uint8Array())]);
}
export function precisionPixelSize(layout:PrecisionLayout='label',dpi:PrecisionDpi=600) { const d=layout==='label'?P:P.sheet;return {width:Math.round(d.widthMm*dpi/25.4),height:Math.round(d.heightMm*dpi/25.4)}; }
export function precisionPreviewUri(layout:PrecisionLayout='label') { return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(createPrecisionSvg(layout)); }
