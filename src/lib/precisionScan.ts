import { decodePhotoImage } from '@/lib/decodePhotoImage';
import { scannerDefaults, faceDifference, type CoinDetection, type ScanFrame } from '@/shared/intelligentScanner';
import { detectCoinFrame } from '@/services/scanner/coinDetection';
import { detectPrecisionReference, detectCoinOnPrecisionPlate, calibratedCoinDiameter } from '@/services/scanner/precisionCalibration';
import { precisionDiameterMeasurements, type PrecisionDiameterResult } from '@/services/coinCaptureWorkflowService';
/** Browser sensor adapter only: the SWISH detector, calibration and acceptance
 * rules are unchanged. The optional still is never made into PhotoEvidence. */
export async function readStill(file:Blob,limit:number):Promise<ScanFrame>{
 if(!file.size||file.size>20*1024*1024)throw new Error('Choose a photograph up to 20 MB.');
 const decoded=await decodePhotoImage(file);
 const canvas=document.createElement('canvas');
 try{
  if(Math.min(decoded.width,decoded.height)<640)throw new Error('Use a full-resolution photo, or skip the optional measurement.');
  const ratio=Math.min(1,limit/Math.max(decoded.width,decoded.height));
  canvas.width=Math.round(decoded.width*ratio);canvas.height=Math.round(decoded.height*ratio);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('Photo analysis unavailable.');
  ctx.drawImage(decoded.image,0,0,canvas.width,canvas.height);
  return {data:ctx.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height,channels:4,at:Date.now()};
 }finally{decoded.release();canvas.width=canvas.height=1;}
}
export async function measurePrecisionStill(file:Blob,printVerified:boolean):Promise<PrecisionDiameterResult>{
 if(!printVerified)throw new Error('Check both printed 0–40 mm rulers before measuring.');
 return measurePrecisionFrame(await readStill(file,640),printVerified);
}
export function measurePrecisionFrame(frame:ScanFrame,printVerified:boolean):PrecisionDiameterResult{
 if(!printVerified)throw new Error('Check both printed 0–40 mm rulers before measuring.');
 const calibration=detectPrecisionReference(frame,true,1,'captured-photo');
 const detection=calibration&&detectCoinOnPrecisionPlate(frame,calibration,scannerDefaults.minSharpness);
 const diameter=calibration&&detection?calibratedCoinDiameter(detection,calibration):null;
 if(!calibration||calibration.markerCentres.length!==4||diameter===null)throw new Error('Diameter not found. Centre the coin on the black square with all four markers visible, then retake or press Done.');
 const result:PrecisionDiameterResult={version:'NPPS-1',diameterMm:diameter,basis:'optical-estimate'};
 precisionDiameterMeasurements({},result);
 return result;
}
export async function validateAutomaticStill(file:File,live:CoinDetection):Promise<CoinDetection>{
 const frame=await readStill(file,384),d=detectCoinFrame(frame,scannerDefaults.minSharpness),t=scannerDefaults;
 if(!d||d.confidence<t.confidence||d.completeness<t.completeness||!d.focusAcceptable||d.meanLuma<45||d.exposureQuality<.65||d.reflection>t.maxReflection)throw new Error('Captured coin needs a retake. Use manual capture or steady the phone.');
 if(faceDifference(live.fingerprint,d.fingerprint)>.24)throw new Error('The photographed subject changed. Review the coin or use manual capture.');
 return d;
}
