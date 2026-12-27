// SWISH Studio live scanner contract. Pure local processing; never a segmentation model.
export type ScanPoint = [number, number];
export interface ScanBox { x:number; y:number; width:number; height:number }
export interface ScanFrame { data:Uint8Array|Uint8ClampedArray; width:number; height:number; channels:3|4; at:number; orientation?:string }
export interface CoinDetection {
 frameWidth:number; frameHeight:number; at:number; confidence:number; centre:ScanPoint; box:ScanBox; contour:ScanPoint[]; diameterPx:number;
 occupancy:number; centreDistance:number; completeness:number; sharpness:number; gradient:number; focusAcceptable:boolean;
 meanLuma:number; reflection:number; exposureQuality:number; fingerprint:number[]; latencyMs:number;
}
export interface ScanCapabilities { liveFrames:boolean; zoom:boolean; minZoom:number; maxZoom:number; qualityMaxZoom:number; currentZoom:number; focus:boolean; focusPoint?:boolean; torch:boolean; fullResolution:boolean; adapter:string; exposure?:boolean; minExposure?:number; maxExposure?:number; currentExposure?:number }
export interface ScanThresholds { confidence:number; completeness:number; minSize:number; maxSize:number; targetSize:number; centreTolerance:number; minSharpness:number; maxReflection:number; maxMotion:number; stabilityMs:number; frameIntervalMs:number; zoomSettleMs:number }
export const scannerDefaults:ScanThresholds={confidence:.78,completeness:.98,minSize:.60,maxSize:.85,targetSize:.72,centreTolerance:.16,minSharpness:24,maxReflection:.22,maxMotion:.045,stabilityMs:1000,frameIntervalMs:160,zoomSettleMs:350};
export const scannerThresholdRanges:Record<keyof ScanThresholds,[number,number]>={confidence:[.70,.95],completeness:[.95,1],minSize:[.45,.70],maxSize:[.78,.94],targetSize:[.65,.80],centreTolerance:[.07,.22],minSharpness:[12,160],maxReflection:[.05,.30],maxMotion:[.015,.08],stabilityMs:[800,1800],frameIntervalMs:[100,300],zoomSettleMs:[250,1400]};
export function safeScannerThresholds(raw:Partial<ScanThresholds>={}):ScanThresholds {
 const value={...scannerDefaults};for(const key of Object.keys(value) as Array<keyof ScanThresholds>){const v=raw[key],range=scannerThresholdRanges[key];if(typeof v==='number'&&Number.isFinite(v))value[key]=Math.min(range[1],Math.max(range[0],v));}
 value.targetSize=Math.max(value.minSize+.02,Math.min(value.maxSize-.02,value.targetSize));return value;
}
export type ScanStage='SEARCHING'|'COIN DETECTED'|'AUTO ZOOM'|'CENTRING'|'FOCUSING'|'STABILITY LOCK'|'CAPTURE'|'REVERSE'|'PROCESSING'|'RESULTS';
export interface ScanLock { stage:ScanStage; since:number|null; previous:CoinDetection|null; frames:number; progress:number; ready:boolean; instruction:string; motion:number; changedAt:number }
export function emptyScanLock():ScanLock{return {stage:'SEARCHING',since:null,previous:null,frames:0,progress:0,ready:false,instruction:'Point your camera at a coin',motion:1,changedAt:0};}
export function faceDifference(a:number[],b:number[]):number {if(a.length!==b.length||!a.length)return 1;return a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;}
export function scanMotion(a:CoinDetection|null,b:CoinDetection):number {if(!a)return 1;return Math.max(Math.hypot(a.centre[0]-b.centre[0],a.centre[1]-b.centre[1]),Math.abs(a.occupancy-b.occupancy)*.5,faceDifference(a.fingerprint,b.fingerprint)*.4);}
export function advanceScanLock(old:ScanLock,d:CoinDetection|null,t:ScanThresholds,now:number,zoomSettling=false,reverseBlocked=false):ScanLock {
 const motion=d?scanMotion(old.previous,d):1,continuous=d&&old.previous&&now-old.previous.at<=Math.max(450,t.frameIntervalMs*2.5);
 let stage:ScanStage='SEARCHING',instruction='Point your camera at a coin',eligible=false;
 if(reverseBlocked){stage='REVERSE';instruction='Turn coin over';}
 else if(d&&d.confidence>=t.confidence){stage='COIN DETECTED';
  if(d.completeness<t.completeness||d.occupancy>t.maxSize){stage='AUTO ZOOM';instruction='Move your phone slightly further away';}
  else if(d.occupancy<t.minSize){stage='AUTO ZOOM';instruction='Move your phone closer';}
  else if(d.centreDistance>t.centreTolerance){stage='CENTRING';instruction='Centre your coin';}
  else if(zoomSettling){stage='FOCUSING';instruction='Adjusting focus';}
  else if(!d.focusAcceptable||d.sharpness<t.minSharpness){stage='FOCUSING';instruction='Too blurry';}
  else if(d.meanLuma<45){stage='FOCUSING';instruction='Add light';}
  else if(d.exposureQuality<.65||d.reflection>t.maxReflection){stage='FOCUSING';instruction='Use softer light';}
  else {stage='STABILITY LOCK';instruction='Keep steady';eligible=Boolean(continuous)&&motion<t.maxMotion;}
 }
 const since=eligible?(old.since??now):null,progress=since===null?0:Math.min(1,(now-since)/t.stabilityMs),frames=eligible?old.frames+1:0;
 return {stage,since,previous:d,frames,progress,ready:progress===1&&frames>=4,instruction,motion,changedAt:old.stage===stage?old.changedAt:now};
}
export const scannerInitialZoom=3.5;
/** One introductory zoom only. After acquisition or ANY user zoom, ownership
 * stays with the user for this camera opening, even across missing/reverse frames. */
