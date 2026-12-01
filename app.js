const byId = id => document.getElementById(id);
const editor = byId('editor');
const date = byId('date');
const title = byId('title');
const body = byId('body');
const search = byId('search');
const status = byId('status');
const storageKey = location.hostname.endsWith('.github.io')
  ? new URL('./', location.href).pathname + ':hibi-no-shiori.entries.v1'
  : 'hibi-no-shiori.entries.v1';
const moods = [['☀️', 'とても良い'], ['😊', '良い'], ['🌿', 'ふつう'], ['☁️', 'いまいち'], ['🌧️', 'つらい']];
const today = new Date();
const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
let entries = {};
let drafts = new Map();
let activeDate;
let activeEntry = null;
let mood = null;
let historyMode = false;
let selectedEntry = null;
let storageError = false;

try {
  entries = readEntries();
} catch {
  storageError = true;
}

function readEntries() {
  const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid diary storage');
  }
  return Object.fromEntries(Object.entries(data).filter(([key, entry]) => (
    /^\d{4,}-\d{2}-\d{2}(?:#[0-9a-f-]{36})?$/.test(key) &&
    entry && typeof entry.title === 'string' && typeof entry.body === 'string' &&
    (entry.mood === null || (Number.isInteger(entry.mood) && entry.mood >= 0 && entry.mood < moods.length))
  )));
}

const moodButtons = moods.map(([emoji, label], index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mood';
  const icon = document.createElement('span');
  icon.textContent = emoji;
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon, label);
  button.addEventListener('click', () => {
    mood = mood === index ? null : index;
    clearSaveNotice();
    updateEditor();
  });
  byId('moods').append(button);
  return button;
});

function updateEditor() {
  moodButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(mood === index)));
  byId('count').textContent = Array.from(body.value).length.toLocaleString('ja-JP') + ' 文字';
  byId('delete').hidden = activeEntry === null || !Object.hasOwn(entries, activeEntry);
  byId('cancel-edit').hidden = activeEntry === null;
}

function clearSaveNotice() {
  if (status.textContent === '保存しました。') status.textContent = '';
}

function currentDraft() {
  return { title: title.value, body: body.value, mood };
}

function entryDate(key) {
  return key.split('#', 1)[0];
}

function draftKey() {
  return activeEntry ?? 'new:' + activeDate;
}

function openEditor(day, key = null, restoreDraft = true) {
  if (activeDate) drafts.set(draftKey(), { ...currentDraft(), day: date.value || activeDate });
  activeEntry = key;
  activeDate = day;
  const draft = restoreDraft ? drafts.get(draftKey()) : null;
  const entry = draft ?? (key ? entries[key] : null);
  date.value = draft?.day ?? day;
  title.value = entry?.title ?? '';
  body.value = entry?.body ?? '';
  mood = entry?.mood ?? null;
  status.textContent = storageError ? 'ブラウザの保存データを読み込めませんでした。' : '';
  updateEditor();
}

function resetEditor(restoreDraft = false) {
  drafts.delete(draftKey());
  activeDate = undefined;
  openEditor(todayKey, null, restoreDraft);
}

function showHistoryNotice(message) {
  const notice = byId('history-status');
  notice.hidden = false;
  notice.textContent = message;
}

function dateLabel(key) {
  return new Date(key + 'T00:00:00').toLocaleDateString('ja-JP', { dateStyle: 'long' });
}

function renderHistory() {
  const list = byId('entries');
  const query = search.value.trim().toLocaleLowerCase();
  const all = Object.keys(entries).reverse().sort((a, b) => entryDate(b).localeCompare(entryDate(a)));
  const matches = all.filter(key => {
    const entry = entries[key];
    return [entry.title, entry.body, entryDate(key), dateLabel(entryDate(key)), moods[entry.mood]?.[1]].some(value => value?.toLocaleLowerCase().includes(query));
  });
  const visible = historyMode ? matches : matches.slice(0, 2);
  byId('total').textContent = visible.length.toLocaleString('ja-JP') + ' 件';
  list.replaceChildren();
  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(icon.namespaceURI, 'use');
    icon.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#book');
    icon.append(use);
    const message = document.createElement('p');
    message.textContent = query ? '一致する日記はありません。' : 'まだ日記がありません。';
    empty.append(icon, message);
    list.append(empty);
    return;
  }
  for (const key of visible) {
    const entry = entries[key];
    const button = document.createElement('button');
    button.className = 'entry';
    button.type = 'button';
    const time = document.createElement('time');
    time.dateTime = entryDate(key);
    time.textContent = [dateLabel(entryDate(key)), moods[entry.mood]?.[0]].filter(Boolean).join('　');
    const name = document.createElement('strong');
    name.textContent = entry.title || '無題の日記';
    const excerpt = document.createElement('p');
    excerpt.textContent = entry.body;
    button.append(time, name);
    if (entry.body) button.append(excerpt);
    button.addEventListener('click', () => navigate(true, key));
    list.append(button);
  }
}

