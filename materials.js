'use strict';

const MATERIAL_TYPES = [['book','Книга'],['website','Сайт / блог'],['article','Статья / исследование'],['video','Доклад / видео'],['course','Курс'],['other','Другой материал']];
const TITLE_KINDS = [['','Без пометки'],['russian_edition','Русское название издания'],['translation','Перевод названия']];
const SOURCE_BINS = [
  {id:'', key:'unassigned', title:'Не распределено', hint:'Ещё не выбрано', color:'neutral'},
  {id:'green', key:'green', title:'Грин-флаг', hint:'Положительный ориентир', color:'green'},
  {id:'red', key:'red', title:'Ред-флаг', hint:'Отрицательный ориентир', color:'red'},
];
let materialEditId = null;
let materialDeleteId = null;
let draggedSourceId = null;

function defaultMaterials() {
  return (config.sourceCatalog || []).map(source => ({...source, flag:''}));
}
function safeMaterialUrl(value) {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Ссылка на источник слишком длинная.');
  try { const url = new URL(value); if (!['http:','https:'].includes(url.protocol)) throw new Error(); return url.href; }
  catch { throw new Error('Для источника нужна ссылка http:// или https://.'); }
}
function validateMaterials(data) {
  if (data === undefined) return defaultMaterials();
  if (!Array.isArray(data) || data.length > 100) throw new Error('В профиле может быть не более 100 источников.');
  const ids = new Set();
  return data.map(source => {
    if (!source || typeof source !== 'object' || Array.isArray(source) || typeof source.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(source.id) || ids.has(source.id)) throw new Error('Некорректный или повторяющийся идентификатор источника.');
    ids.add(source.id);
    if (typeof source.title !== 'string' || !source.title.trim() || source.title.length > 200) throw new Error('Укажите название источника длиной до 200 символов.');
    if (!MATERIAL_TYPES.some(([id]) => id === source.type)) throw new Error('Неизвестный тип источника.');
    if (source.author !== undefined && typeof source.author !== 'string') throw new Error('Некорректное имя автора.');
    if (source.originalTitle !== undefined && typeof source.originalTitle !== 'string') throw new Error('Некорректное оригинальное название.');
    if (!TITLE_KINDS.some(([id]) => id === (source.titleKind || ''))) throw new Error('Неизвестный тип названия.');
    // Preserve only unambiguous old yes/no choices; no flag is inferred from importance.
    const flag = source.flag !== undefined ? source.flag : source.assessment === 'recommended' ? 'green' : source.assessment === 'not_recommended' ? 'red' : '';
    if (!SOURCE_BINS.some(bin => bin.id === flag)) throw new Error('Неизвестная корзина источника.');
    return {id:source.id,title:source.title.trim(),author:(source.author || '').slice(0,160),type:source.type,
      url:safeMaterialUrl(source.url),originalTitle:(source.originalTitle || '').slice(0,200),originalUrl:safeMaterialUrl(source.originalUrl),titleKind:source.titleKind || '',flag};
  });
}
function migrateMaterials(materials, version) {
  if (version >= 7) return materials;
  const previous = config.previousSourceCatalog || [];
  for (const source of materials) {
    const old = previous.find(entry => entry.id === source.id);
    const current = config.sourceCatalog.find(entry => entry.id === source.id);
    if (!old || !current) continue;
    if (source.title === old.title) {
      source.title = current.title;
      source.originalTitle = source.originalTitle || current.originalTitle || '';
      source.titleKind = source.titleKind || current.titleKind || '';
    }
    if (source.author === old.author) source.author = current.author;
    if (source.url === safeMaterialUrl(old.url)) { source.url = current.url; source.originalUrl = source.originalUrl || current.originalUrl || ''; }
  }
  const previousIds = new Set(previous.map(source => source.id));
  const ids = new Set(materials.map(source => source.id));
  const urls = new Set(materials.map(source => safeMaterialUrl(source.url)).filter(Boolean));
  for (const source of defaultMaterials().filter(source => !previousIds.has(source.id))) {
    if (materials.length >= 100) break;
    if (!ids.has(source.id) && !urls.has(safeMaterialUrl(source.url))) { materials.push(source); ids.add(source.id); urls.add(safeMaterialUrl(source.url)); }
  }
  return materials;
}
function sourceFlagSvg(color) {
  if (color === 'neutral') return '<svg class="source-flag" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v15H4zM4 14h5l1 2h4l1-2h5"/></svg>';
  return `<svg class="source-flag flag-${color}" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 22V3"/><path class="flag-banner" d="M6 3h14l-4 5 4 5H6z"/></svg>`;
}
function sourceFlagLabel(flag) { return SOURCE_BINS.find(bin => bin.id === flag)?.title || 'Не распределено'; }
function materialMetadataHtml(source) {
  const note = Object.fromEntries(TITLE_KINDS)[source.titleKind || ''];
  return `${source.originalTitle && source.originalTitle !== source.title ? `<p class="material-original">Оригинал: ${escapeHtml(source.originalTitle)}</p>` : ''}${source.titleKind ? `<span class="material-title-note">${escapeHtml(note)}</span>` : ''}<div class="source-card-links">${source.url ? `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${source.titleKind === 'russian_edition' ? 'Русское издание' : 'Страница источника'}</a>` : ''}${source.originalUrl && safeMaterialUrl(source.originalUrl) !== safeMaterialUrl(source.url) ? `<a href="${escapeHtml(source.originalUrl)}" target="_blank" rel="noopener noreferrer">Страница оригинала</a>` : ''}</div>`;
}
function sourceCardHtml(source) {
  return `<article class="source-card source-${source.flag || 'unassigned'}" data-source-id="${source.id}" draggable="true" tabindex="-1" aria-label="${escapeHtml(source.title)}. ${sourceFlagLabel(source.flag)}"><div class="source-card-top"><span class="source-drag-handle" aria-hidden="true">⠿</span><span>${escapeHtml(Object.fromEntries(MATERIAL_TYPES)[source.type])}</span></div><h4>${escapeHtml(source.title)}</h4><p class="source-card-author">${escapeHtml(source.author || 'Автор не указан')}</p><details class="source-details"><summary>Подробнее</summary>${materialMetadataHtml(source)}<div class="source-edit-actions"><button class="text-button" data-edit-material="${source.id}">Изменить</button><button class="text-button" data-delete-material="${source.id}">Убрать</button></div></details><div class="source-move-actions" aria-label="Переместить источник">${SOURCE_BINS.map(bin => `<button class="source-move-button move-${bin.color}" data-move-source="${source.id}" data-destination="${bin.key}" title="${bin.title}" aria-label="${bin.title}: ${escapeHtml(source.title)}" ${source.flag === bin.id ? 'disabled' : ''}>${sourceFlagSvg(bin.color)}</button>`).join('')}</div></article>`;
}
function updateMaterialCounts() {
  const count = flag => state.materials.filter(source => source.flag === flag).length;
  $('#materials-count').textContent = `Всего: ${state.materials.length} · Не распределено: ${count('')} · Грин-флаг: ${count('green')} · Ред-флаг: ${count('red')}`;
}
function renderMaterials() {
  const query = $('#material-search').value.trim().toLocaleLowerCase('ru');
  const format = $('#material-type-filter').value;
  const visible = state.materials.filter(source => (!query || `${source.title} ${source.originalTitle || ''} ${source.author}`.toLocaleLowerCase('ru').includes(query)) && (!format || source.type === format));
  $('#materials-list').innerHTML = `<div class="source-board">${SOURCE_BINS.map(bin => {
    const sources = visible.filter(source => source.flag === bin.id);
    const total = state.materials.filter(source => source.flag === bin.id).length;
    return `<section class="source-column column-${bin.color}" data-source-bin="${bin.key}" aria-labelledby="bin-title-${bin.key}"><header class="source-column-header"><div class="source-column-heading">${sourceFlagSvg(bin.color)}<h3 id="bin-title-${bin.key}">${bin.title}</h3><span class="source-bin-count" aria-label="Источников: ${total}">${total}</span></div><p>${bin.hint}</p></header><div class="source-drop-area">${sources.map(sourceCardHtml).join('') || `<div class="source-empty">${query || format ? 'Нет подходящих источников' : 'Перетащите источник сюда'}</div>`}</div></section>`;
  }).join('')}</div>`;
  updateMaterialCounts();
}
function materialFlagsHtml() {
  const assigned = state.materials.filter(source => source.flag);
  if (!assigned.length) return '';
  return `<section class="source-portrait"><h3>Профессиональные источники</h3>${SOURCE_BINS.filter(bin => bin.id && assigned.some(source => source.flag === bin.id)).map(bin => `<section class="source-portrait-group column-${bin.color}"><h4>${sourceFlagSvg(bin.color)}${bin.title}</h4><ul>${assigned.filter(source => source.flag === bin.id).map(source => `<li>${escapeHtml(source.title)}${source.author ? ` — ${escapeHtml(source.author)}` : ''}</li>`).join('')}</ul></section>`).join('')}</section>`;
}
function materialsFlagsText() {
  if (!state.materials.some(source => source.flag)) return [];
  const lines = ['', 'ПРОФЕССИОНАЛЬНЫЕ ИСТОЧНИКИ'];
  for (const bin of SOURCE_BINS.filter(bin => bin.id)) {
    const sources = state.materials.filter(source => source.flag === bin.id);
    if (!sources.length) continue;
    lines.push('', bin.title.toUpperCase());
    sources.forEach(source => lines.push(`• ${source.title}${source.author ? ` — ${source.author}` : ''}`));
  }
  return lines;
}
function endSourceDrag() {
  draggedSourceId = null;
  document.querySelectorAll('.source-dragging,.source-drop-active').forEach(element => { element.classList.remove('source-dragging','source-drop-active'); });
}
function moveSource(id, destination, focus = true) {
  const bin = SOURCE_BINS.find(entry => entry.key === destination);
  const source = state.materials.find(entry => entry.id === id);
  if (!bin || !source || source.flag === bin.id) return false;
  source.flag = bin.id;
  save(); renderMaterials(); renderPreview();
  if (focus) document.querySelector(`[data-source-id="${id}"]`)?.focus();
  toast(`${source.title} — ${bin.title}`);
  return true;
}
function startSourceDrag(event) {
  const card = event.target.closest('[data-source-id]');
  if (!card || event.target.closest('button,a,summary') || !event.dataTransfer) { event.preventDefault(); return; }
  draggedSourceId = card.dataset.sourceId;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('application/x-gd-source',draggedSourceId);
  event.dataTransfer.setData('text/plain',draggedSourceId);
  card.classList.add('source-dragging');
}
function overSourceBin(event) {
  const bin = event.target.closest('[data-source-bin]');
  if (!bin || !draggedSourceId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  bin.classList.add('source-drop-active');
}
function dropSource(event) {
  const bin = event.target.closest('[data-source-bin]');
  if (!bin || !draggedSourceId) return;
  event.preventDefault();
  const id = event.dataTransfer?.getData('application/x-gd-source');
  const valid = id === draggedSourceId;
  endSourceDrag();
  if (valid) moveSource(id,bin.dataset.sourceBin,false);
}
function openMaterialEditor(id = null) {
  materialEditId = id;
  const source = state.materials.find(entry => entry.id === id);
  $('#material-editor-title').textContent = source ? 'Изменить источник' : 'Добавить источник';
  for (const key of ['title','author','type','url','originalTitle','originalUrl','titleKind']) $(`#material-${key}`).value = source?.[key] || (key === 'type' ? 'book' : '');
  $('#material-form-error').textContent = '';
  $('#material-editor').showModal();
}
function saveMaterialEditor(event) {
  event.preventDefault();
  try {
    if (!materialEditId && state.materials.length >= 100) throw new Error('В профиле уже 100 источников.');
    const previous = state.materials.find(source => source.id === materialEditId);
    const source = validateMaterials([{id:previous?.id || `custom-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,
      title:$('#material-title').value,author:$('#material-author').value,type:$('#material-type').value,url:$('#material-url').value.trim(),
      originalTitle:$('#material-originalTitle').value,originalUrl:$('#material-originalUrl').value.trim(),titleKind:$('#material-titleKind').value,flag:previous?.flag || ''}])[0];
    if (previous) state.materials[state.materials.indexOf(previous)] = source; else state.materials.push(source);
    $('#material-search').value = ''; $('#material-type-filter').value = '';
    save(); renderMaterials(); renderPreview(); $('#material-editor').close(); toast('Источник сохранён');
  } catch (error) { $('#material-form-error').textContent = error.message; }
}
function bindMaterialEvents() {
  $('#materials-tab').addEventListener('click',() => setView('materials'));
  $('#material-search').addEventListener('input',() => renderMaterials());
  $('#material-type-filter').addEventListener('change',() => renderMaterials());
  $('#add-material-button').addEventListener('click',() => openMaterialEditor());
  $('#material-editor-form').addEventListener('submit',saveMaterialEditor);
  $('#material-editor-cancel').addEventListener('click',() => $('#material-editor').close());
  const board = $('#materials-list');
  board.addEventListener('dragstart',startSourceDrag);
  board.addEventListener('dragover',overSourceBin);
  board.addEventListener('drop',dropSource);
  board.addEventListener('dragend',endSourceDrag);
  board.addEventListener('dragleave',event => {
    const bin = event.target.closest('[data-source-bin]');
    if (bin && (!event.relatedTarget || !bin.contains(event.relatedTarget))) bin.classList.remove('source-drop-active');
  });
  board.addEventListener('click',event => {
    const move = event.target.closest('[data-move-source]');
    if (move) { moveSource(move.dataset.moveSource,move.dataset.destination); return; }
    const edit = event.target.closest('[data-edit-material]');
    if (edit) { openMaterialEditor(edit.dataset.editMaterial); return; }
    const remove = event.target.closest('[data-delete-material]');
    if (remove) {
      materialDeleteId = remove.dataset.deleteMaterial;
      $('#material-delete-name').textContent = state.materials.find(source => source.id === materialDeleteId)?.title || '';
      $('#material-delete-dialog').returnValue = 'cancel'; $('#material-delete-dialog').showModal();
    }
  });
  $('#material-delete-dialog').addEventListener('close',event => {
    if (event.target.returnValue === 'delete' && materialDeleteId) {
      state.materials = state.materials.filter(source => source.id !== materialDeleteId);
      save(); renderMaterials(); renderPreview(); toast('Источник убран из списка');
    }
    materialDeleteId = null;
  });
}
