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

function resetEditor() {
  drafts.delete(draftKey());
  activeDate = undefined;
  openEditor(todayKey, null, false);
}

function finishDeleting() {
  resetEditor();
  search.value = '';
  showHistory(true);
  byId('heading').focus();
  const notice = byId('history-status');
  notice.hidden = false;
  notice.textContent = '日記を削除しました。';
  window.scrollTo(0, 0);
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
  byId('total').textContent = (query ? matches.length : all.length).toLocaleString('ja-JP') + ' 件';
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
  for (const key of historyMode || query ? matches : matches.slice(0, 5)) {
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
    button.addEventListener('click', () => {
      openEditor(entryDate(key), key);
      showHistory(false);
      date.focus();
      window.scrollTo(0, 0);
    });
    list.append(button);
  }
}

function showHistory(show) {
  historyMode = show;
  const notice = byId('history-status');
  notice.textContent = '';
  notice.hidden = true;
  editor.hidden = show;
  document.body.classList.toggle('history-mode', show);
  for (const [id, selected] of [['nav-write', !show], ['nav-history', show]]) {
    const button = byId(id);
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  byId('heading').textContent = show ? '記録を見る' : '日記を書く';
  byId('subtitle').textContent = show ? 'これまでに書いた日記を読み返しましょう。' : '今日の気持ちや出来事を、言葉にして残しましょう。';
  byId('history-title').textContent = show ? 'すべての日記' : '最近の日記';
  renderHistory();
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
    if (entry === null) {
      delete next[activeEntry];
    } else if (activeEntry !== null && entryDate(activeEntry) === date.value) {
      next[activeEntry] = entry;
    } else {
      if (activeEntry !== null) delete next[activeEntry];
      next[date.value + '#' + crypto.randomUUID()] = entry;
    }
    localStorage.setItem(storageKey, JSON.stringify(next));
    entries = next;
    return true;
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
byId('nav-write').addEventListener('click', () => showHistory(false));
byId('nav-history').addEventListener('click', () => showHistory(true));
editor.addEventListener('submit', event => {
  event.preventDefault();
  if (!date.value || !date.validity.valid) return;
  const draft = currentDraft();
  if (!draft.title.trim() && !draft.body.trim() && mood === null) {
    status.textContent = '気分・タイトル・本文のいずれかを入力してください。';
    return;
  }
  if (persist(draft)) {
    resetEditor();
    renderHistory();
    status.textContent = '保存しました。';
  }
});
byId('delete').addEventListener('click', () => {
  if (activeEntry === null || !window.confirm('この日記を削除しますか？')) return;
  if (persist(null)) finishDeleting();
});

openEditor(todayKey);
renderHistory();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(error => {
    console.warn('オフライン機能を有効にできませんでした。', error);
  });
}
