import PrecisionTools,{type Preview,type Correction} from './PrecisionTools';
import {getSupabaseClientAsync,callEdgeFunction} from '@/lib/supabase';
import {archiveNumisEdgeOriginal} from '@/lib/numisEdgeOriginal';
import {numisEdgeProcessingCopy} from '@/lib/numisEdgeInput';
export default function CoinPrecisionTools({userId,tenantId,faces,onMeasure}:{userId:string;tenantId:string;faces?:{label:string;file:Blob}[];onMeasure?:(mm:string)=>void}){
 const scope={userId,tenantId};
 const context=async()=>{const sb=await getSupabaseClientAsync();if(!sb)throw new Error('SWISH session unavailable');const check=async()=>{const {data}=await sb.auth.getUser();if(data.user?.id!==userId)throw new Error('SWISH session changed');const {data:module,error}=await sb.rpc('swish_current_module');if(error||module?.tenant_id!==tenantId||module?.niche_id!=='coins')throw new Error('Open the coin workspace first');};await check();return {sb,check};};
 const prepare=async(file:Blob):Promise<Preview>=>{const {sb,check}=await context(),signal=AbortSignal.timeout(90000),url=URL.createObjectURL(file);try{const archived=await archiveNumisEdgeOriginal(sb,scope,url,signal,check),imageDataUrl=await numisEdgeProcessingCopy(file,signal);await check();const r=await callEdgeFunction<Preview>('swish-edge-remove-background',{route:'precision_prepare',tenantId,nicheId:'coins',originalPath:archived.originalPath,imageDataUrl},sb,{signal});if(r.error||!r.data?.previewId)throw new Error(r.error?.displayMessage??'No precision preview');await check();return r.data as Preview;}finally{URL.revokeObjectURL(url);}};
 const save=async(previewId:string,points:{x:number;y:number}[]):Promise<Correction>=>{const {sb,check}=await context(),r=await callEdgeFunction<Correction>('swish-edge-remove-background',{route:'precision_save',tenantId,nicheId:'coins',previewId,points,confirm:true},sb,{signal:AbortSignal.timeout(90000)});if(r.error||!r.data?.correctionId)throw new Error(r.error?.displayMessage??'No corrected PNG');await check();return r.data as Correction;};
 return <PrecisionTools prepare={prepare} save={save} faces={faces} onMeasure={onMeasure}/>;
}
