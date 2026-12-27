import type { CoinDetection, ScanFrame, ScanPoint } from '@/shared/intelligentScanner';
const median=(a:number[])=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)]??0;};
const overlap=(a:CoinDetection,b:CoinDetection)=>{const x=Math.max(a.box.x,b.box.x),y=Math.max(a.box.y,b.box.y),r=Math.min(a.box.x+a.box.width,b.box.x+b.box.width),bot=Math.min(a.box.y+a.box.height,b.box.y+b.box.height),area=Math.max(0,r-x)*Math.max(0,bot-y);return area/Math.max(.00001,a.box.width*a.box.height+b.box.width*b.box.height-area);};
/** Local nested-background separation + connected silhouettes. No AI, circular mask or network.
 * The image border can be paper/desk while the coin rests on a black plate. Probe both,
 * rather than merging plate, rulers and coin into one foreground object. */
export function detectCoinFrame(frame:ScanFrame,minSharpness=24):CoinDetection|null {
 const started=Date.now(),{width:w,height:h,data,channels:k}=frame,n=w*h;
 if(w<32||h<32||w>640||h>640||data.length!==n*k)return null;
 const grey=new Float32Array(n),border=[[] as number[],[] as number[],[] as number[]],interior:number[]=[];
 for(let i=0;i<n;i++){grey[i]=.2126*data[i*k]+.7152*data[i*k+1]+.0722*data[i*k+2];const x=i%w,y=Math.floor(i/w);if((x<4||x>w-5||y<4||y>h-5)&&i%3===0)for(let c=0;c<3;c++)border[c].push(data[i*k+c]);else if(x>w*.08&&x<w*.92&&y>h*.08&&y<h*.92&&x%4===0&&y%4===0)interior.push(i);}
 const backgrounds:number[][]=[border.map(median)];interior.sort((a,b)=>grey[a]-grey[b]);
 for(const percentile of [.08,.50,.88]){const at=Math.floor((interior.length-1)*percentile),indices=interior.slice(Math.max(0,at-24),at+25),colour=[0,1,2].map(c=>median(indices.map(i=>data[i*k+c])));if(indices.length&&backgrounds.every(bg=>Math.hypot(...colour.map((v,c)=>v-bg[c]))>24))backgrounds.push(colour);}
 const raw=new Uint8Array(n),mask=new Uint8Array(n),seen=new Uint8Array(n),queue=new Int32Array(n),candidates:CoinDetection[]=[];
 for(const bg of backgrounds){
  raw.fill(0);mask.fill(0);seen.fill(0);
  for(let i=0;i<n;i++)raw[i]=Math.hypot(data[i*k]-bg[0],data[i*k+1]-bg[1],data[i*k+2]-bg[2])/Math.sqrt(3)>24?1:0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let votes=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)votes+=raw[(y+dy)*w+x+dx];mask[y*w+x]=votes>=5?1:0;}
  for(let seed=0;seed<n;seed++){
   if(!mask[seed]||seen[seed])continue;let head=0,tail=1;queue[0]=seed;seen[seed]=1;let l=w,r=0,top=h,bottom=0,sx=0,sy=0;
   while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);bottom=Math.max(bottom,y);sx+=x;sy+=y;for(const j of [i-1,i+1,i-w,i+w])if(j>=0&&j<n&&!seen[j]&&mask[j]&&Math.abs(j%w-x)<=1){seen[j]=1;queue[tail++]=j;}}
   const bw=r-l+1,bh=bottom-top+1,fill=tail/(bw*bh),ratio=bw/bh,short=Math.min(w,h),diameter=Math.max(bw,bh);
   // A frame-spanning label is never a provisional coin to zoom towards.
   // Small square/irregular coins remain supported; no circle is imposed on their contour.
   if(tail<90||bw<12||bh<12||ratio<.45||ratio>2.2||fill<.43||diameter>short*1.15||l<=2||top<=2||r>=w-3||bottom>=h-3||tail>n*.62||(fill>.92&&diameter>short*.65))continue;
   const cx=sx/tail,cy=sy/tail,radii=new Float32Array(72),outline:Array<ScanPoint|null>=Array(72).fill(null);
   let sum=0,dark=0,bright=0,count=0,lap=0,lap2=0,gradient=0;
   for(let a=0;a<tail;a++){const i=queue[a],x=i%w,y=Math.floor(i/w),edge=!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w];
    if(edge){const angle=Math.atan2(y-cy,x-cx),bin=Math.min(71,Math.floor((angle+Math.PI)/(2*Math.PI)*72)),rad=Math.hypot(x-cx,y-cy);if(rad>radii[bin]){radii[bin]=rad;outline[bin]=[x/w,y/h];}}
    // Eroded foreground only: sharp printed rulers cannot provide coin focus evidence.
    if(x<l+2||x>r-2||y<top+2||y>bottom-2||!mask[i-2]||!mask[i+2]||!mask[i-2*w]||!mask[i+2*w])continue;
    const v=grey[i],q=grey[i-1]+grey[i+1]+grey[i-w]+grey[i+w]-4*v;sum+=v;dark+=v<18?1:0;bright+=v>248?1:0;lap+=q;lap2+=q*q;gradient+=Math.abs(grey[i+1]-grey[i-1])+Math.abs(grey[i+w]-grey[i-w]);count++;
   }
   if(count<30)continue;
   const contour=outline.filter((p):p is ScanPoint=>p!==null),coverage=contour.length/72,sharpness=Math.max(0,lap2/count-(lap/count)**2),detail=gradient/count,mean=sum/count;
   // A black plate containing a small detailed coin is still mostly featureless darkness.
   if(detail<.8||sharpness<1.5||mean<20||dark/count>.38||coverage<.75)continue;
   let gap=0,maxGap=0;for(let i=0;i<144;i++){gap=outline[i%72]?0:gap+1;maxGap=Math.max(maxGap,gap);}
   const completeness=maxGap<=5?1:.7,centre:ScanPoint=[cx/w,cy/h],centreDistance=Math.hypot((cx-w/2)/short,(cy-h/2)/short);
   const confidence=Math.max(0,Math.min(.96,.38+Math.min(.25,fill*.29)+coverage*.19+Math.min(.14,detail/35)));
   const fingerprint:number[]=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++){const xx=Math.min(r,Math.round(l+(x+.5)*bw/8)),yy=Math.min(bottom,Math.round(top+(y+.5)*bh/8));fingerprint.push((grey[yy*w+xx]-mean)/255);}
   const candidate:CoinDetection={frameWidth:w,frameHeight:h,at:frame.at,confidence,centre,box:{x:l/w,y:top/h,width:bw/w,height:bh/h},contour,diameterPx:diameter,occupancy:diameter/short,centreDistance,completeness,sharpness,gradient:detail,focusAcceptable:sharpness>=minSharpness,meanLuma:mean,reflection:bright/count,exposureQuality:Math.max(0,Math.min(1,1-bright/count*2-dark/count*.5)),fingerprint,latencyMs:Date.now()-started};
   const duplicate=candidates.findIndex(value=>overlap(value,candidate)>.65);
   if(duplicate<0)candidates.push(candidate);else if(candidate.confidence>candidates[duplicate].confidence)candidates[duplicate]=candidate;
  }
 }
 candidates.sort((a,b)=>(b.confidence-b.centreDistance*.15)-(a.confidence-a.centreDistance*.15));
 if(candidates.length>1&&candidates[1].confidence>candidates[0].confidence-.04&&candidates[1].occupancy>candidates[0].occupancy*.6)return null;
 return candidates[0]?{...candidates[0],latencyMs:Date.now()-started}:null;
}
/** Smoothing is display/control-only; raw metrics still govern capture readiness. */
export function smoothTracking(previous:CoinDetection|null,next:CoinDetection|null):CoinDetection|null {
 if(!next)return null;if(!previous||next.at-previous.at>450||Math.hypot(previous.centre[0]-next.centre[0],previous.centre[1]-next.centre[1])>.18)return next;
 const lerp=(a:number,b:number)=>a*.65+b*.35;
 const box={x:lerp(previous.box.x,next.box.x),y:lerp(previous.box.y,next.box.y),width:lerp(previous.box.width,next.box.width),height:lerp(previous.box.height,next.box.height)};
 // Keep the displayed contour attached to its smoothed box, not the jittering raw outline.
 const contour=next.contour.map(([x,y]):ScanPoint=>[box.x+(x-next.box.x)/Math.max(.00001,next.box.width)*box.width,box.y+(y-next.box.y)/Math.max(.00001,next.box.height)*box.height]);
 return {...next,contour,centre:[lerp(previous.centre[0],next.centre[0]),lerp(previous.centre[1],next.centre[1])],box,occupancy:lerp(previous.occupancy,next.occupancy),centreDistance:lerp(previous.centreDistance,next.centreDistance)};
}
