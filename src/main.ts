import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { resolveTextAnchor } from './anchoring';
import { parseAnnotationExport } from './imports';
import 'highlight.js/styles/github.css';
import './style.css';

declare const __READER_DOCUMENTS__: { id: string; title: string }[];
type Annotation = {
  id: string; documentId: string; sourceHash: string; quote: string; prefix: string; suffix: string;
  section: string; start: number; end: number; color: Color; note: string; createdAt: string; updatedAt: string; deletedAt?: string | null;
};
type Color = 'yellow' | 'green' | 'blue' | 'pink' | 'orange';
const colors: Color[] = ['yellow', 'green', 'blue', 'pink', 'orange'];
const colorNames: Record<Color, string> = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink', orange: 'Orange' };
const readerDocuments = __READER_DOCUMENTS__;
const selectedDocumentId = localStorage.getItem('reader-document');
let documentId = readerDocuments.some((item) => item.id === selectedDocumentId) ? selectedDocumentId! : readerDocuments[0]?.id ?? 'system_design_notes.md';
let documentTitle = readerDocuments.find((item) => item.id === documentId)?.title ?? documentId.replace(/\.md$/i, '');
const root = document.querySelector<HTMLDivElement>('#app')!;

root.innerHTML = `
  <header class="topbar">
    <button class="icon-button mobile-only" id="menu-toggle" aria-label="Open table of contents">☰</button>
    <a class="brand" href="${import.meta.env.BASE_URL}"><span class="brand-mark">SD</span><span>System Design <small>Study Reader</small></span></a>
    <div class="top-actions">
      <label class="search-box" aria-label="Search document"><span>⌕</span><input id="search" type="search" placeholder="Search this document" /><kbd>⌘ K</kbd></label>
      <button class="icon-button" id="font-decrease" title="Decrease font size" aria-label="Decrease font size">A<span>−</span></button>
      <button class="icon-button" id="font-increase" title="Increase font size" aria-label="Increase font size">A<span>+</span></button>
      <button class="icon-button" id="theme-toggle" title="Toggle theme" aria-label="Toggle theme">◐</button>
      <button class="account-button" id="account-button">Local mode</button>
      <a class="source-link" href="https://github.com/bantiya/System-Design/blob/main/system_design_notes.md" target="_blank" rel="noreferrer">Original ↗</a>
    </div>
  </header>
  <div class="layout">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-head"><div><span class="eyebrow">YOUR LIBRARY</span><h2>Study notes</h2></div><button class="icon-button mobile-only" id="menu-close" aria-label="Close table of contents">×</button></div>
      <div class="doc-card"><div class="doc-icon">⌘</div><div class="doc-card-copy"><div class="doc-picker"><button type="button" class="doc-picker-trigger" id="document-picker-button" aria-haspopup="listbox" aria-expanded="false" aria-controls="document-picker-menu"><span id="document-picker-label"></span><span class="doc-picker-chevron" aria-hidden="true">⌄</span></button><div class="doc-picker-menu" id="document-picker-menu" role="listbox" aria-label="Choose a document" hidden>${readerDocuments.map((item) => `<button type="button" class="doc-option" role="option" data-document-id="${escapeHtml(item.id)}" aria-selected="${item.id === documentId}"><span class="doc-option-glyph" aria-hidden="true">▤</span><span class="doc-option-name">${escapeHtml(item.title)}</span><span class="doc-option-check" aria-hidden="true">✓</span></button>`).join('')}</div></div><small id="source-rev">Loading source…</small></div><span class="status-dot" title="Available locally"></span></div>
      <div class="toc-heading"><span>CONTENTS</span><button id="toc-collapse" class="text-button">Collapse</button></div>
      <nav id="toc" aria-label="Table of contents"></nav>
      <div class="sidebar-bottom"><span class="local-icon">●</span><span>Saved on this device</span><button id="import-menu" class="text-button">Import</button><button id="export-menu" class="text-button">Export</button><input id="import-file" type="file" accept="application/json,.json" hidden /></div>
    </aside>
    <main class="main-column">
      <div class="reader-toolbar"><div class="breadcrumb"><span>LIBRARY</span><span>/</span><strong id="active-document-name"></strong></div><div class="toolbar-actions"><button class="pill active" id="reader-mode">Read</button><button class="pill" id="revision-mode">Revision <span id="annotation-count">0</span></button></div></div>
      <div id="search-results" class="search-results" hidden></div>
      <section id="reader" class="reader" aria-live="polite"><div class="loading"><span class="spinner"></span><p>Opening your notes…</p></div></section>
      <section id="revision" class="revision" hidden></section>
      <footer class="reader-footer"><span>Made for focused learning</span><button id="clear-local" class="text-button">Clear local data</button></footer>
    </main>
  </div>
  <div id="selection-toolbar" class="selection-toolbar" hidden role="toolbar" aria-label="Highlight selection"></div>
  <div id="note-dialog" class="dialog-backdrop" hidden><form class="note-dialog"><div class="dialog-title"><strong id="note-title">Add a note</strong><button type="button" id="note-close" class="icon-button" aria-label="Close">×</button></div><p id="note-quote" class="quote-preview"></p><label for="note-color">Highlight color</label><select id="note-color">${colors.map((color) => `<option value="${color}">${colorNames[color]}</option>`).join('')}</select><label for="note-input">Your note <span>optional</span></label><textarea id="note-input" rows="3" placeholder="Add a thought to remember…"></textarea><div class="dialog-actions"><button type="button" class="button-danger" id="note-delete" hidden>Delete</button><span class="dialog-spacer"></span><button type="button" class="button-secondary" id="note-cancel">Cancel</button><button type="submit" class="button-primary">Save highlight</button></div></form></div>
  <div id="import-dialog" class="dialog-backdrop" hidden><section class="note-dialog"><div class="dialog-title"><strong>Import annotations</strong><button type="button" id="import-close" class="icon-button" aria-label="Close">×</button></div><p id="import-summary" class="quote-preview"></p><div id="import-preview" class="import-preview"></div><div class="dialog-actions"><button type="button" class="button-secondary" id="import-cancel">Cancel</button><button type="button" class="button-primary" id="import-merge">Merge annotations</button></div></section></div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div><div id="annotation-tooltip" class="annotation-tooltip" role="tooltip" hidden></div>`;

