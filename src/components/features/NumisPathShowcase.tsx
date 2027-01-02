import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getSupabaseClientAsync } from '@/lib/supabase';
type Mode = 'hidden' | 'shop' | 'premium' | 'display';
type Selection = { mode: Mode; sameListing: boolean; canBuy: boolean };
const labels: Record<Mode,string> = { hidden: 'Not shown', shop: 'Coin shop', premium: 'Premium collection', display: 'Display only' };
type Props = { tenantId: string; itemId: string; listingId: string; disabled?: boolean };

export default function NumisPathShowcase(props: Props) {
  const { user, isPlatformOwner } = useAuth();
  if (!user || !isPlatformOwner) return null;
  return <OwnerShowcase key={user.id+':'+props.tenantId+':'+props.itemId+':'+props.listingId} {...props} userId={user.id}/>;
}

function OwnerShowcase({ tenantId, itemId, listingId, userId, disabled }: Props & {userId:string}) {
  const selectId=useId(), cache=useQueryClient();
  const key=['numispath-showcase',userId,tenantId,itemId,listingId];
  const args={tenantId,itemId,listingId};
  const rpc=async (mode?:Mode):Promise<Selection>=>{
    const client=await getSupabaseClientAsync();
    if(!client) throw new Error('Shared backend is unavailable.');
    const {data:auth}=await client.auth.getSession();
    if(auth.session?.user.id!==userId) throw new Error('Workspace changed; reopen the saved listing.');
    const {data,error}=await client.functions.invoke('swish-commerce',{body:{...args,action:mode===undefined?'numispath_showcase_get':'numispath_showcase_set',...(mode===undefined?{}:{mode})}});
    if((await client.auth.getSession()).data.session?.user.id!==userId) throw new Error('Workspace changed; reopen the saved listing.');
    if(error){let message='NumisPath visibility is temporarily unavailable. Please retry.';try{const context=error.context;if(context instanceof Response){const body=await context.clone().json();if(typeof body.error==='string'&&body.error!=='Unknown Commerce action')message=body.error;}}catch{/* Keep safe fallback */}throw new Error(message);}
    if(data?.error) throw new Error(String(data.error));
    if(!data || !Object.prototype.hasOwnProperty.call(labels,data.mode) || typeof data.canBuy!=='boolean' || typeof data.sameListing!=='boolean') throw new Error('Unexpected showcase response. Reload and try again.');
    return data as Selection;
  };
  const state=useQuery({queryKey:key,queryFn:()=>rpc(),retry:false,staleTime:0});
  const [mode,setMode]=useState<Mode>('hidden');
  useEffect(()=>{if(state.data)setMode(state.data.mode)},[state.data]);
  const save=useMutation({mutationFn:(next:Mode)=>rpc(next),onSuccess:data=>{
    cache.setQueryData(key,data);
    void cache.invalidateQueries({queryKey:['numispath-showcase',userId,tenantId,itemId]});
  }});
  const locked=Boolean(disabled||state.isLoading||state.isError||save.isPending||!state.data);
  const canApply=Boolean(state.data && (mode!==state.data.mode || !state.data.sameListing) && (mode==='hidden'||mode==='display'||state.data.canBuy));
  return <section className="space-y-3 rounded-xl border border-border p-4" aria-label="NumisPath shop visibility">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Show on NumisPath</h2><a href="https://numispath.com/shop" target="_blank" rel="noopener noreferrer" className="text-sm underline">View shop</a></div>
    <p className="text-sm text-muted-foreground">Curate this saved Swish Flip coin independently of eBay. No new listing or price change.</p>
    {state.isLoading&&<p role="status">Checking showcase selection…</p>}
    {state.isError&&<div role="alert" className="space-y-2"><p className="text-sm">{state.error.message}</p><button type="button" className="btn-secondary" onClick={()=>void state.refetch()}>Retry</button></div>}
    {state.data&&<><button type="button" className="text-sm underline" disabled={save.isPending||state.isFetching} onClick={()=>void state.refetch()}>Refresh eligibility</button><p className="text-sm">Saved selection: <strong>{labels[state.data.mode]}</strong>{!state.data.sameListing?' · linked to another saved listing for this coin':''}</p>
      <label className="block text-sm font-medium" htmlFor={selectId}>NumisPath visibility</label>
      <select id={selectId} className="input-field w-full min-h-11" value={mode} disabled={locked} onChange={event=>{save.reset();setMode(event.target.value as Mode)}}>
        <option value="hidden">Not shown on NumisPath</option>
        <option value="shop" disabled={!state.data.canBuy}>Coin shop · link to eBay</option>
        <option value="premium" disabled={!state.data.canBuy}>Premium collection · link to eBay</option>
        <option value="display">Display only · no NumisPath purchase link</option>
      </select>
      {!state.data.canBuy&&<p className="text-sm text-muted-foreground">Shop and premium require a reconciled, available live eBay listing. Display-only coins can use an ended or draft listing.</p>}
      {mode==='display'&&<p className="text-sm font-medium">Display only does not end an existing eBay listing. Anyone can still buy it there until you end or revise it separately.</p>}
      {disabled&&<p className="text-sm text-muted-foreground">Save your listing edits before changing its public visibility.</p>}
      <button type="button" className="btn-secondary min-h-11" disabled={locked||!canApply} onClick={()=>save.mutate(mode)}>{save.isPending?'Saving…':'Save NumisPath visibility'}</button>
      {save.isError&&<p role="alert" className="text-sm">{save.error.message}</p>}
      {save.isSuccess&&<p role="status" className="text-sm">NumisPath selection saved. eBay unchanged.</p>}
    </>}
  </section>;
}

