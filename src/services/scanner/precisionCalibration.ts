import { precisionLabel } from '@/constants/precisionLabel';
import { precisionMarkerCodes, rotateMarker, markerDistance } from '@/services/precisionLabelService';
import { homography, project, insidePolygon } from '@/shared/smartStudio';
import { detectCoinFrame } from './coinDetection';
import type { ScanFrame, ScanPoint, ScanCalibration, CoinDetection } from '@/shared/intelligentScanner';
interface Marker {id:number;centre:ScanPoint;corners:ScanPoint[];rotation:number}
/** Decode the EXISTING custom NPPS-1 dictionary, not ArUco. Fail closed unless four unique borders and payloads agree. */
export function detectPrecisionReference(f:ScanFrame,printVerified:boolean,zoom:number,cameraKey:string):ScanCalibration|null {
 const strict=decodePrecisionReference(f,printVerified,zoom,cameraKey,65);
 if(strict||cameraKey!=='captured-photo')return strict;
 // Real thermal print can be dark grey, not black, under warm light or exposure.
 // Keep the live scanner fast; retry only on a bounded, temporary still.
 // Each pass independently decodes all four unique payloads and validates geometry.
 const candidates=[85,105,125,145].map(threshold=>decodePrecisionReference(f,printVerified,zoom,cameraKey,threshold)).filter((c):c is ScanCalibration=>c!==null);
 if(!candidates.length)return null;
 candidates.sort((a,b)=>a.reprojectionPx-b.reprojectionPx);
 const best=candidates[0];
 // Reject inconsistent marker locations rather than accepting an accidental code.
 if(candidates.some(c=>c.markerCentres.some((p,i)=>Math.hypot((p[0]-best.markerCentres[i][0])*f.width,(p[1]-best.markerCentres[i][1])*f.height)>2)))return null;
 return best;
}
function decodePrecisionReference(f:ScanFrame,printVerified:boolean,zoom:number,cameraKey:string,threshold:number):ScanCalibration|null {
 const {width:w,height:h,data,channels:k}=f,n=w*h,black=new Uint8Array(n),seen=new Uint8Array(n),queue=new Int32Array(n),markers:Marker[]=[];
 for(let i=0;i<n;i++)black[i]=(.2126*data[i*k]+.7152*data[i*k+1]+.0722*data[i*k+2])<threshold?1:0;
 for(let seed=0;seed<n;seed++){
  if(!black[seed]||seen[seed])continue;let a=0,b=1;queue[0]=seed;seen[seed]=1;let l=w,r=0,t=h,bot=0;const corners:ScanPoint[]=[[w+h,w+h],[-w-h,w+h],[-w-h,-w-h],[w+h,-w-h]];
  while(a<b){const i=queue[a++],x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);bot=Math.max(bot,y);
   if(x+y<corners[0][0]+corners[0][1])corners[0]=[x,y];if(x-y>corners[1][0]-corners[1][1])corners[1]=[x,y];if(x+y>corners[2][0]+corners[2][1])corners[2]=[x,y];if(y-x>corners[3][1]-corners[3][0])corners[3]=[x,y];
   for(const j of [i-1,i+1,i-w,i+w])if(j>=0&&j<n&&!seen[j]&&black[j]&&Math.abs(j%w-x)<=1){seen[j]=1;queue[b++]=j;}
  }
  const bw=r-l+1,bh=bot-t+1;if(bw<9||bh<9||bw>Math.min(w,h)*.20||bh>Math.min(w,h)*.20||bw/bh<.5||bw/bh>2||l<2||t<2||r>w-3||bot>h-3)continue;
  try{
   const map=homography([[0,0],[6,0],[6,6],[0,6]],corners),cells:number[]=[];let border=0;
   for(let y=0;y<6;y++)for(let x=0;x<6;x++){const p=project(map,x+.5,y+.5),xx=Math.round(p[0]),yy=Math.round(p[1]),v=black[Math.max(0,Math.min(n-1,yy*w+xx))];if(x===0||y===0||x===5||y===5)border+=v;else cells.push(v?0:1);}
   if(border<19)continue;const code=cells.reduce((value,white,i)=>value|(white<<i),0),matches:Array<{id:number;rotation:number}>=[];
   for(let id=0;id<4;id++){let candidate=precisionMarkerCodes[id];for(let rotation=0;rotation<4;rotation++){if(markerDistance(candidate,code)<=1)matches.push({id,rotation});candidate=rotateMarker(candidate);}}
   if(matches.length!==1)continue;const match=matches[0];markers.push({...match,centre:[(l+r)/2/w,(t+bot)/2/h],corners:corners.map(p=>[p[0]/w,p[1]/h])});
  }catch{/* Degenerate or occluded target rejected. */}
 }
 if(markers.length!==4||new Set(markers.map(m=>m.id)).size!==4)return null;markers.sort((a,b)=>a.id-b.id);
 try{
  const anchors=precisionLabel.anchors.map(a=>[a.x,a.y] as ScanPoint),imageToMm=homography(markers.map(m=>m.centre),anchors),mmPerPixel=65/Math.max(1,Math.hypot((markers[1].centre[0]-markers[0].centre[0])*w,(markers[1].centre[1]-markers[0].centre[1])*h));
  let maxError=0;markers.forEach(m=>{const anchor=anchors[m.id],expected:ScanPoint[]=[[anchor[0]-2.25,anchor[1]-2.25],[anchor[0]+2.25,anchor[1]-2.25],[anchor[0]+2.25,anchor[1]+2.25],[anchor[0]-2.25,anchor[1]+2.25]];m.corners.forEach((p,i)=>{const q=project(imageToMm,...p),e=expected[(i-m.rotation+4)%4];maxError=Math.max(maxError,Math.hypot(q[0]-e[0],q[1]-e[1])/mmPerPixel);});});
  if(maxError>2)return null;
  return {version:'NPPS-1',observedAt:f.at,imageWidth:w,imageHeight:h,imageToMm,reprojectionPx:maxError,printVerified,zoom,cameraKey,markerCentres:markers.map(m=>m.centre),basis:'optical-estimate'};
 }catch{return null;}
}
/** Exact current NPPS-1 square, used by both the live overlay and still-photo analysis. */
export function precisionSquareCorners(c:ScanCalibration):ScanPoint[] {
 const inverse=homography(precisionLabel.anchors.map(a=>[a.x,a.y] as ScanPoint),c.markerCentres),s=precisionLabel.square;
 return ([[s.x,s.y],[s.x+s.width,s.y],[s.x+s.width,s.y+s.height],[s.x,s.y+s.height]] as ScanPoint[]).map(p=>project(inverse,...p));
}
/** Rectify ONLY an analysis copy of the black square. Rulers, marker payloads,
 * lettering and the square rim cannot compete with the actual coin. */