const reader = document.querySelector<HTMLElement>('#reader')!;
const toc = document.querySelector<HTMLElement>('#toc')!;
const revision = document.querySelector<HTMLElement>('#revision')!;
const toolbar = document.querySelector<HTMLElement>('#selection-toolbar')!;
const dialog = document.querySelector<HTMLElement>('#note-dialog')!;
const noteForm = dialog.querySelector('form')!;
let annotations: Annotation[] = [];
let sourceHash = 'local';
let pendingQuote = '';
let pendingRange: [number, number] | null = null;
let editingId: string | null = null;
let newColor: Color = 'yellow';
let stagedImport: Annotation[] = [];
let reattachingId: string | null = null;
let ownerScope = 'anonymous';
let supabase: SupabaseClient | null = null;
let signedInUser: User | null = null;
let syncTimer = 0;
let syncing = false;
let syncFailures = 0;
const syncConflicts = new Map<string, { local: Annotation; remote: Annotation }>();
let collapsed = false;
let currentMode: 'reader' | 'revision' = 'reader';
let readerScrollY = 0;
let noteDialogBaseline: { note: string; color: Color } = { note: '', color: 'yellow' };
let searchMatches: HTMLElement[] = [];
let toastTimer = 0;

const dbPromises = new Map<string, Promise<IDBDatabase>>();
function getDb(): Promise<IDBDatabase> {
  const name = `system-design-reader:${ownerScope}`;
  let pending = dbPromises.get(name);
  if (!pending) {
    pending = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('annotations', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    dbPromises.set(name, pending);
  }
  return pending;
}
async function readAll(): Promise<Annotation[]> {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('annotations').objectStore('annotations').getAll();
    request.onsuccess = () => resolve(request.result.filter((item: Annotation) => item.documentId === documentId && !item.deletedAt));
    request.onerror = () => reject(request.error);
  });
}
async function save(annotation: Annotation): Promise<void> {
  const db = await getDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction('annotations', 'readwrite').objectStore('annotations').put(annotation);
    request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
  });
  if (signedInUser) scheduleSync();
}
async function remove(id: string): Promise<void> {
  const db = await getDb();
  const item = annotations.find((annotation) => annotation.id === id);
  if (item) {
    const tombstone = { ...item, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await save(tombstone);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction('annotations', 'readwrite').objectStore('annotations').delete(id);
    request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
  });
  if (signedInUser) scheduleSync();
}
async function readAllRecords(): Promise<Annotation[]> {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('annotations').objectStore('annotations').getAll();
    request.onsuccess = () => resolve(request.result.filter((item: Annotation) => item.documentId === documentId));
    request.onerror = () => reject(request.error);
  });
}

function slug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}
const md: MarkdownIt = new MarkdownIt({
  html: false, linkify: true, typographer: false,
  highlight(code: string, language: string): string {
    if (language && hljs.getLanguage(language)) {
      try { return `<pre class="hljs"><code>${hljs.highlight(code, { language }).value}</code></pre>`; } catch { /* use escaped fallback */ }
    }
    return `<pre class="hljs"><code>${escapeHtml(code)}</code></pre>`;
  },
});
const baseHeading = md.renderer.rules.heading_open ?? ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options));
md.renderer.rules.heading_open = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const inline = tokens[index + 1];
  const text = inline?.children?.filter((child) => child.type === 'text' || child.type === 'code_inline').map((child) => child.content).join('') ?? '';
  const slugs = (env as { slugs?: Map<string, number> }).slugs ?? new Map<string, number>();
  (env as { slugs?: Map<string, number> }).slugs = slugs;
  const base = slug(text); const count = slugs.get(base) ?? 0; slugs.set(base, count + 1);
  token.attrSet('id', count ? `${base}-${count}` : base);
  return baseHeading(tokens, index, options, env, self);
};