function navigate(records, key = null) {
  const nextUrl = records ? '#records' : location.pathname + location.search;
  if (records !== (location.hash === '#records')) history.pushState(null, '', nextUrl);
  showPage(records, key);
  byId('heading').focus();
  window.scrollTo(0, 0);
}

function showPage(records, key = null) {
  if (activeEntry !== null) openEditor(todayKey);
  historyMode = records;
  selectedEntry = records ? key : null;
  const notice = byId('history-status');
  notice.textContent = '';
  notice.hidden = true;
  document.body.classList.toggle('history-mode', records);
  for (const [id, selected] of [['nav-write', !records], ['nav-history', records]]) {
    const button = byId(id);
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  updatePage();
}

function updatePage() {
  const editing = activeEntry !== null;
  const entry = selectedEntry === null ? null : entries[selectedEntry];
  editor.hidden = historyMode && !editing;
  byId('history-card').hidden = Boolean(entry);
  byId('entry-detail').hidden = !entry || editing;
  byId('heading').textContent = editing ? '日記を編集' : entry ? '日記を読む' : historyMode ? '記録を見る' : '日記を書く';
  const subtitle = byId('subtitle');
  subtitle.hidden = Boolean(entry);
  subtitle.textContent = historyMode ? 'これまでに書いた日記を読み返しましょう。' : '今日の気持ちや出来事を、言葉にして残しましょう。';
  byId('history-title').textContent = historyMode ? 'すべての日記' : '最近の日記';
  if (entry) {
    const day = entryDate(selectedEntry);
    const time = byId('detail-date');
    time.dateTime = day;
    time.textContent = dateLabel(day);
    byId('detail-mood').textContent = moods[entry.mood]?.join(' ') ?? '';
    byId('detail-title').textContent = entry.title || '無題の日記';
    byId('detail-body').textContent = entry.body;
  } else {
    renderHistory();
  }
}

function persist(entry) {
  if (storageError) {
    status.textContent = '保存データを読み込めないため、変更を保存できませんでした。';
    return false;
  }
  try {
    const next = readEntries();
    if (activeEntry !== null && !Object.hasOwn(next, activeEntry)) {
      status.textContent = 'この日記は別の画面で削除されました。';
      return false;
    }
    let key = activeEntry;
    if (entry === null) {
      delete next[activeEntry];
    } else if (activeEntry !== null && entryDate(activeEntry) === date.value) {
      next[activeEntry] = entry;
    } else {
      if (activeEntry !== null) delete next[activeEntry];
      key = date.value + '#' + crypto.randomUUID();
      next[key] = entry;
    }
    localStorage.setItem(storageKey, JSON.stringify(next));
    entries = next;
    return key;
  } catch {
    status.textContent = '保存できませんでした。ブラウザの設定や空き容量を確認してください。';
    return false;
  }
}

date.addEventListener('change', () => {
  if (activeEntry === null && date.value && date.validity.valid && date.value !== activeDate) {
    const day = date.value;
    date.value = activeDate;
    openEditor(day);
  }
});
body.addEventListener('input', updateEditor);
editor.addEventListener('input', clearSaveNotice);
search.addEventListener('input', renderHistory);
byId('nav-write').addEventListener('click', () => navigate(false));
byId('nav-history').addEventListener('click', () => navigate(true));
window.addEventListener('hashchange', () => showPage(location.hash === '#records'));
byId('back-to-records').addEventListener('click', () => navigate(true));
byId('edit-entry').addEventListener('click', () => {
  if (selectedEntry === null || !Object.hasOwn(entries, selectedEntry)) return;
  openEditor(entryDate(selectedEntry), selectedEntry);
  byId('history-status').hidden = true;
  updatePage();
  title.focus();
});
byId('cancel-edit').addEventListener('click', () => {
  resetEditor(true);
  navigate(true, selectedEntry);
});
editor.addEventListener('submit', event => {
  event.preventDefault();
  if (editor.hidden || !date.value || !date.validity.valid) return;
  const draft = currentDraft();
  if (!draft.title.trim() && !draft.body.trim() && mood === null) {
    status.textContent = '気分・タイトル・本文のいずれかを入力してください。';
    return;
  }
  const key = persist(draft);
  if (!key) return;
  const editing = activeEntry !== null;
  resetEditor(editing);
  if (editing) {
    navigate(true, key);
    showHistoryNotice('保存しました。');
  } else {
    renderHistory();
    status.textContent = '保存しました。';
  }
});
byId('delete').addEventListener('click', () => {
  if (editor.hidden || activeEntry === null || !window.confirm('この日記を削除しますか？')) return;
  if (persist(null)) {
    resetEditor(true);
    search.value = '';
    navigate(true);
    showHistoryNotice('日記を削除しました。');
  }
});

openEditor(todayKey);
showPage(location.hash === '#records');

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(error => {
    console.warn('オフライン機能を有効にできませんでした。', error);
  });
}
