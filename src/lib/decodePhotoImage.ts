export interface DecodedPhotoImage { image:HTMLImageElement; width:number; height:number; release:()=>void }
/** DOM decoding supports PNG export on browsers without createImageBitmap.
 * The caller owns the decode URL until release; failure always releases it. */
export function decodePhotoImage(blob:Blob):Promise<DecodedPhotoImage> {
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(blob),image=new Image();let released=false;
  const release=()=>{if(released)return;released=true;URL.revokeObjectURL(url);image.src='';};
  const finish=()=>{clearTimeout(timer);image.onload=null;image.onerror=null;};
  const fail=(reason:string)=>{finish();release();reject(new Error(reason));};
  const timer=setTimeout(()=>fail('Prepared PNG decoding timed out. Retry saving the photo.'),15000);
  image.onload=()=>{finish();if(!image.naturalWidth||!image.naturalHeight){release();reject(new Error('Prepared PNG has no decoded dimensions.'));return;}
   resolve({image,width:image.naturalWidth,height:image.naturalHeight,release});};
  image.onerror=()=>fail('Browser could not decode the prepared PNG. Retry saving the photo.');
  image.src=url;
 });
}
