import {useMemo} from 'react';
import {useTable} from '@/hooks/useSupabaseQuery';
import {projectSavedInventory,savedListingOptions} from '@/lib/savedInventory';
export function useSavedInventory(tenantId:string|null|undefined,specialists:string[]){
 const enabled=!!tenantId&&specialists.length>0;
 const items=useTable('items',{allPages:true,order:{column:'created_at',ascending:false},filter:{tenant_id:tenantId},inFilter:{specialist_id:specialists},enabled});
 const listings=useTable('listings',savedListingOptions(tenantId,specialists));
 const projected=useMemo(()=>{
  if(!tenantId||!items.data||!listings.data)return {};
  try{return {data:projectSavedInventory(items.data,listings.data,tenantId,specialists)};}
  catch(error){return {error:error instanceof Error?error:new Error('Could not read saved inventory.')};}
 },[tenantId,items.data,listings.data,specialists]);
 return {data:projected.data,error:items.error||listings.error||projected.error,isPending:enabled&&(items.isPending||listings.isPending),isFetching:items.isFetching||listings.isFetching,refetch:()=>Promise.all([items.refetch(),listings.refetch()])};
}
