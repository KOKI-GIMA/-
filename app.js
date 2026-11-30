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
    /^\d{4,}-\d{2}-\d{2}$/.test(key) &&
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
    updateEditor();
  });
  byId('moods').append(button);
  return button;
});

function updateEditor() {
  moodButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(mood === index)));
  byId('count').textContent = Array.from(body.value).length.toLocaleString('ja-JP') + ' 文字';
  byId('delete').hidden = !Object.hasOwn(entries, activeDate);
}

function currentDraft() {
  return { title: title.value, body: body.value, mood };
}

function openDate(key) {
  if (activeDate) {
    const draft = currentDraft();
    const saved = entries[activeDate] || { title: '', body: '', mood: null };
    if (draft.title !== saved.title || draft.body !== saved.body || draft.mood !== saved.mood) {
      drafts.set(activeDate, draft);
    } else {
      drafts.delete(activeDate);
    }
  }
  activeDate = key;
  date.value = key;
  const entry = drafts.get(key) || entries[key];
  title.value = entry?.title || '';
  body.value = entry?.body || '';
  mood = entry?.mood ?? null;
  status.textContent = storageError ? 'ブラウザの保存データを読み込めませんでした。' : '';
  updateEditor();
}

function dateLabel(key) {
  return new Date(key + 'T00:00:00').toLocaleDateString('ja-JP', { dateStyle: 'long' });
}

function renderHistory() {
  const list = byId('entries');
  const query = search.value.trim().toLocaleLowerCase();
  const all = Object.keys(entries).sort().reverse();
  const matches = all.filter(key => {
    const entry = entries[key];
    return [entry.title, entry.body, key, dateLabel(key), moods[entry.mood]?.[1]].some(value => value?.toLocaleLowerCase().includes(query));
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
    time.dateTime = key;
    time.textContent = [dateLabel(key), moods[entry.mood]?.[0]].filter(Boolean).join('　');
    const name = document.createElement('strong');
    name.textContent = entry.title || '無題の日記';
    const excerpt = document.createElement('p');
    excerpt.textContent = entry.body;
    button.append(time, name);
    if (entry.body) button.append(excerpt);
    button.addEventListener('click', () => {
      openDate(key);
      showHistory(false);
      date.focus();
      window.scrollTo(0, 0);
    });
    list.append(button);
  }
}

function showHistory(show) {
  historyMode = show;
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
    if (entry === null) delete next[activeDate];
    else next[activeDate] = entry;
    localStorage.setItem(storageKey, JSON.stringify(next));
    entries = next;
    drafts.delete(activeDate);
    updateEditor();
    renderHistory();
    return true;
  } catch {
    status.textContent = '保存できませんでした。ブラウザの設定や空き容量を確認してください。';
    return false;
  }
}

date.addEventListener('change', () => {
  if (date.value && date.validity.valid) openDate(date.value);
});
body.addEventListener('input', updateEditor);
search.addEventListener('input', renderHistory);
byId('nav-write').addEventListener('click', () => showHistory(false));
byId('nav-history').addEventListener('click', () => showHistory(true));
editor.addEventListener('submit', event => {
  event.preventDefault();
  if (date.value !== activeDate) return;
  const draft = currentDraft();
  if (!draft.title.trim() && !draft.body.trim() && mood === null) {
    status.textContent = '気分・タイトル・本文のいずれかを入力してください。';
    return;
  }
  if (persist(draft)) status.textContent = '保存しました。';
});
byId('delete').addEventListener('click', () => {
  if (!window.confirm('この日の日記を削除しますか？')) return;
  if (persist(null)) {
    title.value = '';
    body.value = '';
    mood = null;
    updateEditor();
    status.textContent = '削除しました。';
  }
});

openDate(todayKey);
renderHistory();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(error => {
    console.warn('オフライン機能を有効にできませんでした。', error);
  });
}
