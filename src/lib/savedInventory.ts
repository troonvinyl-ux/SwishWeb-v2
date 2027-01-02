/** Fast, read-only projection of the saved items and eBay listings.
 * No canonical counts, order/sales reconciliation, module activation or marketplace sync.
 * Saved states are observations; check eBay and fulfilment before marketplace actions. */
type Row=Record<string,unknown>;
type Tab='stock'|'draft'|'live'|'sold'|'archived';
export type SavedEntry={id:string;tab:Tab;item:Row;listing:Row|null;sortAt:string};
const obj=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const state=(v:unknown)=>String(v??'').trim().toLowerCase();
const external=(r:Row)=>String(r.external_listing_id??'').trim();
const live=(r:Row)=>['active','live','published'].includes(state(r.status))&&/^\d{6,20}$/.test(external(r))&&!r.ended_at&&!r.publish_claim_id;
const sold=(r:Row)=>['sold','fulfilled','completed'].includes(state(r.status));
const ended=(r:Row)=>!r.publish_claim_id&&!live(r)&&(!!r.ended_at||['ended','archived','cancelled','canceled','deleted'].includes(state(r.status)));
const attention=(r:Row)=>!ended(r)&&!sold(r)&&!live(r);
export function savedListingOptions(tenantId:string|null|undefined,specialists:readonly string[]){
 return {select:'*, items!inner(*)',allPages:true,order:{column:'created_at',ascending:false},
  filter:{tenant_id:tenantId,marketplace_id:'ebay'},
  inFilter:{'items.specialist_id':[...specialists],'items.tenant_id':tenantId?[tenantId]:[]},
  enabled:!!tenantId&&specialists.length>0};
}
export function projectSavedInventory(items:Row[],listings:Row[],tenantId:string,specialists:readonly string[]){
 const byId=new Map<string,Row>(),groups=new Map<string,Row[]>(),seen=new Set<string>();
 for(const item of items){
  if(typeof item.id!=='string'||!item.id||item.tenant_id!==tenantId||!specialists.includes(String(item.specialist_id))||byId.has(item.id))throw new Error('Saved item scope mismatch or duplicate. Refresh inventory.');
  byId.set(item.id,item);
 }
 for(const row of listings){
  const linked=obj(Array.isArray(row.items)&&row.items.length===1?row.items[0]:row.items);
  if(typeof row.id!=='string'||!row.id||seen.has(row.id)||row.tenant_id!==tenantId||row.marketplace_id!=='ebay'||typeof row.item_id!=='string'||linked.id!==row.item_id||linked.tenant_id!==tenantId||!specialists.includes(String(linked.specialist_id)))throw new Error('Saved listing scope mismatch or duplicate. Refresh inventory.');
  seen.add(row.id);
  if(!byId.has(row.item_id))throw new Error('Inventory changed during loading. Refresh inventory.');
  const {items:_,...listing}=row;
  const group=groups.get(row.item_id)||[];group.push(listing);groups.set(row.item_id,group);
 }
 const entries:SavedEntry[]=[];
 const counts={total:0,stock:0,draft:0,live:0,sold:0,archived:0};
 for(const [id,item] of byId){
  const attrs=obj(item.attributes),matched=groups.get(id)||[];
  matched.sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||''))||String(a.id).localeCompare(String(b.id)));
  // Latest observation per external listing identity, not another stock item.
  const externalSeen=new Set<string>(),observations=matched.filter(row=>{
   const key=external(row);if(!key)return true;if(externalSeen.has(key))return false;externalSeen.add(key);return true;
  });
  const active=observations.filter(live),unresolved=observations.filter(attention);
  const isSold=sold(item)||!!item.sold_at||(Number(item.quantity??1)<=1&&observations.some(sold))||(attrs._ebay_status_source==='GetItem'&&attrs._ebay_listing_status==='sold'&&String(attrs._ebay_quantity_remaining)==='0');
  const claimed=observations.find(row=>!!row.publish_claim_id);
  const ambiguous=!!claimed||active.length>1||unresolved.some(row=>!!external(row));
  const validLive=active.length===1&&!ambiguous;
  // Items with existing/uncertain marketplace references are never treated as clean stock.
  const linkedId=String(attrs._ebay_item_id??'').trim();
  const knownEnded=!!linkedId&&observations.some(row=>external(row)===linkedId&&ended(row));
  const hasMarketReference=(!!linkedId&&!knownEnded)||(['listed','active','live','published'].includes(state(item.status))&&!observations.some(ended));
  const tab:Tab=isSold?'sold':['held','bundled','wholesaled','scrapped','disposed','archived'].includes(state(item.status))?'archived':validLive?'live':active.length||unresolved.length||hasMarketReference?'draft':'stock';
  const listing=tab==='live'?active[0]:tab==='draft'?(claimed||unresolved[0]||active[0]||observations[0]||null):observations[0]||null;
  entries.push({id,tab,item,listing,sortAt:String(item.created_at||item.updated_at||'')});
  counts[tab]++;counts.total++;
 }
 return {entries,counts};
}
