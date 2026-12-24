import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getSupabaseClientAsync } from '@/lib/supabase';
import { prepareListingCoinUpload } from '@/lib/prepareListingCoinUpload';
interface UploadedPhoto { side: string; url: string; }
interface CoinUploadOptions { coins: boolean; userId?: string; tenantId: string | null; onPrepared: (item: Record<string, unknown>) => void; }
export function useListingPhotoUploads(itemId: string, onAdded: (urls: string[]) => void, options?: CoinUploadOptions) {
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]), [busy, setBusy] = useState(false);
  const identity = `${itemId}:${options?.userId || ''}:${options?.tenantId || ''}:${options?.coins || false}`;
  const currentItem = useRef(identity), locked = useRef(false), controller = useRef<AbortController | null>(null); currentItem.current = identity;
  const isCurrent = () => currentItem.current === identity;
  useEffect(() => { currentItem.current = identity; setPhotos([]); return () => { currentItem.current = ''; controller.current?.abort(); }; }, [identity]);
  const processCoin = async (original: string): Promise<UploadedPhoto[]> => {
    if (!options?.coins || !options.userId || !options.tenantId || !isCurrent()) throw new Error('Open your verified Numis workspace before NumisEdge preparation. Original retained.');
    const flight = new AbortController(), timer = setTimeout(() => flight.abort(), 150_000); controller.current = flight;
    return prepareListingCoinUpload({ userId: options.userId, tenantId: options.tenantId, itemId, original, signal: flight.signal, isCurrent }).then(result => {
      if (!isCurrent()) throw new Error('Listing changed. Original and processed photo remain saved.');
      options.onPrepared(result.item);
      return [{ side: 'NumisEdge · transparent PNG', url: result.transparent }, ...(result.white ? [{ side: 'NumisEdge · white PNG for eBay', url: result.white }] : [])];
    }).finally(() => { clearTimeout(timer); if (controller.current === flight) controller.current = null; });
  };
  const store = async (blob: Blob, name: string): Promise<UploadedPhoto> => {
    const client = await getSupabaseClientAsync(); if (!client || !itemId || !isCurrent()) throw new Error('Open the linked SWISH stock item before adding photos.');
    const path = `${itemId}/listing-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
    const result = await client.storage.from('item-images').upload(path, blob, { upsert: false, contentType: blob.type || 'image/jpeg' });
    if (result.error || !result.data) throw new Error(result.error?.message || 'Photo upload failed');
    return { side: name, url: client.storage.from('item-images').getPublicUrl(result.data.path).data.publicUrl };
  };
  const add = async (files: FileList | null) => {
    if (!files?.length || locked.current || !isCurrent()) return; locked.current = true; setBusy(true);
    const added: UploadedPhoto[] = [], selected: string[] = [];
    try { for (const file of Array.from(files)) {
      if (!isCurrent()) break;
      if (!file.type.startsWith('image/')) continue;
      const original = await store(file, file.name); added.push(original);
      if (options?.coins) {
        try { const processed = await processCoin(original.url); added.push(...processed); selected.push(processed[0].url); }
        catch (cause) { selected.push(original.url); if (isCurrent()) toast.warning(`${cause instanceof Error ? cause.message : 'NumisEdge unavailable.'} No legacy engine used. Retry NumisEdge from listing photos.`); }
      } else selected.push(original.url);
    } } catch (cause) { if (isCurrent()) toast.error(cause instanceof Error ? cause.message : 'Photo upload unavailable'); }
    finally { if (added.length && isCurrent()) { setPhotos(current => [...current, ...added]); onAdded(selected); toast.success(`${selected.length} photo(s) selected. Save your listing photo choices; originals are retained.`); } locked.current = false; if (isCurrent()) setBusy(false); }
  };
  const edit = async (url: string, rotation: number, brightness: number, contrast: number): Promise<string | null> => {
    if (locked.current || !isCurrent()) return null; locked.current = true; setBusy(true);
    try {
      if (options?.coins) {
        const processed = await processCoin(url);
        setPhotos(current => [...current, ...processed]);
        toast.success('NumisEdge reprocessed the original. No colour or detail edits were applied.');
        return processed[0].url;
      }
      const response = await fetch(url); if (!response.ok) throw new Error('Could not load the original photo');
      const bitmap = await createImageBitmap(await response.blob()), canvas = document.createElement('canvas'), rotated = Math.abs(rotation % 180) === 90;
      canvas.width = rotated ? bitmap.height : bitmap.width; canvas.height = rotated ? bitmap.width : bitmap.height;
      const context = canvas.getContext('2d'); if (!context) throw new Error('Photo editor is unavailable');
      context.filter = `brightness(${brightness}%) contrast(${contrast}%)`; context.translate(canvas.width / 2, canvas.height / 2); context.rotate(rotation * Math.PI / 180); context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2); bitmap.close();
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not export the edited copy')), 'image/jpeg', 0.94));
      const saved = await store(blob, 'Edited-photo.jpg'); if (!isCurrent()) return null; setPhotos(current => [...current, saved]); toast.success('Edited copy uploaded. Save the listing to attach it; the original is retained.'); return saved.url;
    } catch (cause) { if (isCurrent()) toast.error(cause instanceof Error ? cause.message : 'Could not save photo edits'); return null; }
    finally { locked.current = false; if (isCurrent()) setBusy(false); }
  };
  return { photos, busy, add, edit };
}