function getTextNodes(): { node: Text; start: number; end: number }[] {
  const walker = document.createTreeWalker(reader, NodeFilter.SHOW_TEXT, {
    acceptNode(node) { return node.parentElement?.closest('script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
  });
  const nodes: { node: Text; start: number; end: number }[] = [];
  let pos = 0; let node: Node | null;
  while ((node = walker.nextNode())) { const textNode = node as Text; nodes.push({ node: textNode, start: pos, end: pos + textNode.data.length }); pos += textNode.data.length; }
  return nodes;
}
function textContent(): string { return getTextNodes().map(({ node }) => node.data).join(''); }
function sectionFor(position: number): string {
  const nodes = getTextNodes();
  const target = nodes.find((item) => position >= item.start && position <= item.end)?.node;
  const heading = target?.parentElement?.closest('h1,h2,h3,h4,h5,h6') ?? null;
  const before = [...reader.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')].filter((h) => h.compareDocumentPosition(target ?? reader) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1);
  return heading?.id || before?.id || 'system-design';
}
function wrapOffsets(start: number, end: number, annotation: Annotation): boolean {
  if (start < 0 || end <= start) return false;
  const nodes = getTextNodes();
  const affected = nodes.filter((item) => item.end > start && item.start < end);
  if (!affected.length) return false;
  const totalText = nodes.map(({ node }) => node.data).join('');
  if (totalText.slice(start, end) !== annotation.quote) return false;
  for (const item of [...affected].reverse()) {
    const localStart = Math.max(0, start - item.start);
    const localEnd = Math.min(item.node.data.length, end - item.start);
    const range = document.createRange();
    range.setStart(item.node, localStart); range.setEnd(item.node, localEnd);
    const mark = document.createElement('mark');
    mark.className = `annotation-mark color-${annotation.color}${annotation.note.trim() ? ' has-note' : ''}`;
    mark.dataset.annotationId = annotation.id;
    mark.setAttribute('tabindex', '0'); mark.setAttribute('role', 'button');
    mark.setAttribute('aria-label', `${colorNames[annotation.color]} highlight${annotation.note ? `: ${annotation.note}` : ''}`);
    if (annotation.note.trim()) mark.dataset.note = annotation.note;
    try { range.surroundContents(mark); } catch { const fragment = range.extractContents(); mark.append(fragment); range.insertNode(mark); }
  }
  return true;
}
function resolve(annotation: Annotation): [number, number] | null {
  return resolveTextAnchor(textContent(), annotation);
}
function renderMarks(): void {
  reader.querySelectorAll('.annotation-mark').forEach((mark) => mark.replaceWith(...Array.from(mark.childNodes)));
  annotations.forEach((annotation) => { const range = resolve(annotation); if (range) wrapOffsets(range[0], range[1], annotation); });
  updateCount();
}
function updateCount(): void { document.querySelector('#annotation-count')!.textContent = String(annotations.length); }
function showToast(message: string): void {
  const toast = document.querySelector<HTMLElement>('#toast')!; toast.textContent = message; toast.classList.add('visible');
  window.clearTimeout(toastTimer); toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2600);
}
function noteDialogIsDirty(): boolean {
  return document.querySelector<HTMLTextAreaElement>('#note-input')!.value.trim() !== noteDialogBaseline.note
    || document.querySelector<HTMLSelectElement>('#note-color')!.value !== noteDialogBaseline.color;
}
function closeNoteDialogIfClean(): void { if (!noteDialogIsDirty()) { dialog.hidden = true; editingId = null; } }
function showAnnotationTooltip(mark: HTMLElement): void {
  const item = annotations.find((annotation) => annotation.id === mark.dataset.annotationId);
  if (!item?.note.trim()) return;
  const tooltip = document.querySelector<HTMLElement>('#annotation-tooltip')!;
  tooltip.textContent = item.note;
  tooltip.hidden = false;
  const rect = mark.getBoundingClientRect();
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - tooltip.offsetWidth - 12));
  let top = rect.top - tooltip.offsetHeight - 10;
  if (top < 12) top = Math.min(window.innerHeight - tooltip.offsetHeight - 12, rect.bottom + 10);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${Math.max(12, top)}px`;
}
function hideAnnotationTooltip(): void { document.querySelector<HTMLElement>('#annotation-tooltip')!.hidden = true; }
function showToolbar(): void {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !reader.contains(selection.anchorNode) || !reader.contains(selection.focusNode)) return;
  const range = selection.getRangeAt(0); pendingQuote = selection.toString();
  if (!pendingQuote.trim()) return;
  const before = range.cloneRange(); before.selectNodeContents(reader); before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length; pendingRange = [start, start + pendingQuote.length];
  const rect = range.getBoundingClientRect();
  toolbar.innerHTML = reattachingId ? `<button class="toolbar-note" data-action="reattach">Attach saved note here</button><button class="toolbar-cancel" data-action="cancel" aria-label="Cancel">×</button>` : `${colors.map((color) => `<button class="color-swatch swatch-${color}" data-color="${color}" aria-label="Highlight ${colorNames[color]}" title="${colorNames[color]}"></button>`).join('')}<span class="tool-divider"></span><button class="toolbar-note" data-action="note">＋ Note</button><button class="toolbar-cancel" data-action="cancel" aria-label="Cancel">×</button>`;
  toolbar.hidden = false;
  toolbar.style.left = `${Math.min(Math.max(12, rect.left + rect.width / 2 - 132), window.innerWidth - 276)}px`;
  toolbar.style.top = `${Math.max(12, rect.top + window.scrollY - 54)}px`;
}
function openNote(annotation?: Annotation): void {
  editingId = annotation?.id ?? null;
  if (annotation) { pendingQuote = annotation.quote; const range = resolve(annotation); pendingRange = range; }
  document.querySelector('#note-title')!.textContent = annotation ? 'Edit highlight' : 'Add a note';
  document.querySelector('#note-quote')!.textContent = `“${pendingQuote}”`;
  (document.querySelector('#note-input') as HTMLTextAreaElement).value = annotation?.note ?? '';
  (document.querySelector('#note-color') as HTMLSelectElement).value = annotation?.color ?? newColor;
  noteDialogBaseline = { note: annotation?.note ?? '', color: annotation?.color ?? newColor };
  document.querySelector<HTMLButtonElement>('#note-delete')!.hidden = !annotation;
  dialog.hidden = false; (document.querySelector('#note-input') as HTMLTextAreaElement).focus();
}
function makeAnnotation(color: Color, note: string): Annotation | null {
  if (!pendingRange) return null;
  const [start, end] = pendingRange; const text = textContent();
  return { id: crypto.randomUUID(), documentId, sourceHash, quote: text.slice(start, end), prefix: text.slice(Math.max(0, start - 48), start), suffix: text.slice(end, end + 48), section: sectionFor(start), start, end, color, note, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}
async function createHighlight(color: Color): Promise<void> {
  if (annotations.some((item) => { const range = resolve(item); return pendingRange && range && range[0] < pendingRange[1] && range[1] > pendingRange[0]; })) { showToast('That passage overlaps a saved highlight. Select a different passage.'); toolbar.hidden = true; return; }
  const annotation = makeAnnotation(color, ''); if (!annotation) return;
  annotations.push(annotation); await save(annotation); toolbar.hidden = true; renderMarks(); showToast('Highlight saved on this device');
}
function renderToc(): void {
  const headings = [...reader.querySelectorAll<HTMLElement>('h1,h2,h3')];
  toc.innerHTML = headings.map((heading) => `<a class="toc-link level-${heading.tagName.toLowerCase()}" href="#${heading.id}" data-target="${heading.id}">${heading.textContent}</a>`).join('');
  toc.querySelectorAll<HTMLAnchorElement>('a').forEach((link) => link.addEventListener('click', () => { document.querySelector('#sidebar')!.classList.remove('open'); }));
  const observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (!visible) return;
    toc.querySelectorAll('.toc-link').forEach((link) => link.classList.toggle('active', (link as HTMLElement).dataset.target === (visible.target as HTMLElement).id));
  }, { rootMargin: '-15% 0px -75% 0px' });
  headings.forEach((heading) => observer.observe(heading));
}
function renderRevision(): void {
  const grouped = new Map<string, Annotation[]>();
  annotations.forEach((item) => grouped.set(item.section, [...(grouped.get(item.section) ?? []), item]));
  const unresolved = annotations.filter((item) => !resolve(item));
  const headingText = new Map([...reader.querySelectorAll<HTMLElement>('h1,h2,h3,h4')].map((h) => [h.id, h.textContent ?? h.id]));
  revision.innerHTML = annotations.length || syncConflicts.size ? `<div class="revision-head"><div><span class="eyebrow">YOUR SAVED PASSAGES</span><h1>Revision notes</h1><p>Review the ideas you marked while reading.</p></div><button class="button-secondary" id="export-md">Export Markdown</button></div><div class="revision-filters"><input id="revision-search" type="search" placeholder="Filter saved passages" aria-label="Filter saved passages"><select id="revision-color-filter" aria-label="Filter by highlight color"><option value="all">All colors</option>${colors.map((color) => `<option value="${color}">${colorNames[color]}</option>`).join('')}</select></div>${[...grouped.entries()].map(([section, items]) => `<section class="revision-group"><h2><a href="#${section}" data-jump="${section}">${headingText.get(section) ?? section} ↗</a></h2>${items.map((item) => `<article class="revision-card" data-color="${item.color}"><span class="revision-color color-${item.color}"></span><blockquote>${escapeHtml(item.quote)}</blockquote>${item.note ? `<p>${escapeHtml(item.note)}</p>` : ''}<div class="revision-actions"><a href="#${item.section}" data-jump="${item.section}">Go to passage</a><button data-edit="${item.id}">Edit</button><button data-delete="${item.id}">Delete</button></div></article>`).join('')}</section>`).join('')}${unresolved.length ? `<section class="unresolved-group"><h2>Needs reattachment</h2><p>These passages could not be matched safely to the current source.</p>${unresolved.map((item) => `<article class="revision-card" data-color="${item.color}"><span class="revision-color color-${item.color}"></span><blockquote>${escapeHtml(item.quote)}</blockquote>${item.note ? `<p>${escapeHtml(item.note)}</p>` : ''}<div class="revision-actions"><button data-reattach="${item.id}">Reattach passage</button><button data-delete="${item.id}">Delete</button></div></article>`).join('')}</section>` : ''}${syncConflicts.size ? `<section class="unresolved-group"><h2>Sync conflicts</h2><p>The edits differ between this device and the account. Choose which copy to keep.</p>${[...syncConflicts.entries()].map(([id, pair]) => `<article class="revision-card conflict-card"><strong>On this device</strong><blockquote>${escapeHtml(pair.local.quote)}</blockquote>${pair.local.note ? `<p>${escapeHtml(pair.local.note)}</p>` : ''}<strong>In your account</strong><blockquote>${escapeHtml(pair.remote.quote)}</blockquote>${pair.remote.note ? `<p>${escapeHtml(pair.remote.note)}</p>` : ''}<div class="revision-actions"><button data-keep-local="${id}">Keep this device copy</button><button data-keep-cloud="${id}">Keep account copy</button></div></article>`).join('')}</section>` : ''}` : `<div class="empty-state"><div class="empty-icon">✦</div><h2>No revision notes yet</h2><p>Select a passage in the reader and choose a color to save it here.</p><button class="button-primary" id="empty-read">Back to reading</button></div>`;
  revision.querySelectorAll<HTMLElement>('[data-jump]').forEach((link) => link.addEventListener('click', () => setMode('reader')));
  revision.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((button) => button.addEventListener('click', () => { const item = annotations.find((a) => a.id === button.dataset.edit); if (item) openNote(item); }));
  revision.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach((button) => button.addEventListener('click', () => deleteAnnotation(button.dataset.delete!)));
  revision.querySelectorAll<HTMLButtonElement>('[data-reattach]').forEach((button) => button.addEventListener('click', () => { reattachingId = button.dataset.reattach!; setMode('reader'); showToast('Select the correct passage, then choose Attach saved note here.'); }));
  revision.querySelectorAll<HTMLButtonElement>('[data-keep-local]').forEach((button) => button.addEventListener('click', async () => { const pair = syncConflicts.get(button.dataset.keepLocal!); if (!pair) return; pair.local.updatedAt = new Date().toISOString(); syncConflicts.delete(button.dataset.keepLocal!); await save(pair.local); renderRevision(); scheduleSync(); }));
  revision.querySelectorAll<HTMLButtonElement>('[data-keep-cloud]').forEach((button) => button.addEventListener('click', async () => { const pair = syncConflicts.get(button.dataset.keepCloud!); if (!pair) return; syncConflicts.delete(button.dataset.keepCloud!); await save(pair.remote); annotations = await readAll(); renderMarks(); renderRevision(); scheduleSync(); }));
  const applyRevisionFilter = (): void => { const query = revision.querySelector<HTMLInputElement>('#revision-search')?.value.trim().toLowerCase() ?? ''; const color = revision.querySelector<HTMLSelectElement>('#revision-color-filter')?.value ?? 'all'; revision.querySelectorAll<HTMLElement>('.revision-card:not(.conflict-card)').forEach((card) => { const matchesText = (card.textContent ?? '').toLowerCase().includes(query); const matchesColor = color === 'all' || card.dataset.color === color; card.hidden = !(matchesText && matchesColor); }); };
  revision.querySelector<HTMLInputElement>('#revision-search')?.addEventListener('input', applyRevisionFilter);
  revision.querySelector<HTMLSelectElement>('#revision-color-filter')?.addEventListener('change', applyRevisionFilter);
  revision.querySelector('#empty-read')?.addEventListener('click', () => setMode('reader'));
  revision.querySelector('#export-md')?.addEventListener('click', exportMarkdown);
}
function escapeHtml(value: string): string { return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!); }
function setMode(mode: 'reader' | 'revision'): void {
  if (mode === 'revision' && currentMode === 'reader') readerScrollY = window.scrollY;
  currentMode = mode; reader.hidden = mode !== 'reader'; revision.hidden = mode !== 'revision';
  document.querySelector('#reader-mode')!.classList.toggle('active', mode === 'reader'); document.querySelector('#revision-mode')!.classList.toggle('active', mode === 'revision');
  if (mode === 'revision') renderRevision();
  else if (readerScrollY) requestAnimationFrame(() => window.scrollTo({ top: readerScrollY, behavior: 'instant' }));
}
async function deleteAnnotation(id: string): Promise<void> { await remove(id); annotations = annotations.filter((item) => item.id !== id); renderMarks(); if (currentMode === 'revision') renderRevision(); showToast('Highlight deleted'); }
type CloudRow = { id: string; user_id: string; document_id: string; source_hash: string; quote: string; prefix: string; suffix: string; section: string; start_offset: number; end_offset: number; color: Color; note: string; created_at: string; updated_at: string; deleted_at: string | null };
function toCloud(item: Annotation): Omit<CloudRow, 'user_id'> { return { id: item.id, document_id: item.documentId, source_hash: item.sourceHash, quote: item.quote, prefix: item.prefix, suffix: item.suffix, section: item.section, start_offset: item.start, end_offset: item.end, color: item.color, note: item.note, created_at: item.createdAt, updated_at: item.updatedAt, deleted_at: item.deletedAt ?? null }; }
function fromCloud(row: CloudRow): Annotation { return { id: row.id, documentId: row.document_id, sourceHash: row.source_hash, quote: row.quote, prefix: row.prefix, suffix: row.suffix, section: row.section, start: row.start_offset, end: row.end_offset, color: row.color, note: row.note, createdAt: row.created_at, updatedAt: row.updated_at, deletedAt: row.deleted_at }; }
function sameData(a: Annotation, b: Annotation): boolean { return a.quote === b.quote && a.prefix === b.prefix && a.suffix === b.suffix && a.color === b.color && a.note === b.note && (a.deletedAt ?? null) === (b.deletedAt ?? null); }
function currentSection(): string {
  const headings = [...reader.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')];
  return headings.filter((heading) => heading.getBoundingClientRect().top <= 125).at(-1)?.id ?? headings[0]?.id ?? 'system-design';
}
function positionKey(suffix: string): string { return `reader-position:${ownerScope}:${documentId}:${suffix}`; }
async function syncReadingState(): Promise<void> {
  if (!supabase || !signedInUser) return;
  const { data, error } = await supabase.from('reading_state').select('*').eq('document_id', documentId).maybeSingle();
  if (error) throw error;
  const localScroll = Number(localStorage.getItem(positionKey('scroll')) ?? '0');
  const localUpdated = localStorage.getItem(positionKey('updated'));
  const localState = { user_id: signedInUser.id, document_id: documentId, last_section: localStorage.getItem(positionKey('section')) ?? currentSection(), scroll_y: localScroll, updated_at: localUpdated ?? new Date().toISOString() };
  if (!data) {
    if (localUpdated) { const { error: insertError } = await supabase.from('reading_state').insert(localState); if (insertError) throw insertError; }
    return;
  }
  if (!localUpdated || data.updated_at >= localUpdated) {
    localStorage.setItem(positionKey('scroll'), String(data.scroll_y));
    localStorage.setItem(positionKey('section'), String(data.last_section ?? ''));
    localStorage.setItem(positionKey('updated'), data.updated_at);
    window.scrollTo({ top: data.scroll_y, behavior: 'instant' });
    return;
  }
  const { data: updated, error: updateError } = await supabase.from('reading_state').update(localState).eq('document_id', documentId).eq('updated_at', data.updated_at).select('document_id');
  if (updateError) throw updateError;
  if (!updated?.length) throw new Error('Reading position changed on another device. Reconnect to load it.');
}
function setSyncState(label: string, state: string): void { const button = document.querySelector<HTMLButtonElement>('#account-button')!; button.textContent = label; button.dataset.state = state; }
function scheduleSync(delay?: number): void {
  if (!signedInUser || !supabase) return;
  window.clearTimeout(syncTimer); setSyncState('Syncing…', 'syncing');
  syncTimer = window.setTimeout(() => { void syncNow(); }, delay ?? 650);
}
async function syncNow(): Promise<void> {
  if (!signedInUser || !supabase || syncing || !navigator.onLine) { if (!navigator.onLine && signedInUser) setSyncState('Offline', 'offline'); return; }
  syncing = true; setSyncState('Syncing…', 'syncing');
  try {
    const { data: remoteRows, error } = await supabase.from('annotations').select('*').eq('document_id', documentId);
    if (error) throw error;
    const remote = new Map((remoteRows as CloudRow[]).map((row) => [row.id, fromCloud(row)]));
    const local = (await readAllRecords()).filter((item) => item.documentId === documentId);
    for (const item of local) {
      const cloud = remote.get(item.id);
      if (!cloud) {
        const { error: insertError } = await supabase.from('annotations').insert({ ...toCloud(item), user_id: signedInUser.id });
        if (insertError) throw insertError;
        continue;
      }
      if (sameData(item, cloud)) continue;
      if (item.updatedAt === cloud.updatedAt) { syncConflicts.set(item.id, { local: item, remote: cloud }); continue; }
      if (item.updatedAt > cloud.updatedAt) {
        const { data: updated, error: updateError } = await supabase.from('annotations').update({ ...toCloud(item), user_id: signedInUser.id }).eq('id', item.id).eq('updated_at', cloud.updatedAt).select('id');
        if (updateError) throw updateError;
        if (!updated?.length) { syncConflicts.set(item.id, { local: item, remote: cloud }); continue; }
      } else {
        syncConflicts.set(item.id, { local: item, remote: cloud });
      }
    }
    for (const [id, item] of remote) if (!local.some((candidate) => candidate.id === id)) await save(item);
    annotations = await readAll(); renderMarks(); if (currentMode === 'revision') renderRevision();
    await syncReadingState();
    syncFailures = 0;
    if (syncConflicts.size) { setSyncState('Resolve conflicts', 'error'); if (currentMode === 'revision') renderRevision(); }
    else setSyncState('Synced', 'synced');
  } catch (error) {
    setSyncState('Sync issue', 'error'); showToast(error instanceof Error ? error.message : 'Sync failed');
    if (!syncConflicts.size && syncFailures < 6) { syncFailures++; scheduleSync(Math.min(30_000, 800 * 2 ** syncFailures)); }
  }
  finally { syncing = false; }
}
async function useSignedInUser(user: User | null): Promise<void> {
  if (!user) {
    signedInUser = null; ownerScope = 'anonymous'; annotations = await readAll(); renderMarks(); setSyncState(supabase ? 'Sign in to sync' : 'Local mode', 'local');
    if (currentMode === 'revision') renderRevision(); return;
  }
  const localAnonymous = await readAll();
  signedInUser = user; ownerScope = user.id;
  annotations = await readAll(); renderMarks();
  const savedScroll = localStorage.getItem(positionKey('scroll')); if (savedScroll) window.scrollTo({ top: Number(savedScroll), behavior: 'instant' });
  setSyncState('Syncing…', 'syncing');
  try {
    const { data, error } = await supabase!.from('annotations').select('*').eq('document_id', documentId);
    if (error) throw error;
    const remoteIds = new Set((data as CloudRow[]).map((row) => row.id));
    if (localAnonymous.length) {
      const merge = confirm(`You have ${localAnonymous.length} annotation${localAnonymous.length === 1 ? '' : 's'} saved locally. Merge them into ${user.email ?? 'your account'} for cross-device access? Existing account records will not be overwritten.`);
      if (merge) for (const item of localAnonymous) if (!remoteIds.has(item.id)) await save(item);
    }
    await syncNow();
  } catch (error) { setSyncState('Sync issue', 'error'); showToast(error instanceof Error ? error.message : 'Could not load account annotations'); }
}
async function initializeCloud(): Promise<void> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) { setSyncState('Local mode', 'local'); return; }
  supabase = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const { data, error } = await supabase.auth.getSession();
  if (error) { setSyncState('Sign-in issue', 'error'); showToast(error.message); }
  await useSignedInUser(data.session?.user ?? null);
  supabase.auth.onAuthStateChange((_event, session) => { void useSignedInUser(session?.user ?? null); });
}
function download(name: string, content: string, type: string): void { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href); }
function exportJson(): void { download(`${documentId.replace(/\.md$/i, '')}-annotations.json`, JSON.stringify({ version: 1, documentId, exportedAt: new Date().toISOString(), annotations }, null, 2), 'application/json'); }
function exportMarkdown(): void { const content = `# ${documentTitle} — Revision Notes\n\n${annotations.map((a) => `## ${a.section}\n\n> ${a.quote.replace(/\n/g, '\n> ')}\n\n${a.note ? `${a.note}\n\n` : ''}[Open passage](#${a.section}) · ${colorNames[a.color]}\n`).join('\n')}`; download(`${documentId.replace(/\.md$/i, '')}-revision-notes.md`, content, 'text/markdown'); }
function search(query: string): void {
  reader.querySelectorAll('.search-hit').forEach((mark) => mark.replaceWith(...Array.from(mark.childNodes)));
  searchMatches = []; const resultPanel = document.querySelector<HTMLElement>('#search-results')!;
  if (!query.trim()) { resultPanel.hidden = true; return; }
  const lower = query.toLowerCase(); const nodes = getTextNodes(); const fullText = nodes.map(({ node }) => node.data).join('');
  const offsets: number[] = []; let from = 0; while ((from = fullText.toLowerCase().indexOf(lower, from)) >= 0 && offsets.length < 200) { offsets.push(from); from += Math.max(1, lower.length); }
  offsets.reverse().forEach((start) => {
    const end = start + query.length;
    const affected = getTextNodes().filter((item) => item.end > start && item.start < end);
    const marks: HTMLElement[] = [];
    for (const item of [...affected].reverse()) {
      const range = document.createRange(); range.setStart(item.node, Math.max(0, start - item.start)); range.setEnd(item.node, Math.min(item.node.data.length, end - item.start));
      const mark = document.createElement('mark'); mark.className = 'search-hit';
      try { range.surroundContents(mark); marks.push(mark); } catch { /* leave this segment searchable */ }
    }
    if (marks.length) searchMatches.push(...marks.reverse());
  });
  resultPanel.hidden = false; resultPanel.innerHTML = offsets.length ? `<strong>${offsets.length} match${offsets.length === 1 ? '' : 'es'}</strong><span>Press Enter to jump through results</span><button class="text-button" id="clear-search">Clear</button>` : `<strong>No matches</strong><button class="text-button" id="clear-search">Clear</button>`;
  resultPanel.querySelector('#clear-search')?.addEventListener('click', () => { (document.querySelector<HTMLInputElement>('#search')!).value = ''; search(''); });
  if (searchMatches[0]) searchMatches[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function initialize(): Promise<void> {
  try {
    reader.innerHTML = '<div class="loading"><span class="spinner"></span><p>Opening your notes…</p></div>';
    const selected = readerDocuments.find((item) => item.id === documentId);
    documentTitle = selected?.title ?? documentId.replace(/\.md$/i, '');
    updateDocumentPicker();
    document.querySelector<HTMLElement>('#active-document-name')!.textContent = documentId;
    document.querySelector<HTMLAnchorElement>('.source-link')!.href = `https://github.com/bantiya/System-Design/blob/main/${encodeURIComponent(documentId)}`;
    const response = await fetch(`${import.meta.env.BASE_URL}${documentId}`);
    if (!response.ok) throw new Error(`Source returned ${response.status}`);
    const markdown = await response.text();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(markdown));
    sourceHash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
    const raw = md.render(markdown, { slugs: new Map<string, number>() });
    reader.innerHTML = DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
    reader.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((link) => { const href = link.getAttribute('href')!; if (href.startsWith('#')) return; try { link.href = new URL(href, response.url).href; if (!link.href.startsWith(location.origin)) { link.target = '_blank'; link.rel = 'noreferrer'; } } catch { /* keep sanitized link */ } });
    document.querySelector('#source-rev')!.textContent = `Source · ${sourceHash}`;
    annotations = await readAll(); renderToc(); renderMarks();
    const savedPosition = localStorage.getItem(positionKey('scroll')); readerScrollY = Number(savedPosition ?? 0); if (!location.hash && savedPosition) window.scrollTo({ top: readerScrollY, behavior: 'instant' });
  } catch (error) {
    reader.innerHTML = `<div class="error-state"><h2>Couldn’t load the notes</h2><p>${escapeHtml(error instanceof Error ? error.message : 'Unknown error')}</p><button class="button-secondary" onclick="location.reload()">Try again</button></div>`;
  }
}

function updateDocumentPicker(): void {
  document.querySelector<HTMLElement>('#document-picker-label')!.textContent = documentTitle;
  document.querySelectorAll<HTMLButtonElement>('.doc-option').forEach((option) => option.setAttribute('aria-selected', String(option.dataset.documentId === documentId)));
}
function closeDocumentPicker(returnFocus = false): void {
  document.querySelector<HTMLElement>('#document-picker-menu')!.hidden = true;
  document.querySelector<HTMLButtonElement>('#document-picker-button')!.setAttribute('aria-expanded', 'false');
  if (returnFocus) document.querySelector<HTMLButtonElement>('#document-picker-button')!.focus();
}
function openDocumentPicker(): void {
  const menu = document.querySelector<HTMLElement>('#document-picker-menu')!;
  menu.hidden = false;
  document.querySelector<HTMLButtonElement>('#document-picker-button')!.setAttribute('aria-expanded', 'true');
  menu.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
}
async function switchDocument(nextDocumentId: string): Promise<void> {
  if (!readerDocuments.some((item) => item.id === nextDocumentId) || nextDocumentId === documentId) return;
  localStorage.setItem(positionKey('scroll'), String(window.scrollY));
  localStorage.setItem(positionKey('section'), currentSection());
  localStorage.setItem(positionKey('updated'), new Date().toISOString());
  window.clearTimeout(syncTimer);
  documentId = nextDocumentId;
  localStorage.setItem('reader-document', documentId);
  documentTitle = readerDocuments.find((item) => item.id === documentId)?.title ?? documentId.replace(/\.md$/i, '');
  updateDocumentPicker();
  closeDocumentPicker();
  syncConflicts.clear();
  (document.querySelector<HTMLInputElement>('#search')!).value = '';
  document.querySelector<HTMLElement>('#search-results')!.hidden = true;
  history.replaceState(null, '', location.pathname);
  window.scrollTo({ top: 0, behavior: 'instant' });
  setMode('reader');
  await initialize();
  if (signedInUser) scheduleSync();
}
document.querySelector<HTMLButtonElement>('#document-picker-button')!.addEventListener('click', () => {
  const menu = document.querySelector<HTMLElement>('#document-picker-menu')!;
  if (menu.hidden) openDocumentPicker(); else closeDocumentPicker();
});
document.querySelectorAll<HTMLButtonElement>('.doc-option').forEach((option) => option.addEventListener('click', () => { void switchDocument(option.dataset.documentId!); }));
document.querySelector<HTMLButtonElement>('#document-picker-button')!.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); openDocumentPicker(); }
});
document.querySelector<HTMLElement>('#document-picker-menu')!.addEventListener('keydown', (event) => {
  const options = [...document.querySelectorAll<HTMLButtonElement>('.doc-option')];
  const current = options.indexOf(document.activeElement as HTMLButtonElement);
  if (event.key === 'Escape') { event.preventDefault(); closeDocumentPicker(true); }
  else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); const delta = event.key === 'ArrowDown' ? 1 : -1; options[(current + delta + options.length) % options.length]?.focus(); }
  else if (event.key === 'Home') { event.preventDefault(); options[0]?.focus(); }
  else if (event.key === 'End') { event.preventDefault(); options.at(-1)?.focus(); }
});
document.addEventListener('click', (event) => { if (!(event.target as HTMLElement).closest('.doc-picker')) closeDocumentPicker(); });

