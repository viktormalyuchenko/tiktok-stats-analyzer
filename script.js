/* UI orchestration: files -> provider -> report -> shared story / export views. */
const $ = (id) => document.getElementById(id);
const state = { report: null, demo: false, slides: [], index: 0, timer: null, paused: false,
  hideName: false, hiddenSearches: new Set(), selected: new Set(), busy: false, exportBusy: false, focusBeforeStory: null };
const escapeHTML = ReportView.escape;
const libs = new Map();
let overlayScroll = 0, overlaysOpen = false, sharedBlob = null, sharedUrl = null, sharedName = '', shareRequest = 0;
function syncOverlays() {
  const open = !!document.querySelector('dialog[open]');
  if (open && !overlaysOpen) overlayScroll = window.scrollY;
  document.documentElement.classList.toggle('overlay-open', open);
  document.body.classList.toggle('overlay-open', open);
  if (open && !overlaysOpen) window.scrollTo(0, 0);
  if (!open && overlaysOpen) window.scrollTo(0, overlayScroll);
  overlaysOpen = open;
}
function goal(name, params = {}) { if (typeof ym === 'function') ym(99841001, 'reachGoal', name, { ui_version: '2026-v3', ...params }); }
function reportGoal(name, params = {}) { goal(state.demo ? `demo_${name}` : name, params); }
const experimentGroups = new Map();
function experimentGroup(name, shareA = 0.5) {
  if (experimentGroups.has(name)) return experimentGroups.get(name);
  const key = 'experiment:' + name;
  let group;
  try { group = localStorage.getItem(key); } catch {}
  if (group !== 'A' && group !== 'B') {
    group = Math.random() < shareA ? 'A' : 'B';
    try { localStorage.setItem(key, group); } catch {}
  }
  experimentGroups.set(name, group);
  return group;
}
const holidaySupport = new Date() < new Date(2027, 0, 8);
const extraSupport = () => state.supportArm === 'B';
const coffeeGroup = () => holidaySupport ? 'new_year_2027_' + state.supportArm : experimentGroup('coffee_v1');
let coffeeSeen = new Set();
let coffeeAsked = false;
const coffeeObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    const link = entry.target;
    if (entry.intersectionRatio >= .5 && link.isConnected && !document.hidden &&
        (!document.querySelector('dialog[open]') || link.closest('dialog[open]'))) coffeeView(link);
  }
}, { threshold: .5 }) : null;
function coffeeView(link) {
  const place = link.dataset.coffee;
  if (coffeeSeen.has(place)) return;
  coffeeSeen.add(place);
  const counter = 99841001;
  if (counter && typeof ym === 'function') {
    ym(counter, 'params', { coffee_v1: coffeeGroup(), ['coffee_v1_' + place]: coffeeGroup() });
  }
  goal('coffee_' + place + '_view', { variant: coffeeGroup() });
}
function observeCoffee() {
  coffeeObserver?.disconnect();
  document.querySelectorAll('[data-coffee]').forEach(link => coffeeObserver?.observe(link));
}
document.addEventListener('visibilitychange', observeCoffee);
document.addEventListener('close', observeCoffee, true);
document.addEventListener('click', event => {
  const link = event.target.closest('a[data-coffee]');
  if (!link) return;
  coffeeView(link);
  goal('coffee_' + link.dataset.coffee + '_click', { variant: coffeeGroup() });
});
function coffeeLink(place) {
  const label = holidaySupport ? 'Поздравить автора 🎁'
    : (coffeeGroup() === 'B' ? '❤️ Поддержать проект' : '☕ Угостить автора кофе') + ' через DonationAlerts ↗';
  return '<a class="coffee-link" data-open-support data-coffee="' + place + '" href="https://www.donationalerts.com/r/viktoor_ru" target="_blank" rel="noopener noreferrer">' + label + '</a>';
}
function holidayPitch() {
  return '<div class="final-pitch"><img src="/images/viktor.png" alt="" width="46" height="46">' +
    '<div><strong>Привет, я Виктор 👋</strong><span>Я сделал эти итоги в свободное время. Если тебе понравилось, можешь поздравить меня с Новым годом небольшим донатом через DonationAlerts 🎄</span></div></div>';
}
function coffeeBlock(place) {
  if (holidaySupport) return '<div class="coffee-box ym-hide-content" id="coffee-' + place + '">' + holidayPitch() + coffeeLink(place) + '</div>';
  const count = state.report.stats.watchHistory.slideInfo.realVideoCount;
  const title = count ? 'В твоей истории ' + count.toLocaleString('ru-RU') + ' ' +
    ({ one: 'просмотр', few: 'просмотра', many: 'просмотров' }[new Intl.PluralRules('ru').select(count)] || 'просмотров') + '!' : 'Как тебе итоги за ' + state.report.year + ' год?';
  return '<div class="coffee-box ym-hide-content"><div><strong id="coffee-' + place + '">' + title +
    '</strong><p>Если тебе понравились итоги, можешь поддержать автора проекта ❤️</p></div>' + coffeeLink(place) + '</div>';
}
function askForCoffee() {
  if (state.demo || coffeeAsked || $('secretShareConfirmation')?.hidden === false && $('shareDialog').open) return;
  const key = 'coffee-after-save-v2';
  try { if (sessionStorage.getItem(key)) return; } catch {}
  const dialog = document.createElement('dialog');
  dialog.className = 'coffee-dialog';
  dialog.setAttribute('aria-labelledby', 'coffee-save');
  dialog.innerHTML = coffeeBlock('save') + '<form method="dialog"><button class="text-button">Не сейчас</button></form>';
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
  coffeeAsked = true;
  try { sessionStorage.setItem(key, '1'); } catch {}
  observeCoffee();
}
function savedImageGoal() { reportGoal('save_image'); goal(state.demo ? 'demo_save' : 'share_results'); askForCoffee(); }
function startOwnReport(source) { if ($('storyDialog').open) closeStory(); showUpload(source); }
function loadLibrary(name, url) {
  if (window[name]) return Promise.resolve();
  if (!libs.has(name)) libs.set(name, new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = url;
    script.onload = () => window[name] ? resolve() : reject(new Error('Не удалось загрузить библиотеку.'));
    script.onerror = () => { libs.delete(name); reject(new Error('Нет связи с библиотекой. Проверь интернет и попробуй ещё раз.')); };
    document.head.appendChild(script);
  }));
  return libs.get(name);
}
function setUploadStatus(text, error = false) { $('uploadStatus').textContent = text; $('uploadStatus').classList.toggle('error', error); }
function showUpload(source = 'report') { if (state.busy || state.exportBusy || $('uploadModal').open) return; goal('open_upload', { source, from_demo: state.demo }); if (state.demo) goal('demo_to_upload', { source }); setUploadStatus(''); $('guideDialog').close(); $('uploadModal').showModal(); }
function showGuide() { goal('view_guide'); $('uploadModal').close(); if (!$('guideDialog').open) $('guideDialog').showModal(); }
function refreshSlides() { state.slides = ReportView.build(state.report, { hideName: state.hideName, hiddenSearches: state.hiddenSearches }); }
function analysisErrorReason(error) {
  const message = error?.message || '';
  if (message === 'Слишком большой объём TXT') return 'txt_size';
  if (message === 'Неизвестная структура TXT') return 'txt_schema';
  if (error instanceof SyntaxError) return 'invalid_json';
  if (/^Архив больше/.test(message)) return 'too_large';
  if (/^Выбери файл ZIP/.test(message)) return 'format';
  if (/^В ZIP не найден/.test(message)) return 'missing_json';
  if (/^(Формат не распознан|Файл пуст|Неверный формат JSON)/.test(message)) return 'schema';
  if (/^В архиве нет активности/.test(message)) return 'no_activity';
  if (/^(В файлах разные аккаунты|Выберите архивы одной платформы)/.test(message)) return 'merge';
  if (/^Не удалось загрузить библиотеку/.test(message)) return 'library';
  if (error?.name === 'NotReadableError') return 'read';
  return 'other';
}
function uploadInfo(file) {
  const ext = file.name.match(/\.(zip|json|txt|mp4|mov|rar|7z|html)$/i)?.[1].toLowerCase() || 'other';
  const mb = file.size / 1048576;
  return { file_type: ext, size_mb: mb <= 1 ? '0-1' : mb <= 10 ? '1-10' : mb <= 50 ? '10-50' : mb <= 250 ? '50-250' : mb <= 500 ? '250-500' : '500+',
    zip_txt: 'unknown', zip_json: 'unknown', zip_instagram: 'unknown' };
}
function showUploadError(reason, info, file) {
  const messages = {
    too_large: ['Файл больше 250 МБ', 'Размер файла — ' + Math.ceil(file.size / 1048576) + ' МБ. Если это ZIP, распакуй его и выбери отдельно user_data.json размером до 250 МБ.'],
    format: ['Этот формат не подходит', 'Выбери ZIP из TikTok или файл user_data.json из него.'],
    zip: ['Не удалось открыть ZIP', 'Скачай архив заново или распакуй его и выбери user_data.json.'],
    invalid_json: ['Не удалось прочитать JSON', 'Скачай выгрузку заново и выбери исходный ZIP или JSON.'],
    missing_json: ['Не нашли данные TikTok в ZIP', 'Нужен исходный архив TikTok с данными JSON или TXT.'],
    txt_schema: ['Не удалось распознать разделы TXT', 'Выбери исходный ZIP из TikTok. Если формат отличается, запроси выгрузку JSON.', 'guide'],
    txt_size: ['Слишком большой объём TXT', 'После распаковки разделы превышают 100 МБ. Запроси меньше разделов или выбери JSON.'],
    schema: ['Не узнаём структуру файла', 'Выбери исходный ZIP или user_data.json из выгрузки TikTok.'],
    no_activity: ['Нет активности за выбранный год', 'Выбери другой год и загрузи файл ещё раз. Если год верный, запроси выгрузку со всеми разделами.', 'year'],
    merge: ['Архивы не подходят друг другу', 'Выбери файлы одного аккаунта TikTok.'],
    library: ['Не загрузился модуль для ZIP', 'Проверь подключение к интернету или выбери распакованный JSON.'],
    read: ['Браузер не прочитал файл', 'Сохрани файл на устройстве и выбери его заново.'],
    other: ['Не удалось собрать итоги', 'Попробуй загрузить исходный ZIP или JSON ещё раз.']
  };
  let message = messages[reason];
  if (reason === 'missing_json' && info.zip_instagram === 'yes')
    message = ['Похоже, это архив Instagram', 'Для него есть отдельный сервис. Там нужно будет выбрать файл заново.', 'instagram'];
  else if (reason === 'missing_json' && info.zip_json === 'other')
    message = ['В ZIP есть JSON с другим именем', 'Распакуй архив и выбери JSON с данными TikTok отдельно.'];
  else if (info.file_type === 'txt')
    message = ['Выбери ZIP целиком', 'Для TXT нужны папки исходной выгрузки. Загрузи ZIP из TikTok без распаковки.'];
  const [title, detail, action] = message;
  setUploadStatus('', true);
  const box = $('uploadStatus'), heading = document.createElement('strong');
  heading.textContent = title;
  const link = document.createElement(action === 'instagram' ? 'a' : 'button');
  if (action === 'instagram') {
    link.href = 'https://inst.viktoor.ru/'; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = 'Перейти к итогам Instagram ↗';
  } else {
    link.type = 'button';
    link.textContent = action === 'guide' ? 'Как получить JSON' : action === 'year' ? 'Выбрать год' : 'Выбрать другой файл';
    link.onclick = action === 'guide' ? showGuide : action === 'year' ? () => $('yearSelect').focus() : () => $('zipFileInput').click();
  }
  box.append(heading, detail, link);
  if ($('uploadModal').open) box.scrollIntoView({ block: 'nearest' });
}
async function readExport(file, info) {
  if (file.size > 250 * 1024 * 1024) throw new Error('Архив больше 250 МБ. Выбери JSON с данными без медиафайлов.');
  if (/\.json$/i.test(file.name)) return JSON.parse(await file.text());
  if (!/\.zip$/i.test(file.name)) throw new Error('Выбери файл ZIP или JSON из TikTok.');
  await loadLibrary('JSZip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  let zip;
  try { zip = await JSZip.loadAsync(file); }
  catch (error) { throw Object.assign(error, { zipReadFailed: true }); }
  const entries = Object.values(zip.files).filter(item => !item.dir && !/(^|\/)__MACOSX\//.test(item.name));
  const entry = entries.find(item => /(?:^|\/)user[_ ]?data.*\.json$/i.test(item.name));
  info.zip_txt = entries.some(item => /\.txt$/i.test(item.name)) ? 'yes' : 'no';
  info.zip_json = entry ? 'tiktok_name' : entries.some(item => /\.json$/i.test(item.name)) ? 'other' : 'none';
  info.zip_instagram = entries.some(item => /(?:^|\/)(?:your_instagram_activity\/|connections\/followers_and_following\/|instagram_activity\/)/i.test(item.name)) ? 'yes' : 'no';
  if (!entry && info.zip_txt === 'yes' && info.zip_instagram === 'no') {
    info.export_format = 'txt';
    return TikTokText.read(entries);
  }
  if (!entry) throw new Error('В ZIP не найден экспорт TikTok.');
  let content;
  try { content = await entry.async('string'); }
  catch (error) { throw Object.assign(error, { zipReadFailed: true }); }
  return JSON.parse(content);
}
async function handleFiles(files) {
  if (state.busy || !files?.length) return;
  state.busy = true; $('zipFileInput').disabled = true; goal('start_analysis');
  let currentFile, info, hasTxt = false;
  try {
    const exports = [];
    for (const [index, file] of Array.from(files).entries()) {
      currentFile = file; info = uploadInfo(file);
      setUploadStatus(`Читаем файл ${index + 1} из ${files.length}…`);
      try { exports.push(await readExport(file, info)); }
      finally { if (info.export_format === 'txt') hasTxt = true; }
    }
    setUploadStatus('Собираем твою историю…'); await new Promise((resolve) => requestAnimationFrame(resolve));
    if (exports.length > 1) info = { file_type: 'multiple' };
    const merged = DataProviders.merge(exports);
    const report = merged.provider.analyze(merged.data, Number($('yearSelect').value), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    report.fileCount = exports.length; showReport(report, false); goal('analysis_success');
    if (hasTxt) goal('txt_analysis_success');
    if (exports.length > 1) goal('merge_archives'); $('uploadModal').close();
  } catch (error) {
    const reason = error?.zipReadFailed ? 'zip' : analysisErrorReason(error);
    showUploadError(reason, info, currentFile);
    goal('analysis_error', { reason, ...info });
    goal('analysis_error_' + reason);
    if (hasTxt) goal('txt_analysis_error', { reason });
  } finally { state.busy = false; $('zipFileInput').disabled = false; $('zipFileInput').value = ''; }
}
function chartPercent(value, total) {
  const percent = total ? value / total * 100 : 0;
  return percent > 0 && percent < 0.1 ? '<0,1%' : `${percent.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`;
}
function activityChart(title, labels, values, tone) {
  const max = Math.max(...values, 0), total = values.reduce((sum, value) => sum + value, 0);
  if (!max) return '';
  const peak = values.indexOf(max), step = 600 / values.length;
  const bars = values.map((value, i) => {
    const height = value / max * 130, readout = `${labels[i]} — ${chartPercent(value, total)} просмотров`;
    return `<g class="chart-bar${i === peak ? ' is-selected' : ''}" role="button" tabindex="${i === peak ? '0' : '-1'}" aria-pressed="${i === peak}" aria-label="${escapeHTML(readout)}" data-readout="${escapeHTML(readout)}"><title>${escapeHTML(readout)}</title><rect class="chart-hit" x="${i * step}" y="0" width="${step}" height="185" fill="transparent"/><rect class="chart-column" x="${i * step + 3}" y="${150 - height}" width="${Math.max(3, step - 6)}" height="${height}" rx="3" fill="${tone}"/>${labels.length <= 12 || i % 3 === 0 ? `<text x="${i * step + step / 2}" y="174" text-anchor="middle">${escapeHTML(labels[i])}</text>` : ''}</g>`;
  }).join('');
  return `<article class="activity-chart"><div class="chart-heading"><h3>${escapeHTML(title)}</h3><p class="chart-readout" role="status" aria-live="polite">${escapeHTML(labels[peak])} — ${escapeHTML(chartPercent(max, total))} просмотров</p></div><svg viewBox="0 0 600 185" role="group" aria-label="${escapeHTML(title)}: доля просмотров. Стрелки влево и вправо выбирают столбец."><line x1="0" y1="151" x2="600" y2="151" stroke="#19191b20"/>${bars}</svg><p class="chart-touch-hint">Коснись столбца или проведи по графику</p></article>`;
}
function initReportCharts() {
  document.querySelectorAll('.activity-chart').forEach((chart) => {
    const svg = chart.querySelector('svg'), bars = [...chart.querySelectorAll('.chart-bar')];
    const peak = bars.findIndex((bar) => bar.classList.contains('is-selected'));
    let selected = peak;
    const select = (index, focus = false) => {
      if (index === selected && !focus) return;
      selected = index;
      bars.forEach((bar, i) => { bar.classList.toggle('is-selected', i === index); bar.setAttribute('aria-pressed', String(i === index)); bar.setAttribute('tabindex', i === index ? '0' : '-1'); });
      chart.querySelector('.chart-readout').textContent = bars[index].dataset.readout;
      if (focus) bars[index].focus();
    };
    const selectAtPointer = (event) => {
      const bounds = svg.getBoundingClientRect();
      select(Math.max(0, Math.min(bars.length - 1, Math.floor((event.clientX - bounds.left) / bounds.width * bars.length))));
    };
    svg.addEventListener('pointerdown', (event) => { if (event.isPrimary && event.button === 0) selectAtPointer(event); });
    svg.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse' || event.buttons === 1) selectAtPointer(event); });
    chart.addEventListener('chart-reset', () => select(peak));
    svg.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') select(peak); });
    svg.addEventListener('pointercancel', () => select(peak));
    svg.addEventListener('focusout', (event) => { if (!svg.contains(event.relatedTarget)) select(peak); });
    bars.forEach((bar, index) => {
      bar.addEventListener('click', () => select(index));
      bar.addEventListener('focus', () => select(index));
      bar.addEventListener('keydown', (event) => {
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % bars.length;
        else if (event.key === 'ArrowLeft') next = (index + bars.length - 1) % bars.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = bars.length - 1;
        else if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault(); select(next, true);
      });
    });
  });
}
function reportCharts(report) {
  const w = report.stats.watchHistory.slideInfo, d = report.details;
  if (!w.realVideoCount) return '';
  return `<section class="report-charts"><div class="section-topline"><h2>Твой ритм в TikTok</h2></div><div class="activity-chart-grid">${activityChart('По часам', Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`), w.hourlyActivity, 'var(--peach)')}${activityChart('По дням недели', ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], [1, 2, 3, 4, 5, 6, 0].map((i) => d.weekdayCounts[i]), 'var(--lime)')}</div></section>`;
}
let secretsObserver = null, secretsViewSent = false;
let secretsUnlocked = false, secretsStorageKey = '', secretShareReport = null, secretActivityReport = null;
function secretKey(report, demo) {
  const raw = JSON.stringify([demo, report.platform, report.year, report.stats.profile.slideInfo.userName, report.stats.watchHistory.slideInfo.realVideoCount, report.stats.watchHistory.slideInfo.dateRange, report.details.secretFacts, report.details.bestie]);
  let hash = 2166136261; for (let i=0; i<raw.length; i++) hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
  return `tiktok-secrets-v1-${(hash >>> 0).toString(16)}`;
}
function renderSecrets() {
  const panel = $('secretAchievements'); if (!panel) return;
  const facts = state.report.details.secretFacts || [];
  panel.hidden = !facts.length; if (!facts.length) return;
  panel.innerHTML = secretsUnlocked ? `<p class="eyebrow">✦ ОТКРЫТО</p><h2 id="secretsTitle" tabindex="-1">TikTok хранит о тебе ${facts.length} ${facts.length === 1 ? 'секрет' : 'секрета'}.</h2><div class="secret-facts">${facts.map((fact, i) => `<article><span class="secret-number">СЕКРЕТ 0${i+1}</span><h3>${escapeHTML(fact.title)}</h3><p>${escapeHTML(fact.text)}</p>${fact.videoId ? `<div class="secret-video-actions"><a class="button light" href="${escapeHTML(fact.videoUrl)}" target="_blank" rel="noopener noreferrer" data-secret-link>Открыть в TikTok ↗</a></div>` : ''}</article>`).join('')}</div>` : `<p class="eyebrow">✦ СКРЫТО В ТВОЕЙ ИСТОРИИ</p><h2 id="secretsTitle">TikTok хранит о тебе ${facts.length} ${facts.length === 1 ? 'секрет' : 'секрета'}.</h2><p>Открой ${facts.length === 1 ? 'секретный факт' : facts.length + ' секретных факта'}: поделись карточкой с другом и возвращайся сюда.</p><div class="secret-locks" aria-label="Все секреты закрыты">${facts.map((fact,i)=>`<div class="secret-locked-card"><span class="secret-lock-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/></svg></span><div><small>СЕКРЕТ 0${i+1}</small><b>${escapeHTML(fact.teaser || 'Что скрывает твоя история?')}</b><span class="secret-redacted" aria-hidden="true"><i></i><i></i></span></div></div>`).join('')}</div><button class="button primary" id="shareToUnlockSecrets">${state.report.details.bestie ? 'Отправить карточку своему бести →' : 'Отправить другу мои итоги →'}</button>${secretActivityReport === state.report ? '<button class="text-button secret-confirm-inline" id="confirmSecretsInline">Уже отправил — открыть все секреты</button>' : ''}<p class="secret-footnote">После отправки нажми «Готово, поделился» — откроются все секреты.</p>`;
  if ($('confirmSecretsInline')) $('confirmSecretsInline').onclick = unlockSecrets;
  if (!secretsUnlocked) $('shareToUnlockSecrets').onclick = () => { refreshSlides(); openShare(state.slides.find(slide => slide.id === 'bestie') || state.slides.at(-1), true); reportGoal('secret_share_start'); };
  panel.querySelectorAll('[data-secret-link]').forEach(link => link.onclick = () => reportGoal('secret_tiktok_open', { secret: facts[Array.from(panel.querySelectorAll('.secret-facts article')).indexOf(link.closest('article'))]?.id || 'unknown' }));
  secretsObserver?.disconnect();
  if (!secretsViewSent && typeof IntersectionObserver === 'function') {
    secretsObserver = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      secretsViewSent = true; secretsObserver.disconnect();
      reportGoal('secrets_view', { unlocked: secretsUnlocked, count: facts.length });
    }, { threshold: 0.15 });
    secretsObserver.observe(panel);
  }
}
function markSecretShareActivity(method) {
  if (secretShareReport !== state.report) return;
  reportGoal('secret_share_action', { method });
  secretActivityReport = state.report; renderSecrets();
  $('confirmSecretShare').disabled = false;
}
function unlockSecrets() {
  if (secretActivityReport !== state.report) return;
  secretsUnlocked = true; try { localStorage.setItem(secretsStorageKey, 'unlocked'); } catch {}
  $('shareDialog').close(); renderSecrets(); $('secretsTitle').focus({ preventScroll: true }); $('secretAchievements').scrollIntoView({ behavior: 'smooth', block: 'start' }); reportGoal('secrets_unlocked', { confirmation: 'self_reported' });
}
function showReport(report, demo) {
  state.feedback = {};
  coffeeSeen.clear();
  state.supportArm = !demo && holidaySupport ? experimentGroup('ny_support_v1', 0.3) : null;
  if (state.supportArm) {
    if (typeof ym === 'function') ym(99841001, 'params', { ny_support_v1: state.supportArm });
    goal('ny_support_start', { ny_support_v1: state.supportArm });
  }
  state.report = report; state.demo = demo; state.storyFinalReached = false; state.hideName = false; state.hiddenSearches = new Set();
  secretsObserver?.disconnect(); secretsViewSent = false;
  secretsStorageKey = secretKey(report, demo); secretsUnlocked = false; secretShareReport = null; secretActivityReport = null;
  try { secretsUnlocked = localStorage.getItem(secretsStorageKey) === 'unlocked'; } catch {}
  refreshSlides(); state.selected = new Set(state.slides.map((slide) => slide.id));
  $('mainContent').hidden = true; $('mainResults').hidden = false;
  const { stats, details, year } = report;
  const name = stats.profile.slideInfo.userName || 'Твой год';
  const w = stats.watchHistory.slideInfo;
  const tableGroups = [
    { title: '▶ Просмотры', rows: [ ['Просмотров за год', ReportView.number(w.videoCount)], ['Время в ленте за год', `${w.totalWatchTimeHours} ч`], ...Object.entries(stats.watchHistory.tableData).filter(([key]) => key !== 'Итоги года')] },
    { title: '♥ Лайки', rows: Object.entries(stats.likes.tableData) },
    { title: '✦ Ритм и рекорды', rows: [['Дней подряд с TikTok', details.longestStreak], ['Ночей в ленте', details.nightDays], ['Рекордный заход', details.longestSession ? ReportView.minutes(details.longestSession.minutes) : 'Нет данных'], ['Видео в рекордном заходе', details.longestSession?.count || 0], ['Лайков внутри захода', details.longestSession?.likes || 0]] },
    { title: '↗ Общение и интересы', rows: [...Object.entries(stats.comments.tableData), ...Object.entries(stats.shares.tableData), ...Object.entries(stats.live.tableData), ['Поисковых запросов', details.searchCount], ['Разных запросов', details.searches.length], ['Сохранено за год', details.favorites], ...(details.bestie ? [['Самый активный собеседник', `@${details.bestie.name}`], ['Сообщений в этом диалоге', details.bestie.count]] : [])] },
  ];
  const rowCount = tableGroups.reduce((sum, group) => sum + group.rows.length, 0);
  let visibleRow = 0;
  const table = tableGroups.map((group, index) => `<tbody class="table-group" ${index ? 'data-extra hidden' : ''}><tr class="table-group-heading"><th colspan="2">${group.title}</th></tr>${group.rows.map(([key, value]) => { const hidden = ++visibleRow > 8; return `<tr ${hidden ? 'data-extra hidden' : ''}><th scope="row">${escapeHTML(key)}</th><td>${escapeHTML(value)}</td></tr>`; }).join('')}</tbody>`).join('');
  $('mainResults').innerHTML = `${demo ? '<section class="demo-convert"><div><p class="eyebrow">СЕЙЧАС ТЫ СМОТРИШЬ ПРИМЕР</p><h2>А что было в твоей ленте?</h2><p>Загрузи свой архив TikTok и получи личные итоги.</p></div><div class="demo-convert-actions"><button class="button primary" id="demoOwnReport">Создать мои итоги</button><button class="text-button" id="demoFileGuide">У меня пока нет файла</button></div></section>' : ''}<header class="results-header dashboard-header">${demo ? '<span class="result-demo">ДЕМО · ВЫМЫШЛЕННАЯ ИСТОРИЯ</span>' : ''}<p class="eyebrow">${year} · ${escapeHTML(report.platformName)}</p><h1>${escapeHTML(name)}, твои <em>итоги года.</em></h1><p>${w.realVideoCount ? `${escapeHTML(w.dateRange)} · история просмотров` : 'Итоги по доступным разделам файла'}${report.fileCount > 1 ? ` · объединено файлов: ${report.fileCount}` : ''}</p></header>
  <div class="dashboard-layout"><div class="dashboard-primary"><section class="story-launch"><div><span class="eyebrow">ТВОЙ ГОД ЗАСЛУЖИВАЕТ ИСТОРИИ</span><h2>Все твои «ещё одно».<br>В ${state.slides.length} слайдах.</h2><p>Рекорды, привычки и немного дружеского подкола. Включай — это про тебя.</p></div><button class="button primary" id="playReport"><span class="play-disc">▶</span><span>${demo ? 'Посмотреть сторис-пример' : 'Смотреть мои итоги'}<small>${state.slides.length} слайдов · около двух минут</small></span><b>↗</b></button><p class="launch-hint">Тап — следующий слайд · удержание или пробел — пауза</p></section>
  ${extraSupport() ? coffeeBlock('report') : ''}
  <section id="secretAchievements" class="secret-achievements" aria-labelledby="secretsTitle"></section>
  ${reportCharts(report)}
  <section class="numbers-panel"><div class="section-topline"><h2>Вся твоя статистика</h2><span>${rowCount} показателей</span></div><table class="result-table" id="reportNumbers">${table}</table><button class="numbers-expand" id="toggleNumbers" aria-expanded="false">Показать все показатели (${rowCount}) ↓</button></section>
  </div>
  <aside class="dashboard-summary"><p class="eyebrow">ТВОЙ ГОД НА ОДНОЙ КАРТОЧКЕ</p><div class="summary-preview">${ReportView.card(state.slides.at(-1))}</div><button class="button dark summary-share" id="shareSummary">↗ Поделиться моими итогами</button><div class="summary-tools"><button class="button light" id="saveSummary">↓ Сохранить картинку</button><button class="button light" id="summaryCopyLink">Ссылка на сервис</button></div><p id="summaryStatus" role="status"></p><button class="text-button" id="openExport">Выбрать слайды для карусели →</button></aside></div>
  <a class="instagram-promo" href="https://inst.viktoor.ru/?utm_source=tiktok&amp;utm_medium=cross_promo&amp;utm_campaign=wrapped_2026" data-instagram-promo="report"><p class="eyebrow">А ЧТО БЫЛО В INSTAGRAM?</p><h3>Смотри, это мы.<br>Твой год в Reels.</h3><p>Лайки, сохранения и друзья, с которыми у вас общая лента мемов.</p><span>Получить мои итоги Instagram</span></a>
  <p class="youtube-history"><a href="https://yt.viktoor.ru/?utm_source=tiktok&amp;utm_medium=cross_promo&amp;utm_campaign=wrapped_2026" target="_blank" rel="noopener noreferrer" data-youtube-history>Когда ты подписался на любимые каналы YouTube? <strong>Узнать даты ↗</strong></a></p>
  <details class="method"><summary>Как считаются итоги?</summary><p>TikTok передаёт ограниченную историю просмотров. Пропущенные дни оцениваются по средней активности отдельно для каждого дня недели. Для текущего года — до последней даты истории, без будущих дней. Для оценки нужно не менее четырёх недель и 100 просмотров. При объединении архивов одинаковые события удаляются.</p><p>Время в ленте рассчитывается из среднего просмотра в 15 секунд. Заходы разделяются паузами более 30 минут; рекордный заход — интервал между первым и последним просмотром. Лайки на просмотр и рекорды считаются по доступной истории. Ночью считаем период с 00:00 до 05:00 в твоём часовом поясе.</p><p>Лайки, комментарии, поиски, сохранения, эфиры и сообщения фильтруются по выбранному году. Если в архиве есть переписки, собеседник определяется по числу сообщений — тексты переписок не показываются. Твой стиль — развлекательное описание привычек.</p></details><div class="result-ad" id="resultAd"></div>${demo || extraSupport() ? '' : coffeeBlock('report')}<div class="return-home"><button class="text-button" id="uploadMore">${demo ? 'Создать мои итоги' : 'Загрузить другие файлы'}</button><button class="text-button" id="backHome">← На главную</button></div>`;
  mountCinemaExperiment($('mainResults').querySelector('.numbers-panel'), w.totalWatchTimeHours, demo);
  renderSecrets();
  initReportCharts();
  $('toggleNumbers').onclick = () => {
    const expanded = $('toggleNumbers').getAttribute('aria-expanded') !== 'true';
    $('reportNumbers').querySelectorAll('[data-extra]').forEach((row) => { row.hidden = !expanded; });
    $('toggleNumbers').setAttribute('aria-expanded', expanded);
    $('toggleNumbers').textContent = expanded ? 'Свернуть дополнительные показатели ↑' : `Показать все показатели (${rowCount}) ↓`;
  };
  $('shareSummary').onclick = () => openShare(state.slides.at(-1));
  $('summaryCopyLink').onclick = async () => {
    try { await navigator.clipboard.writeText('https://tiktok.viktoor.ru/'); $('summaryStatus').textContent = 'Ссылка на сервис скопирована. Личные данные не передаются.'; reportGoal('copy_service_link'); }
    catch { $('summaryStatus').textContent = 'Ссылка: https://tiktok.viktoor.ru/'; }
  };
  $('playReport').onclick = startStory; $('openExport').onclick = openExport;
  observeCoffee();
  $('saveSummary').onclick = async () => {
    const button = $('saveSummary'); button.disabled = true;
    try { await saveSingle(state.slides.at(-1)); } catch (error) { button.textContent = error.message; }
    finally { button.disabled = false; }
  };
  if (demo) { $('demoOwnReport').onclick = () => startOwnReport('demo_banner'); $('demoFileGuide').onclick = showGuide; }
  $('uploadMore').onclick = () => { if (!state.demo) goal('reset_analysis'); showUpload('report_footer'); };
  $('backHome').onclick = () => { state.demo = false; state.report = null; state.slides = []; $('mainResults').innerHTML = ''; $('mainResults').hidden = true; $('mainContent').hidden = false; window.scrollTo({ top: 0 }); };
  window.scrollTo({ top: 0 });
  if (!demo && window.yaContextCb) window.yaContextCb.push(() => {
    if (state.report !== report || !document.getElementById('resultAd')) return;
    Ya.Context.AdvManager.render({ blockId: 'R-A-18304330-2', renderTo: 'resultAd' });
  });
}
function clearStoryTimer() { cancelAnimationFrame(state.timer); state.timer = null; }
function startStory() {
  refreshSlides(); state.greetingShown = false; state.storyFinalReached = false; state.index = 0; state.paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!$('storyDialog').open) { state.focusBeforeStory = document.activeElement; $('storyDialog').showModal(); } renderStory(); goal(state.demo ? 'demo_play' : 'play_recap');
}
function updatePauseControl() {
  $('pauseStory').hidden = !state.paused;
  $('pauseStory').textContent = 'Ⅱ Пауза';
  $('pauseStory').setAttribute('aria-label', 'Продолжить историю');
}
function setStoryPaused(paused) {
  if (state.paused === paused) return;
  if (paused && state.tickStart != null) state.elapsed += performance.now() - state.tickStart;
  state.paused = paused; state.tickStart = null; clearStoryTimer();
  updatePauseControl();
  if (!paused) state.tickStart = performance.now();
  state.timer = requestAnimationFrame(tickStory);
}
function paintStory(elapsed, now = performance.now()) {
  const progress = $('storyProgress').children[state.index]?.firstElementChild;
  if (progress) progress.style.width = `${Math.min(100, elapsed / state.duration * 100)}%`;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let countersFinished = true;
  for (const counter of state.counters || []) {
    const position = reduced ? 1 : Math.max(0, Math.min(1, (now - state.contentStartedAt - counter.delay) / 1100));
    if (position < 1) countersFinished = false;
    const value = counter.value * (1 - Math.pow(1 - position, 3));
    counter.element.textContent = position >= 1 ? counter.final : counter.format(value);
  }
  return countersFinished;
}
function tickStory(now) {
  if (!$('storyDialog').open) return;
  const elapsed = state.paused ? state.elapsed : state.elapsed + now - state.tickStart;
  const countersFinished = paintStory(elapsed, now);
  if (state.paused) {
    if (!countersFinished) state.timer = requestAnimationFrame(tickStory);
    return;
  }
  if (elapsed >= state.duration) {
    if (state.index < state.slides.length - 1) moveStory(1);
    else { state.elapsed = state.duration; state.tickStart = null; state.paused = true; updatePauseControl(); }
    return;
  }
  state.timer = requestAnimationFrame(tickStory);
}
const feedbackReasons = { stats:'Больше цифр', design:'Оформление', accuracy:'Точность', other:'Другое' };
function renderFinalFeedback() {
  const feedback = state.feedback;
  const panel = $('finalFeedback');
  const record = name => goal('feedback_' + name, { source:'story_final' });
  if (!feedback.seen) { feedback.seen = true; record('view'); }
  if (!feedback.rating) {
    panel.innerHTML = '<strong>Как тебе твои итоги?</strong><div class="feedback-options"><button data-rating="great">😍 Очень</button><button data-rating="ok">🙂 Нормально</button><button data-rating="poor">😐 Не особо</button></div>';
  } else if (feedback.rating === 'great' && extraSupport()) {
    panel.innerHTML = '<strong>Спасибо! Рад, что тебе понравилось ❤️</strong>';
  } else if (feedback.rating === 'great' && holidaySupport) {
    panel.innerHTML = holidayPitch() + coffeeLink('final');
    panel.querySelector('a').dataset.pitch = coffeeGroup();
    observeCoffee();
  } else if (feedback.rating === 'great') {
    const copy = experimentGroup('da_pitch_v1') === 'A' ? 'author' : 'project';
    const pitch = copy === 'author'
      ? '<img src="/images/viktor.png" alt="" width="46" height="46"><div><strong>Привет, я Виктор 👋</strong><span>Я сделал эти итоги в свободное время. Рад, что тебе понравилось!</span></div>'
      : '<b aria-hidden="true">♥</b><div><strong>Итоги TikTok и в 2027-м</strong><span>Помоги сохранить сервис бесплатным и добавить новые разделы.</span></div>';
    panel.innerHTML = '<div class="final-pitch">' + pitch + '</div>' + coffeeLink('final');
    panel.querySelector('a').dataset.pitch = copy;
    observeCoffee();
  } else if (feedback.rating === 'poor' && !feedback.reason) {
    panel.innerHTML = '<strong>Что стоит улучшить?</strong><div class="feedback-options reasons">' +
      Object.entries(feedbackReasons).map(([key,label]) => '<button data-reason="' + key + '">' + label + '</button>').join('') + '</div>';
  } else {
    panel.innerHTML = '<strong>Спасибо за ответ!</strong>';
  }
  panel.onclick = event => {
    const choice = event.target.closest('button');
    if (!choice) return;
    if (choice.dataset.rating && !feedback.rating) {
      feedback.rating = choice.dataset.rating;
      record(feedback.rating);
    } else if (choice.dataset.reason && !feedback.reason) {
      feedback.reason = choice.dataset.reason;
      record('reason_' + feedback.reason);
    } else return;
    renderFinalFeedback();
  };
}

// Keep the greeting outside the user's slides, including exports and share previews.
function showGreeting() {
  state.greetingShown = true;
  const dialog = document.createElement('dialog');
  dialog.className = 'ny-greeting';
  dialog.setAttribute('aria-labelledby', 'ny-title');
  dialog.innerHTML = '<div><img src="/images/viktor.png" width="88" height="88" alt="">' +
    '<p class="eyebrow">ПРИВЕТ, Я ВИКТОР 👋</p><h2 id="ny-title">С Новым годом!</h2>' +
    '<p>Я сделал этот сайт в свободное время, чтобы каждый мог бесплатно посмотреть свои итоги.</p>' +
    '<p>Если я поднял тебе настроение, можешь поздравить меня небольшим донатом через DonationAlerts 🎄</p>' +
    coffeeLink('greeting') + '<button type="button" autofocus>К моим итогам →</button></div>';
  document.body.append(dialog);
  const next = () => dialog.close();
  dialog.querySelector('button').onclick = next;
  dialog.onkeydown = event => {
    if (event.key === 'ArrowRight') next();
    if (event.key === 'ArrowLeft') dialog.close('back');
  };
  const timer = state.paused ? null : setTimeout(next, 9000);
  dialog.onclose = () => {
    clearTimeout(timer);
    dialog.remove();
    if (!$('storyDialog').open) return;
    if (dialog.returnValue === 'back') state.index = Math.max(0, state.index - 1);
    renderStory();
  };
  dialog.showModal();
  observeCoffee();
}
function renderStory() {
  clearStoryTimer(); (state.entryAnimations || []).forEach((animation) => animation.cancel());
  state.elapsed = 0; state.tickStart = null; state.entryAnimations = []; state.counters = []; state.contentStartedAt = performance.now();
  const slide = state.slides[state.index];
  if (slide.kind === 'summary' && extraSupport() && !state.greetingShown) return showGreeting();
  $('storyStage').innerHTML = ReportView.card(slide);
  state.duration = slide.list || slide.bars || slide.traits || slide.kind === 'summary' ? 11000 : 8500;
  $('storyProgress').innerHTML = state.slides.map((item, index) => `<button aria-label="Слайд ${index + 1}: ${escapeHTML(item.title)}" ${index === state.index ? 'aria-current="step"' : ''} class="${index < state.index ? 'done' : ''}" data-index="${index}"><i></i></button>`).join('');
  $('storyCounter').textContent = `${state.index + 1} / ${state.slides.length}`;
  updatePauseControl(); $('prevStory').disabled = state.index === 0;
  $('nextStory').textContent = state.index === state.slides.length - 1 ? '✓' : '→';
  $('nextStory').setAttribute('aria-label', state.index === state.slides.length - 1 ? 'Вернуться к отчёту' : 'Следующий слайд');
  $('storyDialog').classList.toggle('story-finale', slide.kind === 'summary');
  let finale = $('storyFinaleActions');
  if (!finale) { finale = document.createElement('div'); finale.id = 'storyFinaleActions'; finale.className = 'story-finale-actions'; $('storyDialog').appendChild(finale); }
  finale.hidden = slide.kind !== 'summary';
  finale.innerHTML = slide.kind === 'summary' ? `${state.demo ? '<button class="button primary" id="finaleOwnReport">Создать мои итоги</button>' : '<button class="button primary" id="finaleShare">Поделиться моими итогами ↗</button>'}<button class="text-button" id="finaleReplay">↻ Посмотреть ещё раз</button><button class="text-button" id="finaleReport">Вернуться к статистике →</button>` : '';
  if (slide.kind === 'summary' && !state.demo) {
    $('finaleShare').insertAdjacentHTML('afterend', '<section id="finalFeedback" aria-live="polite"></section>');
    renderFinalFeedback();
  }
  if (slide.kind === 'summary') { if (!state.storyFinalReached) { reportGoal('recap_final'); state.storyFinalReached = true; } if (state.demo) $('finaleOwnReport').onclick = () => startOwnReport('demo_finale'); else $('finaleShare').onclick = () => { setStoryPaused(true); openShare(slide); }; $('finaleReplay').onclick = startStory; $('finaleReport').onclick = closeStory; }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const card = $('storyStage').firstElementChild;
  if (!reduced) {
    const elements = [...card.querySelector('.card-main').children, card.querySelector('.story-joke')];
    elements.forEach((element, index) => {
      const animation = element.animate([{ opacity: 0, transform: 'translateY(22px) scale(.97)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { duration: 520, delay: index * 110, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
      state.entryAnimations.push(animation);
    });
    card.querySelectorAll('.story-bars i').forEach((bar, index) => {
      const animation = bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 700, delay: 350 + index * 35, easing: 'ease-out', fill: 'both' });
      bar.style.transformOrigin = 'left'; state.entryAnimations.push(animation);
    });
  }
  if (slide.counter) {
    const element = card.querySelector('.story-value');
    const format = slide.counter.format === 'minutes' ? (value) => ReportView.minutes(Math.round(value)) : (value) => `${ReportView.number(Math.round(value))}${slide.counter.suffix || ''}`;
    element.setAttribute('aria-label', slide.value);
    state.counters.push({ element, value: slide.counter.value, final: slide.value, format, delay: 110 });
  }
  card.querySelectorAll('.story-tiles strong').forEach((element) => {
    const final = element.textContent; const clean = final.replace(/[\s\u00a0\u202f]/g, '');
    if (!/^\d+(?:[.,]\d+)?$/.test(clean)) return;
    const decimals = clean.includes('.') || clean.includes(',') ? 1 : 0;
    state.counters.push({ element, value: Number(clean.replace(',', '.')), final, format: (value) => value.toLocaleString('ru-RU', { maximumFractionDigits: decimals, minimumFractionDigits: decimals }), delay: 350 });
  });
  paintStory(0);
  if (!state.paused) state.tickStart = performance.now();
  state.timer = requestAnimationFrame(tickStory);
}
function moveStory(delta) {
  if (state.exportBusy) return;
  if (state.index + delta >= state.slides.length) { closeStory(); return; }
  state.index = Math.max(0, state.index + delta); state.paused = false; renderStory();
}
function closeStory() { clearStoryTimer(); $('storyDialog').close(); state.focusBeforeStory?.focus(); }
function openExport() {
  refreshSlides(); $('hideName').checked = state.hideName; $('exportStatus').textContent = '';
  renderExportChoices(); $('exportDialog').showModal(); reportGoal('open_export');
}
function renderExportChoices() {
  refreshSlides(); const formatClass = $('exportFormat').value === 'post' ? ' export-post' : '';
  $('slideChoices').innerHTML = state.slides.map((slide) => `<label class="slide-choice"><input type="checkbox" value="${slide.id}" aria-label="Выбрать: ${escapeHTML(slide.title)}" ${state.selected.has(slide.id) ? 'checked' : ''}>${ReportView.shareCard(slide).replace('story-card ', `story-card${formatClass} `)}<span>${escapeHTML(slide.title)}</span></label>`).join('');
  $('searchPrivacy').hidden = !state.report.details.searches.length;
  $('searchChoices').innerHTML = state.report.details.searches.slice(0, 100).map((item, index) => `<label><input type="checkbox" data-search="${index}" ${state.hiddenSearches.has(item.text) ? '' : 'checked'}>${escapeHTML(item.text.slice(0, 100))}</label>`).join('');
  updateSelectionLabel();
}
function updateSelectionLabel() {
  const count = state.slides.filter((slide) => state.selected.has(slide.id)).length;
  $('downloadSelected').textContent = `↓ Скачать выбранные слайды (${count}) · ZIP`; $('downloadSelected').disabled = !count || state.exportBusy;
  $('toggleAllSlides').textContent = count === state.slides.length ? 'Снять выбор' : 'Выбрать все';
}
async function renderPng(slide, format = 'story') {
  await loadLibrary('html2canvas', 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
  await document.fonts.ready; $('exportStage').innerHTML = ReportView.shareCard(slide);
  const element = $('exportStage').firstElementChild; if (format === 'post') element.classList.add('export-post');
  await new Promise((resolve) => requestAnimationFrame(resolve));
  try {
    const originals = [element, ...element.querySelectorAll('*')];
    const styles = originals.map((node, index) => { node.dataset.exportIndex = index; const computed = getComputedStyle(node); return Object.fromEntries(Array.from(computed).map((key) => [key, computed.getPropertyValue(key)])); });
    const canvas = await html2canvas(element, { scale: 1, backgroundColor: null, logging: false, width: 1080, height: format === 'post' ? 1350 : 1920,
      onclone: (doc) => {
        const clone = doc.getElementById('exportStage').firstElementChild;
        [clone, ...clone.querySelectorAll('[data-export-index]')].forEach((node) => {
          Object.entries(styles[Number(node.dataset.exportIndex)]).forEach(([key, value]) => node.style.setProperty(key, value));
          node.style.animation = 'none'; node.style.transition = 'none';
        });
      },
    });
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Не удалось создать картинку.')), 'image/png'));
  } finally { $('exportStage').innerHTML = ''; }
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function openShare(slide, forSecrets = false) {
  if (state.exportBusy) return;
  secretShareReport = forSecrets ? state.report : null;
  $('shareDialog').classList.toggle('for-secrets', forSecrets);
  $('secretShareConfirmation').hidden = !forSecrets; $('confirmSecretShare').disabled = !forSecrets || secretActivityReport !== state.report;
  const request = ++shareRequest;
  sharedBlob = null; sharedName = `${state.report.platform}-${state.report.year}-${slide.id}.png`;
  if (sharedUrl) { URL.revokeObjectURL(sharedUrl); sharedUrl = null; }
  $('sharePreview').replaceChildren(); $('shareStatus').textContent = 'Готовим картинку…';
  $('saveSharedImage').disabled = true; $('nativeShareImage').hidden = true;
  $('shareDialog').showModal(); reportGoal('open_share', { card: slide.id === 'summary' ? 'summary' : 'slide' });
  try {
    state.exportBusy = true;
    const blob = await renderPng(slide);
    if (request !== shareRequest || !$('shareDialog').open) return;
    sharedBlob = blob; sharedUrl = URL.createObjectURL(blob);
    const image = new Image(); image.src = sharedUrl; image.alt = slide.title;
    $('sharePreview').replaceChildren(image); $('shareStatus').textContent = '';
    $('saveSharedImage').disabled = false;
    const file = new File([blob], sharedName, { type: 'image/png' });
    $('nativeShareImage').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (error) { $('shareStatus').textContent = error.message; }
  finally { state.exportBusy = false; }
}
async function saveSingle(slide) {
  if (state.exportBusy) return; state.exportBusy = true;
  try { const blob = await renderPng(slide); downloadBlob(blob, `${state.report.platform}-${state.report.year}-${slide.id}.png`); savedImageGoal(); }
  finally { state.exportBusy = false; }
}
async function downloadSelected() {
  if (state.exportBusy) return;
  const slides = state.slides.filter((slide) => state.selected.has(slide.id)); if (!slides.length) return;
  const report = state.report;
  state.exportBusy = true; updateSelectionLabel();
  $('hideName').disabled = true; $('exportFormat').disabled = true; $('toggleAllSlides').disabled = true;
  $('slideChoices').inert = true; $('searchChoices').inert = true;
  try {
    await loadLibrary('JSZip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'); const zip = new JSZip();
    for (const [index, slide] of slides.entries()) {
      if (!$('exportDialog').open) throw new Error('Сохранение отменено');
      $('exportStatus').textContent = `Создаём слайд ${index + 1} из ${slides.length}…`;
      zip.file(`${String(index + 1).padStart(2, '0')}-${slide.id}.png`, await renderPng(slide, $('exportFormat').value));
    }
    $('exportStatus').textContent = 'Упаковываем слайды…';
    const blob = await zip.generateAsync({ type: 'blob' });
    if (!$('exportDialog').open) throw new Error('Сохранение отменено');
    downloadBlob(blob, `${report.platform}-${report.year}-viktoor.zip`);
    $('exportStatus').textContent = 'Готово! Слайды сохранены в ZIP. Можно загрузить их в сторис или карусель.'; goal(state.demo ? 'demo_download' : 'download_slides');
  } catch (error) { $('exportStatus').textContent = `Не получилось сохранить: ${error.message}`; }
  finally {
    state.exportBusy = false; $('hideName').disabled = false; $('exportFormat').disabled = false; $('toggleAllSlides').disabled = false;
    $('slideChoices').inert = false; $('searchChoices').inert = false; updateSelectionLabel();
  }
}
function defaultRecapYear(now) {
  // January is still the recap season for the year that just ended.
  return now.getFullYear() - (now.getMonth() === 0 ? 1 : 0);
}
function demoReport() {
  const now = new Date();
  const year = defaultRecapYear(now);
  const end = year === now.getFullYear() ? now : new Date(year, 11, 31);
  end.setHours(12, 0, 0, 0);
  const start = Math.max(Date.UTC(year, 0, 1, 0), +end - 150 * 86400000);
  const stamp = (time) => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
  const videos = [], likes = [], searches = [], comments = [], shares = [];
  const terms = ['рецепт сырников', 'куда поехать зимой', 'котики', 'как лечь пораньше', 'уютная квартира'];
  for (let day = 0; start + day * 86400000 <= +end; day++) {
    const localDay = new Date(start + day * 86400000); localDay.setHours(0, 0, 0, 0);
    const base = +localDay; if (day % 13 === 0) continue;
    const count = 20 + day % 9 * 9;
    for (let i = 0; i < count; i++) {
      const time = base + (day % 7 === 0 ? 2 : 17) * 3600000 + i * (30 + day % 40) * 1000;
      if (time > +end) continue;
      const record = { Date: stamp(time), Link: i === 0 ? 'https://www.tiktokv.com/share/video/6718335390845095173/' : `demo-${day}-${i}` }; videos.push(record);
      if (i % 6 === 0) likes.push({ date: record.Date, link: record.Link });
    }
    if (day % 3 === 0) searches.push({ Date: stamp(base), SearchTerm: terms[day % terms.length] });
    if (day % 5 === 0) comments.push({ date: stamp(base), comment: day % 2 ? 'Это я 😂' : 'Сохранил на потом ✨' });
    if (day % 4 === 0) shares.push({ Date: stamp(base), Link: `shared-${day}`, Method: 'Telegram' });
  }
  const data = { Profile: { 'Profile Info': { ProfileMap: { userName: 'твой_ник' } } },
    'Your Activity': { 'Watch History': { VideoList: videos }, Searches: { SearchList: searches }, 'Share History': { ShareHistoryList: shares } },
    'Likes and Favorites': { 'Like List': { ItemFavoriteList: likes }, 'Favorite Videos': { FavoriteVideoList: videos.slice(0, 24) } }, Comment: { Comments: { CommentsList: comments } },
    'Direct Message': { 'Direct Messages': { ChatHistory: { 'Chat History with друг_по_мемам:': Array.from({ length: 24 }, (_, i) => ({ Date: stamp(start + (i + 2) * 86400000), From: i % 3 ? 'твой_ник' : 'друг_по_мемам', Content: 'Демо-сообщение' })) } } } };
  const merged = DataProviders.merge([data]); showReport(merged.provider.analyze(merged.data, year, Intl.DateTimeFormat().resolvedOptions().timeZone), true); goal('view_demo');
}
document.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('click', event => {
    if (event.target.closest('[data-youtube-history]')) goal('open_youtube_history', { source: 'report' });
  });
  document.addEventListener('click', (event) => { const link = event.target.closest('[data-instagram-promo]'); if (link) goal('open_instagram', { source: link.dataset.instagramPromo }); });
  document.addEventListener('pointerdown', (event) => {
    document.querySelectorAll('.activity-chart').forEach((chart) => { if (!chart.querySelector('svg').contains(event.target)) chart.dispatchEvent(new Event('chart-reset')); });
  });
  window.addEventListener('blur', () => { document.querySelectorAll('.activity-chart').forEach((chart) => chart.dispatchEvent(new Event('chart-reset'))); });


  new MutationObserver(syncOverlays).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('close', syncOverlays));
  // Both press and release must be outside: dragging from content must not dismiss it.
  ['uploadModal', 'exportDialog', 'shareDialog'].forEach((id) => {
    const dialog = $(id);
    const isBusy = () => id === 'uploadModal' ? state.busy : state.exportBusy;
    const outside = (event) => {
      const bounds = (id === 'shareDialog' ? dialog.querySelector('.share-panel') : dialog).getBoundingClientRect();
      return event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (event) => { pressedOutside = event.isPrimary && event.button === 0 && outside(event); });
    dialog.addEventListener('pointercancel', () => { pressedOutside = false; });
    dialog.addEventListener('click', (event) => {
      if (pressedOutside && outside(event) && !isBusy()) dialog.close();
      pressedOutside = false;
    });
    dialog.addEventListener('close', () => { pressedOutside = false; });
    dialog.addEventListener('cancel', (event) => { if (isBusy()) event.preventDefault(); });
    dialog.querySelector('form[method="dialog"]')?.addEventListener('submit', (event) => { if (isBusy()) event.preventDefault(); });
  });

  $('confirmSecretShare').onclick = () => { if (!$('confirmSecretShare').disabled) unlockSecrets(); };
  $('shareDialog').addEventListener('close', () => { shareRequest++; });
  $('saveSharedImage').onclick = () => { if (sharedBlob) { downloadBlob(sharedBlob, sharedName); savedImageGoal(); markSecretShareActivity('save_image'); } };
  $('nativeShareImage').onclick = async () => {
    if (!sharedBlob) return;
    try { const file = new File([sharedBlob], sharedName, { type: 'image/png' }); const payload = { files: [file], title: 'Мои итоги TikTok', text: 'Смотри наши итоги! Создай свои на tiktok.viktoor.ru', url: 'https://tiktok.viktoor.ru/' };
      await navigator.share(navigator.canShare?.(payload) ? payload : { files: [file] }); reportGoal('native_share_success'); markSecretShareActivity('native_share'); }
    catch (error) { if (error.name !== 'AbortError') $('shareStatus').textContent = 'Не удалось отправить. Сохрани картинку и отправь её вручную.'; }
  };
  $('copySiteLink').onclick = async () => {
    try { await navigator.clipboard.writeText('https://tiktok.viktoor.ru/'); $('shareStatus').textContent = 'Ссылка на сервис скопирована. Личные данные в неё не входят.'; reportGoal('copy_service_link'); markSecretShareActivity('copy_link'); }
    catch { $('shareStatus').textContent = 'Ссылка на сервис: https://tiktok.viktoor.ru/'; }
  };
  const today = new Date();
  const currentYear = today.getFullYear();
  const recapYear = defaultRecapYear(today);
  for (let year = currentYear; year >= 2018; year--) {
    $('yearSelect').add(new Option(year === currentYear ? `${year} · текущий` : year, year, year === recapYear, year === recapYear));
  }
  ['startButton', 'haveFileButton', 'guideUploadButton'].forEach((id) => $(id).onclick = () => showUpload(id));
  document.querySelectorAll('a[href="https://www.tiktok.com/setting/download-your-data"]').forEach((link) => link.addEventListener('click', () => goal('request_tiktok_data')));
  $('previewDemoButton').onclick = demoReport;
  $('guideLaunchButton').onclick = showGuide; $('guideButton').onclick = showGuide; $('uploadGuideButton').onclick = showGuide; $('demoButton').onclick = demoReport;
  $('navGuide').onclick = (event) => { event.preventDefault(); showGuide(); };
  $('zipFileInput').onchange = (event) => handleFiles(event.target.files);
  $('uploadArea').ondragover = (event) => { event.preventDefault(); $('uploadArea').classList.add('dragover'); };
  $('uploadArea').ondragleave = () => $('uploadArea').classList.remove('dragover');
  $('uploadArea').ondrop = (event) => { event.preventDefault(); $('uploadArea').classList.remove('dragover'); handleFiles(event.dataTransfer.files); };
  $('closeStory').onclick = closeStory;
  // Pointer navigation runs on release so holding the side zones pauses too.
  $('nextStory').onclick = (event) => { if (event.detail === 0) moveStory(1); };
  $('prevStory').onclick = (event) => { if (event.detail === 0) moveStory(-1); };
  $('pauseStory').onclick = () => setStoryPaused(!state.paused); $('storyDialog').onclose = clearStoryTimer;
  $('storyDialog').onkeydown = (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); moveStory(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); moveStory(-1); }
    if (event.code === 'Space' && !event.target.closest('input, textarea, select, button, a, [contenteditable="true"]')) {
      event.preventDefault();
      if (!event.repeat) setStoryPaused(!state.paused);
    }
  };
  $('storyProgress').onclick = (event) => { const button = event.target.closest('button[data-index]'); if (!button || state.exportBusy) return; state.index = Number(button.dataset.index); state.paused = false; renderStory(); };
  let gesture = null, holdTimer;
  $('storyStage').onpointerdown = (event) => {
    if (state.exportBusy || event.button !== 0) return;
    gesture = { x: event.clientX, y: event.clientY, wasPaused: state.paused, held: false };
    $('storyStage').setPointerCapture(event.pointerId);
    holdTimer = setTimeout(() => { if (gesture) { gesture.held = true; setStoryPaused(true); } }, 180);
  };
  $('storyStage').onpointerup = (event) => {
    clearTimeout(holdTimer); if (!gesture) return;
    const previous = gesture; gesture = null;
    const distance = event.clientX - previous.x;
    if (previous.held && !previous.wasPaused && !document.hidden && document.hasFocus()) setStoryPaused(false);
    if (Math.abs(distance) > 50) moveStory(distance < 0 ? 1 : -1);
    else if (!previous.held && Math.abs(event.clientY - previous.y) < 30) moveStory(event.clientX < innerWidth / 2 ? -1 : 1);
  };
  $('storyStage').onpointercancel = () => { clearTimeout(holdTimer); if (gesture?.held && !gesture.wasPaused && !document.hidden && document.hasFocus()) setStoryPaused(false); gesture = null; };
  ['prevStory', 'nextStory'].forEach((id) => { $(id).onpointerdown = $('storyStage').onpointerdown; });
  function pauseOnFocusLoss() {
    clearTimeout(holdTimer); gesture = null;
    if ($('storyDialog').open && !document.querySelector('.ny-greeting[open]')) setStoryPaused(true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnFocusLoss(); });
  window.addEventListener('blur', pauseOnFocusLoss);
  $('saveStory').onclick = async () => {
    setStoryPaused(true); $('saveStory').disabled = true; $('storyStatus').textContent = 'Сохраняем…';
    try { await openShare(state.slides[state.index]); $('storyStatus').textContent = ''; }
    catch (error) { $('storyStatus').textContent = error.message; } finally { $('saveStory').disabled = false; }
  };
  $('hideName').onchange = () => { state.hideName = $('hideName').checked; renderExportChoices(); }; $('exportFormat').onchange = renderExportChoices;
  $('slideChoices').onchange = (event) => { if (event.target.checked) state.selected.add(event.target.value); else state.selected.delete(event.target.value); updateSelectionLabel(); };
  $('searchChoices').onchange = (event) => { const item = state.report.details.searches[Number(event.target.dataset.search)]; if (!item) return; if (event.target.checked) state.hiddenSearches.delete(item.text); else state.hiddenSearches.add(item.text); renderExportChoices(); };
  $('toggleAllSlides').onclick = () => { const all = state.slides.every((slide) => state.selected.has(slide.id)); state.selected = new Set(all ? [] : state.slides.map((slide) => slide.id)); renderExportChoices(); };
  $('downloadSelected').onclick = downloadSelected;
  $('guideScreenButton').onclick = () => openGuideStep(2);
  $('guideNotReadyButton').onclick = () => { $('guideWaitingNote').hidden = false; };
  $('guideWaitingDemo').onclick = () => { $('guideDialog').close(); demoReport(); };
  const steps = [...document.querySelectorAll('.guide-steps > details')];
  const guideTabs = [...document.querySelectorAll('[data-guide-device]')];
  function chooseGuideDevice(device, save = false) {
    guideTabs.forEach(tab => { const active = tab.dataset.guideDevice === device; tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1; });
    $('guidePhonePanel').hidden = device !== 'phone'; $('guideDesktopPanel').hidden = device !== 'desktop';
    if (save) { try { localStorage.setItem('guide-device', device); } catch {} goal('guide_device', { device }); }
  }
  let guideDevice = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches ? 'phone' : 'desktop';
  try { const saved = localStorage.getItem('guide-device'); if (saved === 'phone' || saved === 'desktop') guideDevice = saved; } catch {}
  chooseGuideDevice(guideDevice);
  guideTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => chooseGuideDevice(tab.dataset.guideDevice, true));
    tab.addEventListener('keydown', event => { let next; if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') next = 1-index; else if (event.key === 'Home') next = 0; else if (event.key === 'End') next = 1; else return; event.preventDefault(); chooseGuideDevice(guideTabs[next].dataset.guideDevice, true); guideTabs[next].focus(); });
  });
  function openGuideStep(number) { const step = steps.find(item => item.dataset.step === String(number)); if (!step) return; step.open = true; try { localStorage.setItem('guide-step', String(number)); } catch {} if (!$('guideDialog').open) $('guideDialog').showModal(); $('guideDialog').scrollTop = 0; step.querySelector('summary').focus({ preventScroll: true }); }
  $('guideRequestedButton').onclick = () => { goal('data_request_marked', { device: $('guidePhonePanel').hidden ? 'desktop' : 'phone' }); openGuideStep(3); };
  $('guideDownloadedButton').onclick = () => { goal('data_download_marked'); showUpload('guide_downloaded'); };
  try { const saved = localStorage.getItem('guide-step'); if (saved) steps.forEach((step) => { step.open = step.dataset.step === saved; }); } catch {}
  steps.forEach((step) => step.addEventListener('toggle', () => { if (!step.open) return; steps.forEach((other) => { if (other !== step) other.open = false; }); try { localStorage.setItem('guide-step', step.dataset.step); } catch {} }));
});

// Homepage placement after the guide. Only enable public links with a registered creative.
function mountBrowserOffer() {
  const guide = document.getElementById('guide');
  if (!guide) return;
  const local = ['localhost','127.0.0.1'].includes(location.hostname);
  const erid = 'sd6f654gdfg4';
  function observeOnce(element, event) {
    if (local || !window.IntersectionObserver || !element) return;
    const observer = new IntersectionObserver(entries => {
      if (document.hidden || document.querySelector('dialog[open]') ||
          !entries.some(e => e.isIntersecting && e.intersectionRatio >= .5)) return;
      observer.disconnect();
      if (event === 'browser_home_reach' && typeof ym === 'function') {
        ym(99841001, 'params', { browser_home_reach: 'yes' });
      }
      goal(event);
    }, {threshold:.5});
    observer.observe(element);
  }
  if (!local && !erid) {
    observeOnce(document.querySelector('.search-description h2'), 'browser_home_reach');
    return;
  }
  const slot = document.createElement('aside');
  slot.className = 'yb-promo wrap';
  slot.id = 'browser-offer';
  slot.innerHTML = `<a class="yb-card" target="_blank" rel="noopener sponsored noreferrer">
    <svg viewBox="0 0 80 70" aria-hidden="true" fill="none">
      <g transform="rotate(-9 40 35)">
        <rect x="4" y="5" width="68" height="50" rx="12" fill="#26202e"/>
        <path d="M32 18 51 30 32 42Z" fill="#efff52"/>
        <rect x="19" y="44" width="55" height="20" rx="7" fill="#fff" stroke="#26202e" stroke-width="2"/>
        <path d="M29 54h16m6 0h12" stroke="#7835ed" stroke-width="4" stroke-linecap="round"/>
      </g>
    </svg>
    <span class="yb-copy"><b>Смотри видео с переводом</b>
    <span>Яндекс Браузер озвучивает иностранные видео на русском.</span></span>
    <strong>Скачать Браузер ↗</strong>
  </a>
  <div class="yb-meta">Реклама · <a href="https://yandex.ru/company/contacts" target="_blank" rel="noopener">ООО «Яндекс»</a> · ИНН 7736207543</div>`;
  const link = slot.querySelector('.yb-card');
  if (!local) {
    const url = new URL('https://redirect.appmetrica.yandex.com/serve/678670125213172261?partner_id=831050&appmetrica_js_redirect=0&clid=15675714&banerid=1315675715&full=0');
    url.searchParams.set('erid', erid);
    link.href = url.href;
    link.addEventListener('click', () => goal('browser_home_click'));
  }
  guide.after(slot);
  observeOnce(link, 'browser_home_view');
}
mountBrowserOffer();
