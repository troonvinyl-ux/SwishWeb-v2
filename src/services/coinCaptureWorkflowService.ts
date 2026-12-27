// Coin studio: two retained faces and one optional measurement-only shutter.
export type CoinCaptureStep = 'obverse' | 'reverse' | 'precision' | '';
export interface PrecisionDiameterResult {version:'NPPS-1';diameterMm:number;basis:'optical-estimate'}
interface CoinFace {slotId:string}
export function coinFacesComplete(images:readonly CoinFace[]):boolean {
 return ['obverse','reverse'].every(id=>images.some(photo=>photo.slotId===id));
}
export function coinCaptureStep(images:readonly CoinFace[],measurements:Record<string,string>,requested=''):CoinCaptureStep {
 if(requested&&!['obverse','reverse','precision'].includes(requested))return '';
 if(requested==='obverse'||requested==='reverse')return requested;
 if(!images.some(photo=>photo.slotId==='obverse'))return 'obverse';
 if(!images.some(photo=>photo.slotId==='reverse'))return 'reverse';
 return requested==='precision'||measurements._precision_diameter_complete!=='1'?'precision':'';
}
export function precisionDiameterMeasurements(previous:Record<string,string>,result:PrecisionDiameterResult):Record<string,string> {
 if(result.version!=='NPPS-1'||result.basis!=='optical-estimate'||!Number.isFinite(result.diameterMm)||result.diameterMm<=1||result.diameterMm>=45)throw new Error('Diameter could not be measured. Keep all four label corners visible and retake, or press Done.');
 // Store numeric evidence only: never a URI, photograph, contour or preview.
 return {...previous,diameter_mm:String(result.diameterMm),_diameter_source:'NPPS-1',_precision_diameter_complete:'1'};
}