reader.addEventListener('mouseup', () => window.setTimeout(showToolbar, 0));
reader.addEventListener('touchend', () => window.setTimeout(showToolbar, 80));
let selectionTimer = 0;
document.addEventListener('selectionchange', () => { window.clearTimeout(selectionTimer); selectionTimer = window.setTimeout(showToolbar, 300); });
reader.addEventListener('click', (event) => {
  const mark = (event.target as HTMLElement).closest<HTMLElement>('.annotation-mark');
  if (!mark) return;
  const item = annotations.find((annotation) => annotation.id === mark.dataset.annotationId); if (!item) return;
  openNote(item);
});
reader.addEventListener('pointerover', (event) => {
  const mark = (event.target as HTMLElement).closest<HTMLElement>('.annotation-mark.has-note');
  if (mark) showAnnotationTooltip(mark);
});
reader.addEventListener('pointerout', (event) => {
  const mark = (event.target as HTMLElement).closest<HTMLElement>('.annotation-mark.has-note');
  if (mark && !(event.relatedTarget as HTMLElement | null)?.closest?.('.annotation-mark.has-note')) hideAnnotationTooltip();
});
reader.addEventListener('focusin', (event) => {
  const mark = (event.target as HTMLElement).closest<HTMLElement>('.annotation-mark.has-note');
  if (mark) showAnnotationTooltip(mark);
});
reader.addEventListener('focusout', (event) => {
  const next = event.relatedTarget as HTMLElement | null;
  if (!next?.closest('.annotation-mark.has-note')) hideAnnotationTooltip();
});
reader.addEventListener('keydown', (event) => { const mark = (event.target as HTMLElement).closest<HTMLElement>('.annotation-mark'); if (mark && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); const item = annotations.find((annotation) => annotation.id === mark.dataset.annotationId); if (item) openNote(item); } });
toolbar.addEventListener('click', async (event) => { const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!button) return; if (button.dataset.color) void createHighlight(button.dataset.color as Color); else if (button.dataset.action === 'note') { toolbar.hidden = true; openNote(); } else if (button.dataset.action === 'reattach' && reattachingId && pendingRange) { const item = annotations.find((annotation) => annotation.id === reattachingId); if (item) { const [start, end] = pendingRange; const text = textContent(); item.quote = text.slice(start, end); item.prefix = text.slice(Math.max(0, start - 48), start); item.suffix = text.slice(end, end + 48); item.start = start; item.end = end; item.section = sectionFor(start); item.sourceHash = sourceHash; item.updatedAt = new Date().toISOString(); await save(item); } reattachingId = null; toolbar.hidden = true; renderMarks(); showToast('Passage reattached'); } else { reattachingId = null; toolbar.hidden = true; } });
noteForm.addEventListener('submit', async (event) => {
  event.preventDefault(); const note = (document.querySelector('#note-input') as HTMLTextAreaElement).value.trim();
  if (editingId) { const item = annotations.find((annotation) => annotation.id === editingId); if (item) { item.note = note; item.color = (document.querySelector('#note-color') as HTMLSelectElement).value as Color; item.updatedAt = new Date().toISOString(); await save(item); } }
  else { const annotation = makeAnnotation((document.querySelector('#note-color') as HTMLSelectElement).value as Color, note); if (annotation) { annotations.push(annotation); await save(annotation); } }
  dialog.hidden = true; renderMarks(); if (currentMode === 'revision') renderRevision(); showToast(editingId ? 'Highlight updated' : 'Highlight and note saved'); editingId = null;
});
document.querySelector('#note-close')!.addEventListener('click', () => { if (noteDialogIsDirty()) showToast('Save your changes or choose Cancel.'); else closeNoteDialogIfClean(); });
document.querySelector('#note-cancel')!.addEventListener('click', () => { dialog.hidden = true; editingId = null; });
dialog.addEventListener('click', (event) => { if (event.target === dialog) closeNoteDialogIfClean(); });
document.querySelector('#note-delete')!.addEventListener('click', () => { if (editingId) void deleteAnnotation(editingId); dialog.hidden = true; editingId = null; });
document.querySelector('#note-color')!.addEventListener('change', (event) => {
  const color = (event.target as HTMLSelectElement).value as Color;
  if (!editingId) newColor = color;
});
document.querySelector('#reader-mode')!.addEventListener('click', () => setMode('reader'));
document.querySelector('#revision-mode')!.addEventListener('click', () => setMode('revision'));
document.querySelector('#toc-collapse')!.addEventListener('click', (event) => { collapsed = !collapsed; toc.hidden = collapsed; (event.currentTarget as HTMLButtonElement).textContent = collapsed ? 'Expand' : 'Collapse'; });
document.querySelector('#menu-toggle')!.addEventListener('click', () => document.querySelector('#sidebar')!.classList.add('open'));
document.querySelector('#menu-close')!.addEventListener('click', () => document.querySelector('#sidebar')!.classList.remove('open'));
document.querySelector('#theme-toggle')!.addEventListener('click', () => { const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; localStorage.setItem('reader-theme', next); });
document.querySelector('#account-button')!.addEventListener('click', async () => {
  if (!supabase) { showToast('Cloud sync is not configured. Follow the Supabase setup in README.'); return; }
  if (signedInUser) { const { error } = await supabase.auth.signOut(); if (error) showToast(error.message); else await useSignedInUser(null); return; }
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: new URL(import.meta.env.BASE_URL, location.origin).toString(), scopes: 'read:user user:email' } });
  if (error) showToast(error.message);
});
function adjustFontSize(delta: number): void { const size = Math.max(12, Math.min(22, Number(localStorage.getItem('reader-font-size') ?? 16) + delta)); localStorage.setItem('reader-font-size', String(size)); document.documentElement.style.setProperty('--reader-size', `${size}px`); }
document.querySelector('#font-decrease')!.addEventListener('click', () => adjustFontSize(-1));
document.querySelector('#font-increase')!.addEventListener('click', () => adjustFontSize(1));
document.querySelector('#search')!.addEventListener('input', (event) => search((event.target as HTMLInputElement).value));
document.querySelector('#search')!.addEventListener('keydown', (event) => { const keyEvent = event as KeyboardEvent; if (keyEvent.key === 'Enter' && searchMatches.length) { const current = searchMatches.findIndex((mark) => mark.classList.contains('current')); const next = (current + 1) % searchMatches.length; searchMatches.forEach((mark) => mark.classList.remove('current')); searchMatches[next].classList.add('current'); searchMatches[next].scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
document.querySelector('#export-menu')!.addEventListener('click', exportJson);
document.querySelector('#import-menu')!.addEventListener('click', () => (document.querySelector<HTMLInputElement>('#import-file')!).click());
document.querySelector<HTMLInputElement>('#import-file')!.addEventListener('change', async (event) => {
  const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return;
  try {
    if (file.size > 10_000_000) throw new Error('The import file is larger than 10 MB.');
    const parsed: unknown = JSON.parse(await file.text());
    stagedImport = parseAnnotationExport(parsed, documentId);
    const ids = new Set(annotations.map((item) => item.id)); const fresh = stagedImport.filter((item) => !ids.has(item.id));
    document.querySelector('#import-summary')!.textContent = `${stagedImport.length} valid annotation${stagedImport.length === 1 ? '' : 's'} found. ${stagedImport.length - fresh.length} duplicate UUID${stagedImport.length - fresh.length === 1 ? '' : 's'} will be skipped; existing records will not be overwritten.`;
    document.querySelector('#import-preview')!.innerHTML = fresh.slice(0, 4).map((item) => `<div><span class="revision-color color-${item.color}"></span>${escapeHtml(item.quote)}</div>`).join('') || '<div>No new annotations to merge.</div>';
    document.querySelector<HTMLElement>('#import-dialog')!.hidden = false;
  } catch (error) { showToast(error instanceof Error ? `Import rejected: ${error.message}` : 'Import rejected'); }
  (event.target as HTMLInputElement).value = '';
});
document.querySelector('#import-merge')!.addEventListener('click', async () => { const ids = new Set(annotations.map((item) => item.id)); const fresh = stagedImport.filter((item) => !ids.has(item.id)); for (const item of fresh) { annotations.push(item); await save(item); } document.querySelector<HTMLElement>('#import-dialog')!.hidden = true; renderMarks(); showToast(`${fresh.length} annotation${fresh.length === 1 ? '' : 's'} merged`); });
document.querySelector('#import-close')!.addEventListener('click', () => (document.querySelector<HTMLElement>('#import-dialog')!.hidden = true));
document.querySelector('#import-cancel')!.addEventListener('click', () => (document.querySelector<HTMLElement>('#import-dialog')!.hidden = true));
document.querySelector('#clear-local')!.addEventListener('click', async () => { if (!confirm('Clear all highlights and notes saved on this device? Synced account copies remain in Supabase.')) return; const db = await getDb(); await new Promise<void>((resolve, reject) => { const request = db.transaction('annotations', 'readwrite').objectStore('annotations').clear(); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); }); annotations = []; syncConflicts.clear(); renderMarks(); renderRevision(); showToast('Local annotations cleared'); });
document.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector<HTMLInputElement>('#search')!.focus(); } if (event.key === 'Escape') { toolbar.hidden = true; dialog.hidden = true; document.querySelector('#sidebar')!.classList.remove('open'); } });
window.addEventListener('scroll', () => {
  hideAnnotationTooltip();
  if (currentMode !== 'reader') return;
  readerScrollY = window.scrollY;
  localStorage.setItem(positionKey('scroll'), String(window.scrollY));
  localStorage.setItem(positionKey('section'), currentSection());
  localStorage.setItem(positionKey('updated'), new Date().toISOString());
  if (signedInUser) scheduleSync();
}, { passive: true });
window.addEventListener('online', () => { if (signedInUser) scheduleSync(); });
window.addEventListener('offline', () => { if (signedInUser) setSyncState('Offline', 'offline'); });
window.addEventListener('focus', () => { if (signedInUser) scheduleSync(); });
window.addEventListener('hashchange', () => { const target = document.getElementById(decodeURIComponent(location.hash.slice(1))); target?.scrollIntoView(); });
if (localStorage.getItem('reader-theme')) document.documentElement.dataset.theme = localStorage.getItem('reader-theme')!;
if (localStorage.getItem('reader-font-size')) document.documentElement.style.setProperty('--reader-size', `${localStorage.getItem('reader-font-size')}px`);
void initialize();
void initializeCloud();
