import { useEffect, useRef, useState } from 'react';
import { getAnalysis, retryAnalysis } from './fragmentPhotos.mjs';

const labels = { not_requested: 'Not analyzed yet', queued: 'Waiting for analysis', running: 'Analyzing photo', complete: 'Analysis complete', failed: 'Analysis needs attention' };
const pending = status => ['queued', 'running'].includes(status);

export default function PhotoAnalysis({ photo }) {
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const request = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    let timer;
    const read = async () => {
      try {
        const result = await getAnalysis(photo.id, controller.signal);
        if (controller.signal.aborted) return;
        setAnalysis(result); setError('');
        if (pending(result.status)) timer = setTimeout(read, 5000);
      } catch (e) { if (!controller.signal.aborted) setError(e.message); }
    };
    read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [photo.id, refresh]);

  const retry = async () => {
    if (retrying || pending(analysis?.status ?? photo.analysisStatus)) return;
    request.current?.abort();
    setRetrying(true); setError('');
    try {
      await retryAnalysis(photo.id);
      setAnalysis(current => current ? { ...current, status: 'queued', attempts: 0, error: null } : current);
    } catch (e) { setError(e.message); }
    finally { setRetrying(false); setRefresh(value => value + 1); }
  };
  const download = () => {
    const blob = new Blob([JSON.stringify(analysis, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${photo.id}-analysis.json`;
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const context = analysis?.output?.context;
  const metadata = analysis?.output?.metadata;
  const status = analysis?.status ?? photo.analysisStatus;
  const busy = retrying || pending(status);
  const actionLabel = retrying ? 'Queuing...' : pending(status) ? 'Analysis in progress' : status === 'complete' ? 'Reanalyze image' : status === 'not_requested' ? 'Analyze image' : 'Retry analysis';
  const categories = context?.suggested_categories?.filter(value => typeof value === 'string') ?? [];
  return <section className="photo-analysis" aria-label="Photo analysis">
    <div className="photo-analysis__header">
      <h3>Photo analysis</h3>
      <span className="analysis-status" data-status={status} role="status">{retrying ? 'Queuing analysis' : labels[status] ?? 'Loading analysis...'}</span>
    </div>
    <div className="photo-actions photo-analysis__actions">
      {['complete', 'failed', 'not_requested', 'queued', 'running'].includes(status) && <button type="button" className="memory-button memory-button--primary" disabled={busy} onClick={retry}>{actionLabel}</button>}
      {analysis?.output && <button type="button" className="memory-button" onClick={download}>Download analysis</button>}
    </div>
    <p className="muted">{photo.autoCategory ? 'Automatic categorization is enabled for this photo.' : 'Your chosen fragment is kept when analysis suggests another category.'}</p>
    {busy && <p className="muted">{analysis?.output ? 'Showing the previous results while a fresh analysis runs. This view updates when it finishes.' : 'Analysis runs in the background. This view updates automatically.'}</p>}
    {analysis?.error && <p role="status">{status === 'failed' ? 'Analysis could not finish. You can retry it below.' : 'The last attempt did not finish. Another attempt is queued.'}</p>}
    {error && <p role="alert">{error} <button type="button" className="memory-button" onClick={() => setRefresh(value => value + 1)}>Refresh analysis</button></p>}
    {context?.caption && <p className="photo-analysis__caption">{context.caption}</p>}
    {context?.events?.length > 0 && <div className="photo-analysis__events">
      <h4>Likely occasions</h4>
      <ul>{context.events.map((event, index) => <li key={`${event.label}-${index}`}>
        <strong>{event.label}</strong> ({event.likelihood}) — {event.evidence.join('; ')}
      </li>)}</ul>
    </div>}
    <dl>
      {analysis?.suggestedCategoryId && <><dt>Suggested category</dt><dd>{analysis.suggestedCategoryId}</dd></>}
      {categories.length > 0 && <><dt>Related categories</dt><dd>{categories.join(', ')}</dd></>}
      {context?.objects?.length > 0 && <><dt>Objects</dt><dd>{context.objects.join(', ')}</dd></>}
      {context?.activities?.length > 0 && <><dt>Activities</dt><dd>{context.activities.join(', ')}</dd></>}
      {context?.uncertainties?.length > 0 && <><dt>Uncertainties</dt><dd>{context.uncertainties.join('; ')}</dd></>}
      {context?.visible_text?.length > 0 && <><dt>Visible text</dt><dd>{context.visible_text.join(', ')}</dd></>}
      {metadata?.captured_at_local && <><dt>Captured</dt><dd>{metadata.captured_at_local.replace('T', ' ')} {metadata.utc_offset ?? '(timezone unknown)'}</dd></>}
      {metadata?.camera_model && <><dt>Camera</dt><dd>{[metadata.camera_make, metadata.camera_model].filter(Boolean).join(' ')}</dd></>}
    </dl>
    {analysis?.output && <details className="photo-analysis__raw"><summary>Full analysis data</summary><pre>{JSON.stringify(analysis.output, null, 2)}</pre></details>}
  </section>;
}