export function detectCoinOnPrecisionPlate(f:ScanFrame,c:ScanCalibration,minSharpness:number):CoinDetection|null {
 try{
  if(c.imageWidth!==f.width||c.imageHeight!==f.height)return null;
  const inverse=homography(precisionLabel.anchors.map(a=>[a.x,a.y] as ScanPoint),c.markerCentres),s=precisionLabel.square,inset=.75,span=s.width-2*inset;
  const corners=precisionSquareCorners(c);
  if(corners.some(p=>p.some(value=>!Number.isFinite(value)||value<0||value>1)))return null;
  const side=Math.max(96,Math.min(320,Math.round(Math.min(f.width,f.height)*.8))),data=new Uint8Array(side*side*f.channels);
  const map=(p:ScanPoint):ScanPoint=>project(inverse,s.x+inset+p[0]*span,s.y+inset+p[1]*span);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
   const p=map([(x+.5)/side,(y+.5)/side]),xx=Math.max(0,Math.min(f.width-1,Math.floor(p[0]*f.width))),yy=Math.max(0,Math.min(f.height-1,Math.floor(p[1]*f.height)));
   const source=(yy*f.width+xx)*f.channels,offset=(y*side+x)*f.channels;
   for(let k=0;k<f.channels;k++)data[offset+k]=f.data[source+k];
  }
  const d=detectCoinFrame({...f,width:side,height:side,data},minSharpness);if(!d)return null;
  const contour=d.contour.map(map),centre=map(d.centre);
  if(!insidePolygon(centre[0],centre[1],corners)||Math.hypot(d.centre[0]-.5,d.centre[1]-.5)>.32)return null;
  const x=Math.min(...contour.map(p=>p[0])),y=Math.min(...contour.map(p=>p[1])),right=Math.max(...contour.map(p=>p[0])),bottom=Math.max(...contour.map(p=>p[1]));
  const diameterPx=Math.max((right-x)*f.width,(bottom-y)*f.height);
  return {...d,frameWidth:f.width,frameHeight:f.height,centre,box:{x,y,width:right-x,height:bottom-y},contour,diameterPx,occupancy:diameterPx/Math.min(f.width,f.height),centreDistance:Math.hypot((centre[0]-.5)*f.width,(centre[1]-.5)*f.height)/Math.min(f.width,f.height)};
 }catch{return null;}
}
export function calibratedCoinDiameter(d:CoinDetection,c:ScanCalibration):number|null {
 if(!c.printVerified||c.reprojectionPx>2||d.confidence<.7||!d.focusAcceptable||d.completeness<.98||d.contour.length<16)return null;
 const pts=d.contour.map(p=>project(c.imageToMm,...p)),s=precisionLabel.square;
 if(pts.some(p=>p[0]<=s.x+.5||p[0]>=s.x+s.width-.5||p[1]<=s.y+.5||p[1]>=s.y+s.height-.5))return null;
 let max=0;for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++)max=Math.max(max,Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]));
 return max>1&&max<60?Number(max.toFixed(2)):null;
}
