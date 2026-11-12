import { useEffect, useRef, useState, type FormEvent } from 'react';

type News = { venue: string; enabled: boolean; title: string; body: string; image: string | null; image_alt: string; link_url: string; link_label: string; version: number };
type Props = { venue: 'pizza' | 'casa'; csrf: string; request: (action: string, body?: FormData | object, csrf?: string) => Promise<{ news: News; otherVersion: number }>; onDirty: (value: boolean) => void; onBusy: (value: boolean) => void };

export default function NewsEditor({ venue, csrf, request, onDirty, onBusy }: Props) {
  const [saved, setSaved] = useState<News | null>(null);
  const [draft, setDraft] = useState<News | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [applyToBoth, setApplyToBoth] = useState(false);
  const [otherVersion, setOtherVersion] = useState(0);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const dirty = !!draft && (JSON.stringify(draft) !== JSON.stringify(saved) || !!file || removeImage || applyToBoth);
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  useEffect(() => {
    if (!file) { setPreview(!removeImage && draft?.image ? '../' + draft.image : ''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, removeImage, draft?.image]);
  function restore(news: News) {
    setDraft({ ...news }); setFile(null); setRemoveImage(false); onDirty(false);
    setApplyToBoth(false);
    if (fileInput.current) fileInput.current.value = '';
  }
  async function load() {
    setBusy(true); onBusy(true); setError('');
    try { const result = await request('news&venue=' + venue); setSaved(result.news); setOtherVersion(result.otherVersion); restore(result.news); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); onBusy(false); }
  }
  useEffect(() => { void load(); }, []);
  function change(field: keyof News, value: string | boolean) {
    setDraft(current => current ? { ...current, [field]: value } : current);
    setNotice(''); setError('');
  }
  function choose(value?: File) {
    if (!value) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(value.type) || value.size > 6 * 1024 * 1024) {
      setError('Image : choisissez un fichier JPG, PNG ou WebP de 6 Mo maximum.');
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    setFile(value); setRemoveImage(false); setError(''); setNotice('');
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    if (draft.enabled && !draft.body.trim() && !preview) { setError('Texte : ajoutez un texte ou une image pour afficher l’actualité.'); return; }
    setBusy(true); onBusy(true); setError(''); setNotice('');
    try {
      const body = new FormData();
      for (const field of ['venue', 'title', 'body', 'image_alt', 'link_url', 'link_label', 'version'] as const) body.set(field, String(draft[field]));
      body.set('enabled', draft.enabled ? '1' : '0');
      body.set('remove_image', removeImage ? '1' : '0');
      if (applyToBoth) body.set('other_version', String(otherVersion));
      if (file) body.set('photo', file);
      const result = await request('save-news', body, csrf);
      setSaved(result.news); setOtherVersion(result.otherVersion); restore(result.news);
      if (applyToBoth) {
        setNotice(result.news.enabled ? 'Actualité enregistrée et visible sur les deux sites.' : 'Actualité enregistrée et masquée sur les deux sites.');
      } else {
        setNotice(result.news.enabled ? 'Actualité enregistrée et visible sur le site.' : 'Actualité enregistrée et masquée. Son contenu est conservé.');
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); onBusy(false); }
  }
  return <section className="form-panel news-editor" aria-labelledby="news-heading">
    <div className="form-heading"><h1 id="news-heading">Actualité</h1><span>{dirty ? 'Non enregistré' : saved ? saved.enabled ? 'Visible' : 'Masquée' : 'Chargement…'}</span></div>
    <p>{venue === 'pizza' ? 'Pizza Maestro' : 'La Casa di Maestro'} · Cette actualité apparaît sous la photo d’accueil, pour tous les visiteurs.</p>
    {draft && <form onSubmit={save}>
      <fieldset disabled={busy}>
        <label className="news-visibility"><input type="checkbox" checked={draft.enabled} onChange={e => change('enabled', e.target.checked)} />Afficher l’actualité</label>
        <small>La désactivation conserve votre contenu. Enregistrez pour appliquer le changement.</small>
        <label className="news-visibility"><input type="checkbox" checked={applyToBoth} aria-describedby="news-apply-both-help" onChange={e => { setApplyToBoth(e.target.checked); setNotice(''); }} />Appliquer aux deux sites</label>
        <small id="news-apply-both-help">Si tu coches cette case, l’enregistrement remplace aussi l’actualité de l’autre établissement, avec la même visibilité.</small>
        <label>Titre<input value={draft.title} maxLength={120} required={draft.enabled} onChange={e => change('title', e.target.value)} /></label>
        <label>Texte<textarea value={draft.body} maxLength={2000} rows={6} onChange={e => change('body', e.target.value)} /></label>
        <label>Image (facultative)<input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => choose(e.target.files?.[0])} /><small>JPG, PNG ou WebP · 6 Mo et 24 mégapixels maximum.</small></label>
        {preview && <div className="news-admin-image"><img src={preview} alt="Aperçu de l’image choisie" /><button type="button" onClick={() => { setFile(null); setRemoveImage(!!saved?.image); if (fileInput.current) fileInput.current.value = ''; setNotice(''); }}>Retirer l’image</button></div>}
        <label>Description de l’image<input value={draft.image_alt} maxLength={255} required={!!preview} onChange={e => change('image_alt', e.target.value)} /><small>Décrivez les informations utiles de l’image.</small></label>
        <label>Lien (facultatif)<input type="url" value={draft.link_url} maxLength={2048} required={!!draft.link_label} placeholder="https://…" onChange={e => change('link_url', e.target.value)} /></label>
        <label>Texte du bouton<input value={draft.link_label} maxLength={60} required={!!draft.link_url} onChange={e => change('link_label', e.target.value)} /></label>
      </fieldset>
      <div className="form-actions"><button type="button" disabled={busy || !dirty} onClick={() => { if (saved && window.confirm('Annuler les modifications de l’actualité ?')) { restore(saved); setError(''); setNotice('Modifications annulées.'); } }}>Annuler</button><button className="primary" disabled={busy || !dirty}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
    </form>}
    {error && <p ref={errorRef} tabIndex={-1} className="error" role="alert">{error} <button type="button" disabled={busy} onClick={() => { if (!dirty || window.confirm('Abandonner les modifications et recharger l’actualité ?')) void load(); }}>Recharger</button></p>}
    {notice && <p className="success" role="status">{notice}</p>}
  </section>;
}
