'use strict';

const STORAGE_KEY = 'skillset.game-designer.v1';
const $ = selector => document.querySelector(selector);
const symbols = {general:'▤', analytical:'ƒ', specialization:'✣', experience:'◇', research:'◎', tools:'⌘'};
const grades = ['', 'Junior', 'Junior / Middle', 'Middle', 'Senior', 'Lead', 'Без ограничения по грейду'];
let config;
let items = [];
let state;
let activeSection = 0;
let summaryVisible = false;
let materialsVisible = false;
let saveTimer;
let toastTimer;
let pendingImport;
let criterionEditId = null;
let criterionDeleteId = null;

function emptyState() {
  return {version:10, catalogVersion:config.catalogVersion, customCriteria:[], seniority:'', ratings:{}, pendingPriorities:{}, legacyRatings:{}, materials:defaultMaterials(), updatedAt:null};
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function catalogItems(section) { return section.groups.flatMap(group => group.items); }
function sectionItems(section) { return [...catalogItems(section),...(state?.customCriteria || []).filter(item => item.sectionId === section.id)]; }
function refreshItems() {
  items = config.sections.flatMap(sectionItems);
  $('#catalog-item-count').textContent = items.length;
  $('#catalog-caption').textContent = `${items.length} требований · ${config.sections.length} разделов`;
}
function validateCustomCriteria(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new Error('Можно добавить не более 100 своих требований.');
  const ids = new Set();
  return value.map(item => {
    if (!item || typeof item !== 'object' || !/^custom-criterion-[a-zA-Z0-9-]{1,80}$/.test(item.id) || ids.has(item.id)) throw new Error('Некорректный идентификатор своего требования.');
    if (!config.sections.some(section => section.id === item.sectionId)) throw new Error('Выберите раздел для требования.');
    if (typeof item.label !== 'string' || !item.label.trim() || item.label.length > 120) throw new Error('Укажите название требования до 120 символов.');
    if (typeof item.description !== 'string' || item.description.length > 500) throw new Error('Пояснение должно быть не длиннее 500 символов.');
    ids.add(item.id);
    return {id:item.id,sectionId:item.sectionId,label:item.label.trim(),description:item.description.trim()};
  });
}
function ratingLabels() { return {must_have:'Обязательно (прежняя шкала)',...Object.fromEntries(config.ratingOptions)}; }
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 5000);
}
function showSaveStatus(message, success = true) {
  $('#save-state').textContent = `${success ? '✓' : '!'} ${message}`;
}
function save() {
  clearTimeout(saveTimer);
  state.updatedAt = new Date().toISOString();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); showSaveStatus('Черновик сохранён'); }
  catch { showSaveStatus('Сохраните через экспорт', false); }
}
function validateProfile(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || ![1,2,3,4,5,6,7,8,9,10].includes(data.version) ||
      !data.ratings || typeof data.ratings !== 'object' || Array.isArray(data.ratings)) {
    throw new Error('Выберите JSON-профиль, выгруженный из этого интерфейса.');
  }
  const customCriteria = validateCustomCriteria(data.customCriteria);
  const validIds = new Set([...config.sections.flatMap(catalogItems),...customCriteria].map(item => item.id));
  const validRatings = new Set(config.ratingOptions.map(([id]) => id));
  const ratings = {};
  const pendingPriorities = {};
  const legacyRatings = {};
  if (data.pendingPriorities !== undefined) {
    if (!data.pendingPriorities || typeof data.pendingPriorities !== 'object' || Array.isArray(data.pendingPriorities)) throw new Error('Некорректные требования для уточнения.');
    for (const [id,rating] of Object.entries(data.pendingPriorities)) {
      if (!validIds.has(id) || rating !== 'must_have') throw new Error('Некорректный прежний приоритет.');
      pendingPriorities[id] = rating;
    }
  }
  function add(id, rating, fromArchive = false) {
    if (!validRatings.has(rating) && rating !== 'must_have') throw new Error('В файле есть неизвестный уровень важности.');
    if (validIds.has(id) && !fromArchive) {
      if (rating === 'must_have') pendingPriorities[id] = rating;
      else { ratings[id] = rating; delete pendingPriorities[id]; }
    }
    else if (Object.hasOwn(config.previousCriteria, id)) legacyRatings[id] = rating;
    else throw new Error('В файле есть неизвестные критерии.');
  }
  if (data.legacyRatings !== undefined) {
    if (!data.legacyRatings || typeof data.legacyRatings !== 'object' || Array.isArray(data.legacyRatings)) throw new Error('Некорректный архив предыдущих отметок.');
    Object.entries(data.legacyRatings).forEach(([id, rating]) => add(id, rating, true));
  }
  Object.entries(data.ratings).forEach(([id, rating]) => add(id, rating));
  const text = (value, limit) => typeof value === 'string' ? value.slice(0,limit) : '';
  return {version:10, catalogVersion:config.catalogVersion, customCriteria,
    seniority:grades.includes(data.seniority) ? data.seniority : '',
    ratings, pendingPriorities, legacyRatings, materials:migrateMaterials(validateMaterials(data.materials),data.version), updatedAt:text(data.updatedAt,50) || null};
}
function fillFields() {
  for (const [selector,key] of fieldBindings()) $(selector).value = state[key];
}
function fieldBindings() {
  return [['#seniority','seniority']];
}
function restore() {
  state = emptyState();
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const previous = JSON.parse(saved);
      if (previous.version < 10) {
        try {
          const key = `${STORAGE_KEY}.backup.v${previous.version}`;
          if (!localStorage.getItem(key)) localStorage.setItem(key,saved);
        } catch { /* Continue with the in-memory draft if storage is unavailable. */ }
      }
      state = validateProfile(previous);
      if (previous.version === 4 && previous.ratings.gd_design_docs === 'must_have') {
        // Version 4 inserted this one preset without asking the hiring manager.
        // Keep the original draft backup, remove that preset, and migrate once.
        delete state.ratings.gd_design_docs;
        delete state.pendingPriorities.gd_design_docs;
        save();
        toast('Предустановленная отметка GDD снята. Выберите её важность самостоятельно.');
      } else if (previous.version < 4) toast('Профиль обновлён. Общие требования перенесены, прежние отметки сохранены для проверки.');
    }
  } catch { toast('Не удалось восстановить черновик. Можно импортировать сохранённый JSON.'); }
  refreshItems();
  fillFields();
}
function countSection(index) { return sectionItems(config.sections[index]).filter(item => state.ratings[item.id]).length; }
function criteriaAt(rating) { return items.filter(item => state.ratings[item.id] === rating); }
function selectedRequirements(rating) { return criteriaAt(rating); }
function screeningMinimum() { return selectedRequirements('dealbreaker'); }
function renderNav() {
  $('#section-nav').innerHTML = config.sections.map((section,index) => {
    const count = countSection(index);
    const total = sectionItems(section).length;
    return `<button class="nav-button ${activeSection === index && !summaryVisible && !materialsVisible ? 'active' : ''} ${count === total ? 'complete' : ''}" data-section="${index}" ${activeSection === index && !summaryVisible && !materialsVisible ? 'aria-current="true"' : ''}><span class="nav-symbol" aria-hidden="true">${symbols[section.id]}</span><span class="nav-label">${escapeHtml(section.title)}</span><span class="nav-count" aria-label="Заполнено ${count} из ${total}">${count}/${total}</span></button>`;
  }).join('');
}
function renderPreview() {
  const focus = sectionItems(config.sections.find(section => section.kind === 'specialization'))
    .filter(item => state.ratings[item.id] && state.ratings[item.id] !== 'irrelevant');
  $('#portrait-preview-content').innerHTML = `<div class="portrait-counts"><span><strong>${screeningMinimum().length}</strong> минимальных условий</span><span><strong>${selectedRequirements('nice_to_have').length}</strong> желательных требований</span><span><strong>${selectedRequirements('strong_plus').length}</strong> сильных плюсов</span></div>${focus.length ? `<p class="portrait-focus"><strong>Специализация:</strong> ${focus.map(item => escapeHtml(item.label)).join(' · ')}</p>` : '<p class="scope-empty">Укажите важные направления в разделе «Специализация».</p>'}`;
  const green = state.materials.filter(source => source.flag === 'green').length;
  const red = state.materials.filter(source => source.flag === 'red').length;
  if (green || red) $('#portrait-preview-content').innerHTML += `<p class="portrait-focus">Источники: ${green} грин-флагов · ${red} ред-флагов</p>`;
}
function updateProgress() {
  const count = Object.keys(state.ratings).length;
  const percent = Math.round(count/items.length*100);
  $('#progress-count').textContent = `${count} из ${items.length}`;
  $('#progress-percent').textContent = `${percent}%`;
  $('#progress-fill').style.width = `${percent}%`;
  $('.progress-track').setAttribute('aria-valuenow',count);
  $('.progress-track').setAttribute('aria-valuemax',items.length);
  $('#progress-title').textContent = count === items.length ? 'Портрет кандидата собран' : 'Какие требования важны для найма?';
  $('#progress-caption').textContent = count === items.length ? 'Проверьте сводку и поделитесь профилем.' : 'Укажите приоритеты — сводка покажет портрет кандидата.';
  const current = countSection(activeSection);
  const total = sectionItems(config.sections[activeSection]).length;
  $('#section-count').textContent = `${current} / ${total}`;
  $('#section-footer-count').textContent = current === total ? 'Все требования раздела уточнены' : `В этом разделе осталось: ${total-current}`;
  $('#skip-section-button').disabled = current === total;
  renderNav();
  renderPreview();
}
function criterionHtml(item) {
  const selected = state.ratings[item.id];
  return `<div class="criterion ${selected ? 'rated' : ''} ${selected === 'dealbreaker' ? 'dealbreaker' : ''}" data-item="${item.id}"><div class="criterion-copy"><div class="criterion-name" id="label-${item.id}"><span class="criterion-check" aria-hidden="true">✓</span><span>${escapeHtml(item.label)}</span></div><p class="criterion-description" id="detail-${item.id}" ${item.description ? '' : 'hidden'}>${escapeHtml(item.description)}</p>${item.sectionId ? `<div class="custom-criterion-actions"><span>Своё требование</span><button class="text-button" data-edit-criterion="${item.id}">Изменить</button><button class="text-button" data-delete-criterion="${item.id}">Убрать</button></div>` : ''}${state.pendingPriorities[item.id] ? '<p class="retired-priority-note">Ранее: «Обязательно». Выберите новый приоритет.</p>' : ''}</div><fieldset class="rating-group" aria-labelledby="label-${item.id}" aria-describedby="detail-${item.id}"><legend class="sr-only">Важность: ${escapeHtml(item.label)}</legend>${config.ratingOptions.map(([id,label]) => `<label class="rating-option" data-rating="${id}"><input type="radio" name="${item.id}" value="${id}" ${selected === id ? 'checked' : ''}><span>${escapeHtml(label)}</span></label>`).join('')}</fieldset></div>`;
}
function renderCriteria() {
  const section = config.sections[activeSection];
  const query = $('#search').value.trim().toLocaleLowerCase('ru');
  const onlyUnrated = $('#unrated-only').checked;
  $('#section-icon').textContent = symbols[section.id];
  $('#section-kicker').textContent = `РАЗДЕЛ ${String(activeSection+1).padStart(2,'0')} / ${String(config.sections.length).padStart(2,'0')}`;
  $('#section-title').textContent = query ? 'Результаты поиска' : section.title;
  $('#section-description').textContent = query ? 'Поиск по всем требованиям профиля.' : section.description;
  $('#section-count').hidden = Boolean(query);
  const sections = query ? config.sections : [section];
  const content = sections.map(current => {
    const visible = sectionItems(current).filter(item => (!query || `${item.label} ${item.description} ${current.title}`.toLocaleLowerCase('ru').includes(query)) && (!onlyUnrated || !state.ratings[item.id]));
    if (!visible.length) return '';
    return `${query ? `<h3 class="group-title">${escapeHtml(current.title)}</h3>` : ''}${visible.map(criterionHtml).join('')}`;
  }).join('');
  $('#criteria-list').innerHTML = content || `<div class="empty-state"><strong>${query ? 'Ничего не найдено' : 'Все требования уточнены'}</strong>${query ? 'Попробуйте другое слово или отключите фильтр.' : 'Можно перейти к следующему разделу.'}</div>`;
  $('.ratings-legend').hidden = !content;
  $('#next-button').textContent = activeSection === config.sections.length-1 ? 'Посмотреть портрет' : 'Следующий раздел';
  $('#skip-section-button').hidden = Boolean(query);
  updateProgress();
}
function requirementGroups(rating) {
  const groups = config.sections.map(section => ({title:section.title, criteria:sectionItems(section).filter(item => state.ratings[item.id] === rating)})).filter(group => group.criteria.length);
  return groups;
}
function priorityHtml(rating,label) {
  const groups = requirementGroups(rating);
  if (!groups.length) return '';
  const inner = groups.map(group => `<div class="requirement-category"><h4>${escapeHtml(group.title)}</h4><ul>${group.criteria.map(item => `<li>${escapeHtml(item.label)}</li>`).join('')}</ul></div>`).join('');
  if (rating === 'irrelevant') return `<details class="full-profile"><summary>Не важно (${selectedRequirements(rating).length})</summary>${inner}</details>`;
  return `<section class="requirement-tier tier-${rating}"><div class="minimum-heading"><h3>${escapeHtml(label)}</h3><span>${selectedRequirements(rating).length}</span></div>${rating === 'dealbreaker' ? '<p>Минимальные условия для рассмотрения кандидата.</p>' : ''}${inner}</section>`;
}
function previousRatingsHtml() {
  const entries = Object.entries(state.legacyRatings);
  if (!entries.length) return '';
  const labels = ratingLabels();
  const relevant = entries.filter(([,rating]) => rating !== 'irrelevant').length;
  return `<details class="previous-ratings"><summary>Отметки из прежней формы (${entries.length})</summary><p>${relevant ? 'Исключённые из формы пункты сохранены отдельно. Они не включены в текущий портрет автоматически.' : 'Отметки из предыдущей формы сохранены в архиве профиля.'}</p>${entries.map(([id,rating]) => `<div class="summary-row"><span>${escapeHtml(config.previousCriteria[id])}</span><span class="rating-badge ${rating}">${escapeHtml(labels[rating])}</span></div>`).join('')}</details>`;
}
function renderSummary() {
  const missing = items.filter(item => !state.ratings[item.id]);
  const archived = Object.values(state.legacyRatings).filter(rating => rating !== 'irrelevant').length;
  const header = `<section class="portrait-info"><div><span>Уровень кандидата</span><strong>${escapeHtml(state.seniority || 'Не указан')}</strong></div></section>`;
  const pending = Object.keys(state.pendingPriorities).length;
  const pendingNotice = pending ? `<p class="summary-notice">У ${pending} требований был выбран уровень «Обязательно». Он убран из шкалы: выберите новые приоритеты перед передачей профиля.</p>` : '';
  const noMinimum = screeningMinimum().length ? '' : '<p class="summary-notice">Минимальные условия для рассмотрения пока не выбраны.</p>';
  const migration = archived ? `<p class="summary-notice">В прежней форме отмечено ${archived} исключённых требований, которые сохранены отдельно. Проверьте их ниже перед передачей профиля.</p>` : '';
  $('#summary-content').innerHTML = header + migration + pendingNotice + noMinimum + config.ratingOptions.map(([id,label]) => priorityHtml(id,label)).join('') + (missing.length ? `<details class="full-profile"><summary>Ещё не уточнено (${missing.length})</summary><ul class="missing-list">${missing.map(item => `<li>${escapeHtml(item.label)}</li>`).join('')}</ul></details>` : '<p class="summary-notice">Все требования уточнены. Профиль готов к передаче.</p>') + materialFlagsHtml() + previousRatingsHtml();
}
function setView(target,focusHeading=false) {
  const view = target === true ? 'summary' : target === false ? 'criteria' : target;
  summaryVisible = view === 'summary';
  materialsVisible = view === 'materials';
  $('#criteria-panel').hidden = view !== 'criteria';
  $('#summary-panel').hidden = !summaryVisible;
  $('#materials-panel').hidden = !materialsVisible;
  for (const [id,selected] of [['criteria-tab',view === 'criteria'],['materials-tab',materialsVisible],['summary-tab',summaryVisible]]) {
    const tab = $(`#${id}`);
    tab.classList.toggle('active',selected);
    tab.setAttribute('aria-selected',selected);
    tab.tabIndex = selected ? 0 : -1;
  }
  if (summaryVisible) renderSummary(); else if (materialsVisible) renderMaterials(); else renderCriteria();
  renderNav();
  if (focusHeading) {
    const heading = $(summaryVisible ? '.summary-heading h2' : materialsVisible ? '.materials-heading h2' : '#section-title');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    $('.workspace-toolbar').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',block:'start'});
  }
}
function downloadFile(blob,filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
function exportProfile() {
  save();
  const result = {...state, exportedAt:new Date().toISOString(), role:config.role,
    screeningMinimum:screeningMinimum(),
    sourceFlags:{green:state.materials.filter(source => source.flag === 'green'),red:state.materials.filter(source => source.flag === 'red')},
    requirements:config.ratingOptions.map(([rating,label]) => ({rating,label,groups:requirementGroups(rating)})),
    ratingOptions:config.ratingOptions};
  downloadFile(new Blob([JSON.stringify(result,null,2)],{type:'application/json;charset=utf-8'}),`gd-hiring-profile-${new Date().toISOString().slice(0,10)}.json`);
  toast('JSON-профиль подготовлен к скачиванию');
}
function applyImport(nextState) {
  state = nextState;
  refreshItems();
  fillFields();
  $('#search').value = '';
  $('#unrated-only').checked = false;
  save();
  setView(materialsVisible ? 'materials' : summaryVisible);
  updateProgress();
  toast('Профиль импортирован');
}
async function importProfile(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1024*1024) throw new Error('Максимальный размер файла — 1 МБ.');
    const next = validateProfile(JSON.parse(await file.text()));
    if (Object.keys(state.ratings).length || state.customCriteria.length || state.seniority || Object.keys(state.pendingPriorities).length || Object.keys(state.legacyRatings).length || JSON.stringify(state.materials) !== JSON.stringify(defaultMaterials())) { pendingImport = next; $('#import-dialog').returnValue='cancel'; $('#import-dialog').showModal(); }
    else applyImport(next);
  } catch (error) { toast(error instanceof SyntaxError ? 'В файле некорректный JSON.' : error.message); }
  finally { event.target.value = ''; }
}
function bindEvents() {
  $('#section-nav').addEventListener('click',event => {
    const button = event.target.closest('[data-section]');
    if (!button) return;
    activeSection = Number(button.dataset.section);
    $('#search').value = '';
    setView(false);
  });
  $('#criteria-list').addEventListener('change',event => {
    const input = event.target;
    if (!input.matches('input[type="radio"]')) return;
    state.ratings[input.name] = input.value;
    delete state.pendingPriorities[input.name];
    input.closest('.criterion').querySelector('.retired-priority-note')?.remove();
    input.closest('.criterion').classList.add('rated');
    input.closest('.criterion').classList.toggle('dealbreaker',input.value === 'dealbreaker');
    save();
    if ($('#unrated-only').checked) {
      const index = [...document.querySelectorAll('.criterion')].indexOf(input.closest('.criterion'));
      renderCriteria();
      const cards = [...document.querySelectorAll('.criterion')];
      const next = cards[Math.min(index,cards.length-1)];
      (next?.querySelector('input') || $('#next-button')).focus({preventScroll:true});
    } else updateProgress();
  });
  for (const [selector,key] of fieldBindings()) {
    $(selector).addEventListener(selector === '#seniority' ? 'change' : 'input',event => {
      state[key] = event.target.value;
      showSaveStatus('Сохраняем…');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save,250);
    });
    $(selector).addEventListener('blur',save);
  }
  $('#search').addEventListener('input',renderCriteria);
  $('#unrated-only').addEventListener('change',renderCriteria);
  $('#criteria-tab').addEventListener('click',() => setView(false));
  $('#summary-tab').addEventListener('click',() => setView(true));
  $('.tabs').addEventListener('keydown',event => {
    if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      event.preventDefault();
      const views = ['criteria','materials','summary'];
      const current = summaryVisible ? 2 : materialsVisible ? 1 : 0;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (current + (event.key === 'ArrowLeft' ? 2 : 1)) % 3;
      setView(views[next]);
      $(`#${views[next]}-tab`).focus();
    }
  });
  $('#next-button').addEventListener('click',() => {
    if (activeSection === config.sections.length-1) setView(true,true);
    else { activeSection++; $('#search').value = ''; setView(false,true); }
  });
  $('#export-button').addEventListener('click',exportProfile);
  $('#portrait-docx-button').addEventListener('click',() => downloadPortrait('docx'));
  $('#portrait-pdf-button').addEventListener('click',() => downloadPortrait('pdf'));
  $('#skip-section-button').addEventListener('click',() => {
    sectionItems(config.sections[activeSection]).forEach(item => { if (!state.ratings[item.id]) { state.ratings[item.id] = 'irrelevant'; delete state.pendingPriorities[item.id]; } });
    save(); renderCriteria();
    toast('Остальные требования раздела отмечены как «Не важно».');
  });
  $('#import-button').addEventListener('click',() => $('#import-file').click());
  $('#import-file').addEventListener('change',importProfile);
  $('#reset-button').addEventListener('click',() => { $('#reset-dialog').returnValue='cancel'; $('#reset-dialog').showModal(); });
  $('#reset-dialog').addEventListener('close',event => {
    if (event.target.returnValue !== 'reset') return;
    state = emptyState(); refreshItems(); fillFields(); activeSection = 0;
    $('#search').value = ''; $('#unrated-only').checked = false;
    save(); setView(false); toast('Создан пустой профиль требований');
  });
  $('#import-dialog').addEventListener('close',event => {
    if (event.target.returnValue === 'replace' && pendingImport) applyImport(pendingImport);
    pendingImport = null;
  });
  bindCriterionEvents();
  bindMaterialEvents();
  document.addEventListener('visibilitychange',() => { if (document.visibilityState === 'hidden') save(); });
}
function openCriterionEditor(id = null) {
  criterionEditId = id;
  const item = state.customCriteria.find(entry => entry.id === id);
  $('#criterion-editor-title').textContent = item ? 'Изменить требование' : 'Добавить своё требование';
  $('#criterion-title').value = item?.label || '';
  $('#criterion-description').value = item?.description || '';
  $('#criterion-section').innerHTML = config.sections.map(section => `<option value="${section.id}">${escapeHtml(section.title)}</option>`).join('');
  $('#criterion-section').value = item?.sectionId || config.sections[activeSection].id;
  $('#criterion-form-error').textContent = '';
  $('#criterion-editor').showModal();
}
function saveCriterionEditor(event) {
  event.preventDefault();
  try {
    if (!criterionEditId && state.customCriteria.length >= 100) throw new Error('В профиле уже 100 своих требований.');
    const item = validateCustomCriteria([{id:criterionEditId || `custom-criterion-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,
      sectionId:$('#criterion-section').value,label:$('#criterion-title').value,description:$('#criterion-description').value}])[0];
    const index = state.customCriteria.findIndex(entry => entry.id === item.id);
    if (index < 0) state.customCriteria.push(item); else state.customCriteria[index] = item;
    activeSection = config.sections.findIndex(section => section.id === item.sectionId);
    $('#search').value = ''; $('#unrated-only').checked = false;
    refreshItems(); save(); setView(false); $('#criterion-editor').close();
    toast(index < 0 ? 'Требование добавлено. Выберите его важность.' : 'Требование сохранено');
  } catch (error) { $('#criterion-form-error').textContent = error.message; }
}
function bindCriterionEvents() {
  $('#add-criterion-button').addEventListener('click',() => openCriterionEditor());
  $('#criterion-editor-form').addEventListener('submit',saveCriterionEditor);
  $('#criterion-editor-cancel').addEventListener('click',() => $('#criterion-editor').close());
  $('#criteria-list').addEventListener('click',event => {
    const edit = event.target.closest('[data-edit-criterion]');
    if (edit) { openCriterionEditor(edit.dataset.editCriterion); return; }
    const remove = event.target.closest('[data-delete-criterion]');
    if (!remove) return;
    const item = state.customCriteria.find(entry => entry.id === remove.dataset.deleteCriterion);
    if (!item) return;
    criterionDeleteId = item.id;
    $('#criterion-delete-name').textContent = item.label;
    $('#criterion-delete-dialog').returnValue = 'cancel';
    $('#criterion-delete-dialog').showModal();
  });
  $('#criterion-delete-dialog').addEventListener('close',event => {
    if (event.target.returnValue === 'delete' && criterionDeleteId) {
      state.customCriteria = state.customCriteria.filter(item => item.id !== criterionDeleteId);
      delete state.ratings[criterionDeleteId]; delete state.pendingPriorities[criterionDeleteId];
      refreshItems(); save(); renderCriteria(); toast('Своё требование убрано');
    }
    criterionDeleteId = null;
  });
}
async function init() {
  try {
    const embedded = $('#embedded-config');
    if (embedded) config = JSON.parse(embedded.textContent);
    else { const response = await fetch('config.json'); if (!response.ok) throw new Error(); config = await response.json(); }
    items = config.sections.flatMap(catalogItems);
    $('#catalog-section-count').textContent = String(config.sections.length).padStart(2,'0');
    $('#catalog-item-count').textContent = items.length;
    $('#catalog-caption').textContent = `${items.length} требования · ${config.sections.length} разделов`;
    restore(); bindEvents(); renderCriteria();
  } catch {
    $('#criteria-list').innerHTML = '<div class="empty-state"><strong>Не удалось открыть профиль</strong>Откройте автономную версию OPEN.html.</div>';
    showSaveStatus('Ошибка загрузки',false);
    document.querySelectorAll('button').forEach(button => { button.disabled = true; });
  }
}
init();