export function nextAutomaticZoom(d:CoinDetection,c:ScanCapabilities,t:ScanThresholds,handedOff=false):number|null {
 if(handedOff||!c.liveFrames||!c.zoom||d.confidence<Math.min(t.confidence,.65)||d.centreDistance>t.centreTolerance*1.4||d.exposureQuality<.45||d.box.width*d.box.height>.62)return null;
 const upper=Math.min(c.maxZoom,c.qualityMaxZoom);
 if(!Number.isFinite(upper)||!Number.isFinite(c.minZoom)||upper<c.minZoom||!Number.isFinite(c.currentZoom))return null;
 const target=Math.max(c.minZoom,Math.min(upper,scannerInitialZoom));
 // Never zoom out automatically, and never calculate zoom from fluctuating coin size.
 return target-c.currentZoom>.015?target:null;
}
export const scannerZoomRampMs=240;
/** Shared ease-in/out for real camera controls. Never scales the displayed image. */
export function scannerZoomAt(initial:number,target:number,progress:number):number {
 const p=Math.max(0,Math.min(1,progress)),eased=p*p*(3-2*p);
 return initial+(target-initial)*eased;
}
/** Image and live preview are centred cover planes, not a fictitious CSS camera zoom. */
export function sensorToPreview(p:ScanPoint,source:{width:number;height:number},view:{width:number;height:number}):ScanPoint {
 const scale=Math.max(view.width/source.width,view.height/source.height);
 return [(p[0]*source.width*scale-(source.width*scale-view.width)/2)/view.width,(p[1]*source.height*scale-(source.height*scale-view.height)/2)/view.height];
}
export interface ScanCaptureMetadata {
 version:'swish-live-coin-v1'; originalWidth:number; originalHeight:number; centre:ScanPoint; box:ScanBox; contour:ScanPoint[];
 diameterPx:number; confidence:number; orientation:string; cameraCrop:{previewWidth:number;previewHeight:number;mappingReliable:boolean;zoom:number;photoBounds?:{originX:number;originY:number;width:number;height:number}};
 sharpness:number; exposureQuality:number; capturedAt:number; liveDetectedAt:number; calibration?:ScanCalibration; backgroundRemovalMs?:number;
}
export interface ScanCalibration { version:'NPPS-1'; observedAt:number; imageUri?:string; imageWidth:number; imageHeight:number; imageToMm:number[]; reprojectionPx:number; printVerified:boolean; zoom:number; cameraKey:string; markerCentres:ScanPoint[]; diameterMm?:number; basis:'optical-estimate'; }
export function calibrationGeometryValid(c:ScanCalibration,now:number,zoom:number,cameraKey:string):boolean {return c.printVerified&&now-c.observedAt<400&&Math.abs(c.zoom-zoom)<.005&&c.cameraKey===cameraKey&&c.reprojectionPx<=2;}
