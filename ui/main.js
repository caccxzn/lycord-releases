const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB
const STORAGE_KEY = 'lycord_profile_v1';

const STATUS_META = {
  online: { label: 'Disponível', cls: 'online' },
  idle: { label: 'Ausente', cls: 'idle' },
  dnd: { label: 'Não pertubar', cls: 'dnd' },
  offline: { label: 'Invisível', cls: 'offline' }
};

const GIF_PRESETS = [
  { name: 'Neon Wave', src: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN2Q5d2F6Z3R0d3J2eW9vZ2h0b2Z6c2Z5d2F6Z3R0/3o7abB06u9bNzA8lu8/giphy.gif' },
  { name: 'Retro Glow', src: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
  { name: 'Cyber Rain', src: 'https://media.giphy.com/media/26AHONQ79FdWZhAI0/giphy.gif' },
  { name: 'Space Loop', src: 'https://media.giphy.com/media/3oKIPEqDGUULpEU0aQ/giphy.gif' }
];

function generateAccountId() {
  const head = String(Math.floor(1000000000 + Math.random() * 9000000000));
  const tail = String(Math.floor(100000000 + Math.random() * 900000000));
  return `${head}${tail}`;
}

const defaultProfile = {
  accountId: generateAccountId(),
  nickname: 'caue',
  bio: 'https://lycord.app',
  status: 'online',
  avatar: '',
  banner: '',
  noteText: '',
  noteMode: '24h',
  noteExpiresAt: null,
  recentAvatars: [],
  recentBanners: []
};

function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultProfile };
    const parsed = JSON.parse(raw);
    return {
      ...defaultProfile,
      ...parsed,
      accountId: /^\d{17,20}$/.test(parsed.accountId || '') ? parsed.accountId : generateAccountId()
    };
  } catch {
    return { ...defaultProfile };
  }
}

let profile = loadProfile();
let muted = false;
let deafened = false;
let inCall = false;
let sharing = false;
let camOn = false;
let noiseOn = true;
let friendFilter = 'online';
let pickerTarget = 'avatar';

const servers = [];
const friends = [];
const pendingRequests = [];

let pushQueue = Promise.resolve();
let localChanges = 0;

function saveProfile(push = true) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)); } catch {}
  if (!push || !session) return;
  localChanges++;
  const body = { token: session.token, profile: { ...profile } };
  pushQueue = pushQueue
    .then(() => api('/profile/save', body))
    .catch(err => alert(`Não foi possível salvar o perfil: ${err.message}`));
}

function getActiveNote() {
  if (!profile.noteText) return '';
  if (profile.noteMode === 'permanent') return profile.noteText;
  if (profile.noteExpiresAt && Date.now() < profile.noteExpiresAt) return profile.noteText;
  profile.noteText = '';
  profile.noteExpiresAt = null;
  saveProfile();
  return '';
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBioWithLinks(bio) {
  const safe = escapeHtml(bio || '');
  return safe.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}

function applyStatusDot(el, status) {
  el.classList.remove('online', 'idle', 'dnd', 'offline');
  el.classList.add(STATUS_META[status]?.cls || 'online');
}

function renderProfileEverywhere() {
  const meta = STATUS_META[profile.status] || STATUS_META.online;
  const activeNote = getActiveNote();

  document.getElementById('displayName').textContent = profile.nickname;
  document.getElementById('dockStatusLabel').textContent = meta.label;
  applyStatusDot(document.getElementById('dockStatusDot'), profile.status);

  document.getElementById('popDisplayName').textContent = profile.nickname;
  document.getElementById('popHandle').textContent = profile.nickname;
  document.getElementById('popBioView').innerHTML = formatBioWithLinks(profile.bio);
  document.getElementById('popMenuStatusText').textContent = meta.label;
  applyStatusDot(document.getElementById('popStatusDot'), profile.status);
  applyStatusDot(document.getElementById('popMenuStatusDot'), profile.status);

  const noteBubble = document.getElementById('popNoteBubble');
  if (activeNote) {
    noteBubble.textContent = activeNote;
    noteBubble.classList.remove('hidden');
  } else {
    noteBubble.classList.add('hidden');
  }

  
  document.getElementById('accountNameValue').textContent = profile.nickname;
  document.getElementById('accountIdValue').textContent = profile.accountId;

  const avatarTargets = [
    document.getElementById('avatar'),
    document.getElementById('popAvatar'),
    document.getElementById('editorAvatar')
  ];
  avatarTargets.forEach(img => {
    if (profile.avatar) img.src = profile.avatar;
    else img.removeAttribute('src');
  });

  const bannerTargets = [
    document.getElementById('banner'),
    document.getElementById('popBanner'),
    document.getElementById('editorBanner')
  ];
  bannerTargets.forEach(el => {
    if (profile.banner) {
      el.style.backgroundImage = `url("${profile.banner}")`;
      el.style.opacity = '1';
    } else {
      el.style.backgroundImage = '';
    }
  });

  applyStatusDot(document.getElementById('editorStatusDot'), profile.status);
}

function toggleSelfPopover(event) {
  event.stopPropagation();
  const pop = document.getElementById('selfPopover');
  pop.classList.toggle('hidden');
  if (pop.classList.contains('hidden')) {
    document.getElementById('statusSubmenu').classList.add('hidden');
  }
}

function toggleStatusMenu(event) {
  event.stopPropagation();
  document.getElementById('statusSubmenu').classList.toggle('hidden');
}

function setPresence(status) {
  profile.status = status;
  saveProfile();
  renderProfileEverywhere();
  document.getElementById('statusSubmenu').classList.add('hidden');
}

function copyAccountId() {
  navigator.clipboard?.writeText(profile.accountId).catch(() => {});
  const el = document.getElementById('copyFeedback');
  if (el) el.textContent = `ID ${profile.accountId} copiado.`;
  const statusEl = document.getElementById('friendStatus');
  if (statusEl) statusEl.textContent = `Seu ID ${profile.accountId} foi copiado.`;
}

function openProfileEditor() {
  document.getElementById('selfPopover').classList.add('hidden');
  document.getElementById('statusSubmenu').classList.add('hidden');

  document.getElementById('editorNickname').value = profile.nickname;
  document.getElementById('editorNote').value = getActiveNote();
  document.getElementById('noteDuration').value = profile.noteMode || '24h';
  document.getElementById('editorBio').value = profile.bio || '';
  updateCounters();

  document.getElementById('profileEditorBackdrop').classList.add('open');
}

function closeProfileEditor() {
  document.getElementById('profileEditorBackdrop').classList.remove('open');
}

function updateCounters() {
  const noteVal = document.getElementById('editorNote').value;
  const bioVal = document.getElementById('editorBio').value;
  const mode = document.getElementById('noteDuration').value;

  document.getElementById('noteCounter').textContent = `${noteVal.length} / 140`;
  document.getElementById('bioCounter').textContent = `${bioVal.length} / 190`;
  document.getElementById('noteExpiryInfo').textContent =
    mode === 'permanent' ? 'Fica no perfil permanentemente.' : 'Expira automaticamente após 24 horas.';
}

function saveProfileEditor() {
  const nick = document.getElementById('editorNickname').value.trim();
  if (nick) profile.nickname = nick;
  profile.bio = document.getElementById('editorBio').value;

  const note = document.getElementById('editorNote').value.trim();
  const mode = document.getElementById('noteDuration').value;
  profile.noteMode = mode;
  profile.noteText = note;
  profile.noteExpiresAt = note && mode === '24h' ? Date.now() + 24 * 60 * 60 * 1000 : null;

  saveProfile();
  renderProfileEverywhere();
  closeProfileEditor();
}

function showPencil(kind) {
  document.getElementById(kind === 'banner' ? 'bannerPencilBtn' : 'avatarPencilBtn').classList.add('visible');
}

function hidePencil(kind) {
  document.getElementById(kind === 'banner' ? 'bannerPencilBtn' : 'avatarPencilBtn').classList.remove('visible');
}

function openMediaPicker(target) {
  pickerTarget = target;
  document.getElementById('mediaPickerTitle').textContent = 'Selecione uma imagem';
  document.getElementById('recentTitle').textContent = target === 'banner' ? 'Banners Recentes' : 'Avatares Recentes';
  document.getElementById('gifLibraryBox').classList.add('hidden');
  renderGifGrid();
  renderRecentGrid();
  document.getElementById('mediaPickerBackdrop').classList.add('open');
}

function closeMediaPicker() {
  document.getElementById('mediaPickerBackdrop').classList.remove('open');
}

function triggerLocalUpload() {
  document.getElementById('pickerFileInput').click();
}

async function handlePickerFile(file) {
  if (!file) return;
  if (file.type === 'image/gif') {
    if (file.size > 3 * 1024 * 1024) return alert('Use um GIF de até 3 MB.');
    const reader = new FileReader();
    reader.onload = () => applySelectedMedia(reader.result);
    return reader.readAsDataURL(file);
  }
  const image = await createImageBitmap(file);
  const scale = Math.min(1, (pickerTarget === 'banner' ? 1200 : 400) / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  applySelectedMedia(canvas.toDataURL('image/webp', 0.85));
}

function toggleGifLibrary() {
  document.getElementById('gifLibraryBox').classList.toggle('hidden');
}

function renderGifGrid() {
  const grid = document.getElementById('gifGrid');
  grid.innerHTML = '';
  GIF_PRESETS.forEach(item => {
    const img = document.createElement('img');
    img.className = 'gif-thumb';
    img.src = item.src;
    img.alt = item.name;
    img.title = item.name;
    img.onclick = () => applySelectedMedia(item.src);
    grid.appendChild(img);
  });
}

function applyCustomGif() {
  const url = document.getElementById('gifCustomUrl').value.trim();
  if (!url) return;
  applySelectedMedia(url);
}

function renderRecentGrid() {
  const grid = document.getElementById('recentGrid');
  const list = pickerTarget === 'banner' ? profile.recentBanners : profile.recentAvatars;
  grid.innerHTML = '';
  list.slice(0, 6).forEach(src => {
    const img = document.createElement('img');
    img.className = 'recent-thumb';
    img.src = src;
    img.alt = 'Recente';
    img.onclick = () => applySelectedMedia(src);
    grid.appendChild(img);
  });
}

function applySelectedMedia(src) {
  if (!src) return;
  if (pickerTarget === 'banner') {
    profile.banner = src;
    profile.recentBanners = [src, ...profile.recentBanners.filter(x => x !== src)].slice(0, 6);
  } else {
    profile.avatar = src;
    profile.recentAvatars = [src, ...profile.recentAvatars.filter(x => x !== src)].slice(0, 6);
  }
  saveProfile();
  renderProfileEverywhere();
  closeMediaPicker();
}

function handleModalBackdrop(event, id) {
  if (event.target.id === id) {
    if (id === 'profileEditorBackdrop') closeProfileEditor();
    if (id === 'mediaPickerBackdrop') closeMediaPicker();
  }
}

/* Navegação, amigos, chat e configurações */
function focusFriendSearch() {
  switchView('friends');
  setTimeout(() => document.getElementById('friendSearch').focus(), 0);
}

function renderBadges() {
  const badges = document.querySelectorAll('.quick-nav .badge');
  if (badges[0]) {
    const online = friends.filter(f => f.state === 'online').length;
    badges[0].textContent = String(online);
    badges[0].style.display = online > 0 ? 'inline-block' : 'none';
  }
  if (badges[1]) {
    badges[1].textContent = String(pendingRequests.length);
    badges[1].style.display = pendingRequests.length > 0 ? 'inline-block' : 'none';
  }
}

function renderDms() {
  const list = document.getElementById('dmList');
  list.innerHTML = friends.length ? '' : '<div class="dm-empty">Nenhuma conversa direta ainda.</div>';
  friends.forEach(f => list.appendChild(friendRow(f)));
}

function friendRow(f, extra = '', actions = []) {
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 4px';
  const img = document.createElement('img');
  img.className = 'avatar';
  if (f.avatar) img.src = f.avatar;
  const text = document.createElement('div');
  text.style.cssText = 'flex:1;min-width:0';
  const name = document.createElement('div');
  name.textContent = f.nickname;
  const sub = document.createElement('div');
  sub.className = 'muted-sm';
  sub.textContent = extra || `@${f.username} · ${f.state === 'online' ? 'Disponível' : 'Offline'}`;
  text.append(name, sub);
  row.append(img, text);
  actions.forEach(([label, fn]) => {
    const btn = document.createElement('button');
    btn.className = 'chip-btn';
    btn.textContent = label;
    btn.onclick = fn;
    row.appendChild(btn);
  });
  return row;
}

function switchView(view, title = 'Amigos') {
  document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  document.getElementById('friendsView').classList.add('hidden');
  document.getElementById('addFriendView').classList.add('hidden');
  document.getElementById('chatView').classList.add('hidden');
  document.getElementById('addFriendTabBtn').classList.remove('active');

  if (view === 'chat') {
    document.getElementById('chatView').classList.remove('hidden');
    document.getElementById('friendTabs').classList.add('hidden');
    document.getElementById('stageTitle').textContent = title;
  } else if (view === 'add-friend') {
    document.getElementById('addFriendView').classList.remove('hidden');
    document.getElementById('friendTabs').classList.remove('hidden');
    document.getElementById('addFriendTabBtn').classList.add('active');
    document.getElementById('stageTitle').textContent = 'Amigos';
  } else {
    document.getElementById('friendsView').classList.remove('hidden');
    document.getElementById('friendTabs').classList.remove('hidden');
    document.getElementById('stageTitle').textContent = view === 'requests' ? 'Solicitações' : 'Amigos';
    if (view === 'requests') friendFilter = 'pending';
    renderFriends();
  }
}

function openAddFriendView() { switchView('add-friend'); }

function setFriendFilter(filter) {
  friendFilter = filter;
  document.querySelectorAll('.tab[data-filter]').forEach(t => t.classList.toggle('active', t.dataset.filter === filter));
  switchView('friends');
}

function renderFriends() {
  const list = document.getElementById('friendsList');
  const term = document.getElementById('friendSearch').value.trim().toLowerCase();
  const match = f => `${f.nickname} ${f.username}`.toLowerCase().includes(term);
  let rows;
  if (friendFilter === 'pending') {
    rows = [
      ...pendingRequests.filter(match).map(f => friendRow(f, `@${f.username} quer ser seu amigo. ${f.note || ''}`, [
        ['Aceitar', () => respondFriend(f.accountId, true)],
        ['Recusar', () => respondFriend(f.accountId, false)]
      ])),
      ...outgoingRequests.filter(match).map(f => friendRow(f, `@${f.username} · pedido enviado`))
    ];
  } else {
    rows = friends.filter(f => f.isFriend && match(f) && (friendFilter === 'all' || f.state === 'online')).map(f => friendRow(f));
  }
  const label = { pending: 'Pendente', online: 'Disponível', all: 'Todos' }[friendFilter];
  document.getElementById('friendsCount').textContent = `${label} — ${rows.length}`;
  list.replaceChildren(...rows);
  if (!rows.length) list.innerHTML = '<div class="empty-state"><div class="empty-title">Nada por aqui.</div></div>';
}

async function addFriend() {
  const input = document.getElementById('friendQuery');
  const note = document.getElementById('friendNote');
  const status = document.getElementById('friendStatus');
  if (!session || !input.value.trim()) {
    status.textContent = 'Informe o nome da conta ou o ID.';
    return;
  }
  try {
    await api('/friends/request', { token: session.token, target: input.value, note: note.value });
    status.textContent = 'Pedido enviado.';
    input.value = note.value = '';
    syncNow();
  } catch (err) {
    status.textContent = err.message;
  }
}

async function respondFriend(accountId, accept) {
  try {
    await api('/friends/respond', { token: session.token, accountId, accept });
    syncNow();
  } catch (err) {
    alert(err.message);
  }
}

function openSettings(tab = 'account') {
  document.getElementById('selfPopover').classList.add('hidden');
  selectSettingsTab(tab);
  document.getElementById('settingsBackdrop').classList.add('open');
}

function closeSettings() {
  document.getElementById('settingsBackdrop').classList.remove('open');
}

function selectSettingsTab(tab) {
  const titles = { account: 'Minha conta', 'account-data': 'Dados de conta', voice: 'Voz e vídeo', system: 'Sistema e Bandeja', appearance: 'Aparência' };
  document.querySelectorAll('.settings-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.settings-section').forEach(s => s.classList.toggle('hidden', s.id !== `tab-${tab}`));
  document.getElementById('settingsTitle').textContent = titles[tab] || 'Configurações';
  renderAccountData();
}

function renderMessage({ text, imgUrl, fileInfo }) {
  const messagesEl = document.getElementById('messages');
  const box = document.createElement('div');
  box.className = 'msg';
  const body = document.createElement('div');
  if (text) {
    const p = document.createElement('div');
    p.textContent = text;
    body.appendChild(p);
  }
  if (imgUrl) {
    const img = document.createElement('img');
    img.src = imgUrl;
    img.style.maxWidth = '300px';
    img.style.borderRadius = '8px';
    img.style.marginTop = '6px';
    body.appendChild(img);
  }
  if (fileInfo) {
    const tag = document.createElement('div');
    tag.style.fontSize = '12px';
    tag.style.color = 'var(--muted)';
    tag.textContent = `Anexo: ${fileInfo}`;
    body.appendChild(tag);
  }
  const actions = document.createElement('div');
  actions.className = 'msg-actions';
  const editBtn = document.createElement('button');
  editBtn.className = 'mini-btn';
  editBtn.textContent = '✏️ Editar';
  editBtn.onclick = () => {
    const target = body.querySelector('div');
    const next = prompt('Editar mensagem:', target?.textContent || '');
    if (next !== null && target) target.textContent = next;
  };
  const delBtn = document.createElement('button');
  delBtn.className = 'mini-btn';
  delBtn.textContent = '🗑️ Apagar';
  delBtn.onclick = () => box.remove();
  actions.append(editBtn, delBtn);
  box.append(body, actions);
  messagesEl.appendChild(box);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function sendMsg() {
  const input = document.getElementById('msgInput');
  const t = input.value.trim();
  if (!t) return;
  renderMessage({ text: t });
  input.value = '';
}

document.getElementById('msgInput').addEventListener('paste', (e) => {
  const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (item) renderMessage({ text: 'Print colado:', imgUrl: URL.createObjectURL(item.getAsFile()) });
});

function handleFile(file) {
  if (!file) return;
  if (file.size > MAX_BYTES) return alert('Limite máximo de 1 GB excedido.');
  renderMessage({ fileInfo: `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)` });
}

function toggleMute() { muted = !muted; document.getElementById('muteBtn').classList.toggle('active', muted); }
function toggleDeafen() { deafened = !deafened; document.getElementById('deafenBtn').classList.toggle('active', deafened); }
function toggleNoise() { noiseOn = !noiseOn; document.getElementById('noiseBtn').classList.toggle('active', !noiseOn); }
function toggleCall() { inCall = !inCall; if (!inCall) { sharing = false; camOn = false; } updateCallUi(); }
function toggleCam() { if (!inCall) return; camOn = !camOn; updateCallUi(); }
function toggleShare() { if (!inCall) return; sharing = !sharing; updateCallUi(); }
function endCall() { inCall = false; sharing = false; camOn = false; updateCallUi(); }

function updateCallUi() {
  document.getElementById('voiceBox').classList.toggle('hidden', !inCall);
  const callBtn = document.getElementById('callBtn');
  callBtn.classList.toggle('active', inCall);
  callBtn.textContent = inCall ? 'Na call' : 'Entrar em call';
  document.getElementById('camBtn').classList.toggle('active', camOn);
  document.getElementById('shareBtn').classList.toggle('active', sharing);
  if (inCall) {
    const tags = ['Call privada'];
    if (camOn) tags.push('Câmera');
    if (sharing) tags.push('Transmitindo');
    document.getElementById('callSub').textContent = tags.join(' · ');
  }
}

function updatePttLabel() {
  const mode = document.getElementById('voiceMode').value === 'ptt' ? 'Aperte para falar' : 'Detecção automática';
  const key = document.getElementById('pttKey').value || 'KeyV';
  document.getElementById('activityPtt').textContent = `${mode}: ${key}`;
}

document.addEventListener('click', () => {
  document.getElementById('selfPopover').classList.add('hidden');
  document.getElementById('statusSubmenu').classList.add('hidden');
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeMediaPicker();
    closeProfileEditor();
    closeSettings();
    document.getElementById('selfPopover').classList.add('hidden');
    return;
  }
  const key = document.getElementById('pttKey').value || 'KeyV';
  if (document.getElementById('voiceMode').value === 'ptt' && e.code === key && !muted && !deafened) {
    document.getElementById('pttBadge').textContent = 'PTT: falando';
    document.getElementById('userSub').classList.add('talking');
  }
});

window.addEventListener('keyup', (e) => {
  const key = document.getElementById('pttKey').value || 'KeyV';
  if (e.code === key) {
    document.getElementById('pttBadge').textContent = 'PTT: solto';
    document.getElementById('userSub').classList.remove('talking');
  }
});

const AUTH_API_URL = 'https://del-stands-saved-birds.trycloudflare.com'; // troque pela URL do servidor publicado
const SESSION_KEY = 'lycord_session_v2';
let serverUrl = AUTH_API_URL; // muda sozinho se o servidor trocar de endereço
let pendingRegistration = null;
let session = null;
let syncRev = '';
const outgoingRequests = [];
let synced = false, syncError = '';

function setAuthFeedback(msg, ok = false) {
  const el = document.getElementById('authFeedback');
  el.textContent = msg;
  el.classList.toggle('ok', ok);
}

function setAuthMode(mode) {
  for (const [id, name] of [['loginForm', 'login'], ['registerForm', 'register'], ['verifyForm', 'verify']]) {
    document.getElementById(id).classList.toggle('hidden', name !== mode);
  }
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabRegister').classList.toggle('active', mode !== 'login');
  setAuthFeedback('');
}

async function api(path, body) {
  let res;
  try {
    res = await fetch(serverUrl + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw new Error('Servidor de autenticação desligado ou inacessível.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && body.token && session?.token === body.token) logoutAccount();
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

// Desativa o botão enquanto espera o servidor
async function withBusy(form, task) {
  const btn = form?.querySelector('.auth-submit');
  if (btn) btn.disabled = true;
  setAuthFeedback('Aguarde...', true);
  try { await task(); }
  catch (err) { setAuthFeedback(err.message); }
  finally { if (btn) btn.disabled = false; }
}

function showScreen(logged) {
  document.getElementById('appShell').classList.toggle('hidden', !logged);
  document.getElementById('authGate').classList.toggle('hidden', logged);
}

// O servidor é a fonte do perfil: cada conta tem o seu
function applyAccount(account) {
  const { profile: saved = {}, ...data } = account;
  const sameLocal = profile.accountId === data.accountId;
  profile = {
    ...defaultProfile,
    bio: '',
    ...data,
    ...saved,
    recentAvatars: sameLocal ? profile.recentAvatars : [],
    recentBanners: sameLocal ? profile.recentBanners : []
  };
  saveProfile(false);
  renderServers();
  renderProfileEverywhere();
  renderAccountData();
}

function clearFriends() {
  syncRev = '';
  synced = false;
  friends.length = pendingRequests.length = outgoingRequests.length = 0;
  renderBadges();
  renderDms();
  renderFriends();
}

function activateSession(data) {
  session = { token: data.token, account: { ...data.account, profile: undefined } };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  clearFriends();
  // Aproveita a personalização que só existia neste PC
  if (!data.account.profile && profile.accountId === data.account.accountId) saveProfile();
  else if (data.account.profile || profile.accountId !== data.account.accountId) applyAccount(data.account);
  showScreen(true);
  setAuthFeedback('');
  renderAccountData();
  renderProfileEverywhere();
  syncNow();
}

async function syncNow() {
  if (!session) return;
  const { token } = session;
  const changes = localChanges;
  try {
    await pushQueue;
    const res = await api('/sync', { token, rev: syncRev });
    if (session?.token !== token || changes !== localChanges || !res.data) return;
    const { account, incoming, outgoing } = res.data;
    friends.splice(0, friends.length, ...res.data.friends
      .map(f => ({ ...f, nickname: account.profile?.nicknames?.[f.accountId] || f.nickname }))
      .sort((a, b) => !!account.profile?.pinned?.[b.accountId] - !!account.profile?.pinned?.[a.accountId]));
    pendingRequests.splice(0, pendingRequests.length, ...incoming);
    outgoingRequests.splice(0, outgoingRequests.length, ...outgoing);
    applyAccount(account);
    applyServers(res.data.servers || [], res.data.invites || []);
    renderBadges();
    renderDms();
    renderFriends();
    syncRev = res.rev;
    synced = true;
    syncError = '';
  } catch (err) {
    syncError = err.message;
    console.error(err);
  }
}
setInterval(syncNow, 5000);

function submitLogin(e) {
  e.preventDefault();
  withBusy(e.target, async () => {
    const data = await api('/auth/login', {
      identifier: document.getElementById('loginIdentifier').value,
      password: document.getElementById('loginPassword').value
    });
    e.target.reset();
    activateSession(data);
  });
}

function submitRegister(e) {
  e.preventDefault();
  const val = id => document.getElementById(id).value;
  if (val('regPassword') !== val('regPasswordConfirm')) return setAuthFeedback('As senhas não coincidem.');
  const body = {
    email: val('regEmail').trim().toLowerCase(),
    username: val('regUsername').trim().toLowerCase(),
    birthdate: val('regBirthdate'),
    password: val('regPassword')
  };
  withBusy(e.target, async () => {
    await api('/auth/send-code', body);
    pendingRegistration = body;
    setAuthMode('verify');
    document.getElementById('verifyHint').textContent = `Enviamos um código para ${body.email}. Veja também o spam.`;
  });
}

function resendCode() {
  if (!pendingRegistration) return;
  withBusy(null, async () => {
    await api('/auth/send-code', pendingRegistration);
    setAuthFeedback('Novo código enviado.', true);
  });
}

function submitVerifyCode(e) {
  e.preventDefault();
  if (!pendingRegistration) return setAuthMode('register');
  withBusy(e.target, async () => {
    const data = await api('/auth/verify', {
      email: pendingRegistration.email,
      code: document.getElementById('verifyCode').value.trim()
    });
    pendingRegistration = null;
    activateSession(data);
  });
}

function logoutAccount() {
  session = null;
  localStorage.removeItem(SESSION_KEY); // mantém perfil e servidores salvos
  closeSettings();
  endCall();
  switchView('friends');
  clearFriends();
  showScreen(false);
  setAuthMode('login');
}

function renderAccountData() {
  const username = profile.username || profile.nickname;
  document.getElementById('accountUsernameValue').textContent = username;
  document.getElementById('accountEmailValue').textContent = profile.email || '-';
  document.getElementById('accountBirthdateValue').textContent = profile.birthdate || '-';
  document.getElementById('popHandle').textContent = `@${username}`;
  const input = document.getElementById('accountUsernameInput');
  input.value = username;
  const days = Math.ceil((30 * 86400000 - (Date.now() - (profile.usernameChangedAt || 0))) / 86400000);
  input.disabled = days > 0;
  document.getElementById('usernameCooldownMsg').textContent =
    days > 0 ? `Bloqueado por mais ${days} dia(s).` : 'Disponível para alterar.';
}

async function updateFixedUsername() {
  const input = document.getElementById('accountUsernameInput');
  if (input.disabled || !session) return;
  try {
    const data = await api('/auth/change-username', { token: session.token, username: input.value });
    applyAccount(data.account);
  } catch (err) {
    document.getElementById('usernameCooldownMsg').textContent = err.message;
  }
}

function openLogoutConfirm() { document.getElementById('logoutConfirmBackdrop').classList.add('open'); }
function closeLogoutConfirm() { document.getElementById('logoutConfirmBackdrop').classList.remove('open'); }
function handleLogoutBackdrop(e) { if (e.target.id === 'logoutConfirmBackdrop') closeLogoutConfirm(); }
function confirmLogoutAccount() { closeLogoutConfirm(); logoutAccount(); }

document.addEventListener('contextmenu', (e) => {
  if (!['INPUT', 'TEXTAREA'].includes(e.target.tagName)) e.preventDefault();
});

const SERVERS_STORAGE_KEY = "lycord_servers_v1";
let draftServerIcon = "";

function saveServers() {
  saveProfile();
}

function renderServers() {
  const rail = document.getElementById("serverList");
  rail.innerHTML = "";
  servers.forEach(srv => {
    const btn = document.createElement("button");
    btn.className = "server-pill";
    btn.title = srv.name;
    if (srv.icon) {
      btn.innerHTML = `<img src="${srv.icon}" alt="${escapeHtml(srv.name)}" style="width:100%;height:100%;border-radius:14px;object-fit:cover" />`;
    } else {
      btn.textContent = (srv.name || "LY").slice(0, 2).toUpperCase();
    }
    btn.onclick = () => switchView("chat", `Servidor · ${srv.name}`);
    rail.appendChild(btn);
  });
}

function openCreateServerModal() {
  draftServerIcon = "";
  document.getElementById("serverIconPreview").classList.add("hidden");
  document.getElementById("serverIconPlaceholder").classList.remove("hidden");
  document.getElementById("serverStepTemplate").classList.remove("hidden");
  document.getElementById("serverStepCustomize").classList.add("hidden");
  document.getElementById("createServerBackdrop").classList.add("open");
}

function closeCreateServerModal() {
  document.getElementById("createServerBackdrop").classList.remove("open");
}

function handleServerBackdrop(e) {
  if (e.target.id === "createServerBackdrop") closeCreateServerModal();
}

function chooseServerTemplate(templateName) {
  const nick = profile?.nickname || "caue";
  const defaultName = templateName === "Meu servidor" ? `Servidor de ${nick}` : `${templateName} · ${nick}`;
  document.getElementById("serverNameInput").value = defaultName;
  document.getElementById("serverStepTemplate").classList.add("hidden");
  document.getElementById("serverStepCustomize").classList.remove("hidden");
  setTimeout(() => document.getElementById("serverNameInput").focus(), 0);
}

function backToServerTemplates() {
  document.getElementById("serverStepCustomize").classList.add("hidden");
  document.getElementById("serverStepTemplate").classList.remove("hidden");
}

function handleServerIconFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    draftServerIcon = reader.result;
    const img = document.getElementById("serverIconPreview");
    img.src = draftServerIcon;
    img.classList.remove("hidden");
    document.getElementById("serverIconPlaceholder").classList.add("hidden");
  };
  reader.readAsDataURL(file);
}

function confirmCreateServer() {
  const name = document.getElementById("serverNameInput").value.trim();
  if (!name) return;
  servers.push({
    id: String(Date.now()),
    name,
    icon: draftServerIcon,
    members: [profile?.accountId || "self"]
  });
  saveServers();
  renderServers();
  closeCreateServerModal();
}

function joinServerByInvite() {
  const code = prompt("Cole o código ou convite do servidor:");
  if (!code || !code.trim()) return;
  servers.push({
    id: String(Date.now()),
    name: code.trim(),
    icon: "",
    members: [profile?.accountId || "self"]
  });
  saveServers();
  renderServers();
  closeCreateServerModal();
}

/**
 * Regras de visibilidade em "Ativo agora":
 * 1. Só entra se for amigo (isFriend === true)
 * 2. Só entra se estiver online (online === true)
 * 3. Só entra se estiver em call (inCall === true)
 * 4. Se estiver em call privada de DM com outra pessoa (callType === "dm_private"), NÃO aparece
 * 5. Só aparece se compartilhar pelo menos um grupo/servidor com você (sharedGroups.length > 0)
 */
function renderActiveNow() {
  const container = document.getElementById("activeNowList");
  if (!container) return;

  const myServerIds = new Set(servers.map(s => s.id));
  const visibleFriends = friends.filter(f => {
    if (!f || !f.isFriend) return false;
    if (f.state !== "online") return false;
    if (!f.inCall) return false;
    if (f.callType === "dm_private") return false;
    const sharesGroup = Array.isArray(f.sharedServers) && f.sharedServers.some(id => myServerIds.has(id));
    return sharesGroup;
  });

  if (friends.length === 0 || visibleFriends.length === 0) {
    container.innerHTML = `
      <div class="active-empty">
        Ninguém em call visível no momento. Só aparecem amigos online que estejam em call em um grupo em comum com você.
      </div>
    `;
    return;
  }

  container.innerHTML = visibleFriends.map(f => `
    <div class="active-friend-card">
      <div class="active-friend-avatar">${escapeHtml((f.name || "LY").slice(0, 2).toUpperCase())}</div>
      <div class="active-friend-meta">
        <div class="active-friend-name">${escapeHtml(f.name)}</div>
        <div class="active-friend-call">Em call · ${escapeHtml(f.callLabel || "Grupo")}</div>
      </div>
    </div>
  `).join("");
}



// ===== Chat privado =====
let dmId = null;
let dmShown = '';
let lastSeenMsgs = null;

const baseSwitchView = switchView;
switchView = function (view, title) {
  dmId = null;
  document.getElementById('dmProfile')?.remove();
  document.querySelector('.activity-pane h3').classList.remove('hidden');
  document.getElementById('activeNowList').classList.remove('hidden');
  baseSwitchView(view, title);
};

const baseFriendRow = friendRow;
friendRow = function (f, extra, actions = []) {
  const row = baseFriendRow(f, extra, actions);
  if (!actions.length && friends.some(x => x.accountId === f.accountId)) {
    row.style.cursor = 'pointer';
    row.onclick = () => openDm(f.accountId);
  }
  return row;
};

function el(tag, text = '', css = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.style.cssText = css;
  return node;
}

function openDm(id) {
  const f = friends.find(x => x.accountId === id);
  if (!f) return;
  switchView('chat', f.nickname);
  dmId = id;
  dmShown = '';
  document.getElementById('messages').replaceChildren();
  document.getElementById('msgInput').placeholder = `Conversar em @${f.username}`;
  document.querySelector('.activity-pane h3').classList.add('hidden');
  document.getElementById('activeNowList').classList.add('hidden');
  const card = el('div', '', 'display:flex;flex-direction:column;gap:8px');
  card.id = 'dmProfile';
  card.style.cursor = 'pointer';
  card.onclick = () => openProfile(f);
  const banner = el('div', '', 'height:90px;border-radius:10px;background:#5865f2 center/cover');
  if (f.banner) banner.style.backgroundImage = `url("${f.banner}")`;
  const avatar = el('img', '', 'width:72px;height:72px;border-radius:50%;object-fit:cover;margin-top:-44px;margin-left:10px;border:4px solid var(--s2);background:var(--s3)');
  if (f.avatar) avatar.src = f.avatar;
  card.append(banner, avatar, el('strong', f.nickname), el('div', `@${f.username}`, 'opacity:.7'),
    el('div', f.bio, 'white-space:pre-wrap;overflow-wrap:anywhere'));
  document.querySelector('.activity-pane').appendChild(card);
  dmRequest();
  drawCall();
}

async function dmRequest(extra = {}) {
  if (!session || !dmId) return false;
  const id = dmId;
  try {
    const data = await api('/dm', { token: session.token, with: id, ...extra });
    if (id === dmId) drawMessages(data.messages);
    return true;
  } catch (err) {
    if (extra.action) alert(err.message);
    else if (id === dmId) {
      dmShown = '';
      document.getElementById('messages').textContent = `Não foi possível carregar a conversa: ${err.message}`;
    }
    return false;
  }
}

// Mesma pessoa em menos de 5 minutos: não repete o nome
function grouped(list, i) {
  return i > 0 && list[i - 1].from === list[i].from && list[i].ts - list[i - 1].ts < 300000;
}

function drawMessages(list) {
  const stamp = JSON.stringify(list);
  if (stamp === dmShown) return;
  dmShown = stamp;
  const box = document.getElementById('messages');
  const friend = friends.find(x => x.accountId === dmId);
  box.replaceChildren(...list.map((m, i) => {
    const mine = m.from === session.account.accountId;
    const row = el('div', '', 'justify-content:space-between;gap:8px');
    row.className = grouped(list, i) ? 'msg grouped' : 'msg';
    const body = el('div', '', 'flex:1;min-width:0;overflow-wrap:anywhere');
    const head = el('div', `${mine ? profile.nickname : friend?.nickname} · ${new Date(m.ts).toLocaleString('pt-BR')}${m.edited ? ' (editada)' : ''}`, 'font-size:12px;opacity:.65');
    head.className = 'msg-head';
    body.append(head, el('div', m.text, 'white-space:pre-wrap'));
    const more = el('button', '⋯');
    more.className = 'mini-btn';
    more.onclick = e => { e.stopPropagation(); messageMenu(e, m, mine); };
    row.oncontextmenu = e => messageMenu(e, m, mine);
    row.append(body, more);
    return row;
  }));
  box.scrollTop = box.scrollHeight;
}

function closeMenu() { document.getElementById('popMenu')?.remove(); }
document.addEventListener('click', closeMenu);

function messageMenu(event, m, mine) {
  event.preventDefault();
  closeMenu();
  const menu = el('div', '', 'position:fixed;z-index:500;min-width:190px;padding:6px;border-radius:8px;background:var(--s0);border:1px solid var(--s4);display:flex;flex-direction:column');
  menu.id = 'popMenu';
  const add = (label, action, color = '#f2f3f5') => {
    const btn = el('button', label, `background:none;border:0;text-align:left;padding:8px;cursor:pointer;color:${color}`);
    btn.onclick = action;
    menu.appendChild(btn);
  };
  add('Copiar texto', () => navigator.clipboard.writeText(m.text));
  if (mine) {
    add('Editar mensagem', () => {
      const text = prompt('Editar mensagem:', m.text);
      if (text?.trim()) dmRequest({ action: 'edit', id: m.id, text });
    });
    add('Excluir mensagem', () => dmRequest({ action: 'delete', id: m.id }), '#f23f43');
  }
  document.body.appendChild(menu);
  menu.style.left = `${Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)}px`;
  menu.style.top = `${Math.min(event.clientY, innerHeight - menu.offsetHeight - 8)}px`;
}

async function sendMsg() {
  const input = document.getElementById('msgInput');
  const text = input.value.trim();
  if (!text || !dmId) return;
  input.value = '';
  if (!(await dmRequest({ action: 'send', text }))) input.value = text;
}

function renderMessage() {
  alert('O envio de imagens e anexos ainda não está disponível.');
}

function toast(text) {
  const node = el('div', text, 'position:fixed;right:16px;bottom:16px;z-index:600;padding:12px 16px;border-radius:8px;background:#5865f2;color:#fff');
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 4000);
}

// Avisa sobre mensagens e pedidos novos
const baseBadges = renderBadges;
renderBadges = function () {
  baseBadges();
  if (!session) { lastSeenMsgs = null; return; }
  if (!friends.length && !pendingRequests.length) return;
  const now = new Set([
    ...friends.filter(f => f.last && f.last.from === f.accountId).map(f => `m:${f.accountId}:${f.last.id}`),
    ...pendingRequests.map(f => `p:${f.accountId}`)
  ]);
  if (lastSeenMsgs && profile.status !== 'dnd') {
    for (const key of now) {
      if (lastSeenMsgs.has(key)) continue;
      const [type, id] = key.split(':');
      if (type === 'p') toast('Novo pedido de amizade');
      else if (id !== dmId && !mutedNow(id)) toast(`Nova mensagem de ${friends.find(f => f.accountId === id).nickname}`);
    }
  }
  lastSeenMsgs = new Set([...(lastSeenMsgs || []), ...now]);
};

setInterval(() => dmRequest(), 2000);

// ===== Ligações (WebRTC) =====
const QUALITY = {
  '480p · 30 fps': [854, 480, 30, 1500000],
  '720p · 60 fps': [1280, 720, 60, 4000000],
  '1080p · 60 fps': [1920, 1080, 60, 7000000]
};
let call = null, pc = null, pcJoin = null, mic = null, cam = null, screenStream = null;
let signalQueue = Promise.resolve(), polling = false, callDrawn = '', corner = 'br';

const callBox = el('div', '', 'background:var(--stage);border:1px solid var(--s4);border-radius:12px;padding:10px;text-align:center;touch-action:none');
const callHead = el('div');
const callVideos = el('div', '', 'display:flex;gap:6px;justify-content:center;flex-wrap:wrap');
const callButtons = el('div', '', 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px');
const callPeople = el('div', '', 'display:flex;gap:16px;justify-content:center;margin:8px 0');
const callGrip = el('div', '━━━', 'cursor:ns-resize;opacity:.4;line-height:10px;user-select:none');
callBox.append(callHead, callPeople, callVideos, callButtons, callGrip);
let callHeight = 320, callMode = 'normal', focused = null;

function layoutCall() {
  const floating = callBox.parentNode === document.body;
  const max = !floating && callMode === 'max';
  Object.assign(callBox.style, {
    display: 'flex', flexDirection: 'column', flexShrink: '0',
    position: floating || max ? 'fixed' : 'relative',
    inset: max ? '0' : callBox.style.inset,
    height: floating ? 'auto' : max ? '100vh' : callMode === 'min' ? 'auto' : `${callHeight}px`,
    width: floating ? (call && !call.joined ? '420px' : '300px') : max ? '100vw' : 'auto',
    zIndex: floating || max ? '900' : ''
  });
  if (!max && !floating) callBox.style.inset = '';
  fullBtn.style.display = floating || !call?.joined ? 'none' : '';
  fullBtn.title = max ? 'Sair da tela cheia' : 'Tela cheia';
  fullBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${ICONS[max ? 'min' : 'max']}"/></svg>`;
  callGrip.style.display = floating || callMode !== 'normal' ? 'none' : '';
  Object.assign(callVideos.style, {
    display: callMode === 'min' ? 'none' : 'flex',
    flex: '1', minHeight: '0', overflow: 'auto', alignContent: 'center'
  });
  [...callVideos.children].forEach(v => {
    const has = v.srcObject.getVideoTracks().some(t => t.readyState === 'live');
    v.style.cssText = !has ? 'display:none'
      : v === focused ? 'order:-1;width:100%;height:100%;object-fit:contain;background:var(--stage)'
      : `width:${floating ? '100%' : '180px'};height:101px;object-fit:contain;background:#111;border:1px solid var(--s4);border-radius:8px;cursor:pointer`;
  });
}

callGrip.onpointerdown = e => {
  e.stopPropagation();
  const startY = e.clientY, start = callBox.offsetHeight;
  callGrip.setPointerCapture(e.pointerId);
  callGrip.onpointermove = m => {
    callHeight = Math.max(200, Math.min(innerHeight - 170, start + m.clientY - startY));
    layoutCall();
  };
  callGrip.onpointerup = callGrip.onpointercancel = () => callGrip.onpointermove = null;
};

function videoTile(stream) {
  const video = document.createElement('video');
  video.autoplay = video.playsInline = true;
  video.srcObject = stream;
  video.ondblclick = () => { focused = focused === video ? null : video; layoutCall(); };
  callVideos.appendChild(video);
  return video;
}

const callApi = (action, extra = {}) => api('/call', { token: session.token, action, with: call?.peer, ...extra });
const sendSignal = signal => {
  const peer = call.peer;
  signalQueue = signalQueue.then(() => callApi('signal', { with: peer, signal })).catch(() => {});
};

function closePeer() {
  pc?.close();
  pc = null;
  pcJoin = null;
  callVideos.replaceChildren();
}

function stopMedia() {
  [mic, cam, screenStream].forEach(s => s?.getTracks().forEach(t => t.stop()));
  mic = cam = screenStream = null;
}

function createPeer() {
  const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  peer.polite = call.joinId > call.peerJoinId;
  peer.onicecandidate = e => e.candidate && sendSignal({ candidate: e.candidate });
  peer.onnegotiationneeded = async () => {
    try {
      peer.making = true;
      await peer.setLocalDescription();
      sendSignal({ description: peer.localDescription });
    } finally { peer.making = false; }
  };
  peer.ontrack = ({ track, streams: [stream] }) => {
    let video = [...callVideos.children].find(v => v.srcObject === stream);
    if (!video) {
      video = videoTile(stream);
      video.muted = deafened;
    }
    const refresh = () => {
      if (!stream.getTracks().length) video.remove();
      layoutCall();
    };
    stream.onremovetrack = refresh;
    refresh();
  };
  mic.getTracks().forEach(t => peer.addTrack(t, mic));
  [cam, screenStream].forEach(s => s?.getTracks().forEach(t => peer.addTrack(t, s)));
  return peer;
}

async function handleSignal({ description, candidate }) {
  try {
    if (candidate) return await pc.addIceCandidate(candidate);
    const clash = description.type === 'offer' && (pc.making || pc.signalingState !== 'stable');
    if (clash && !pc.polite) return;
    await pc.setRemoteDescription(description);
    if (description.type === 'offer') {
      await pc.setLocalDescription();
      sendSignal({ description: pc.localDescription });
    }
  } catch (err) { console.warn('Sinal ignorado:', err.message); }
}

async function pollCall() {
  if (!session || polling) return;
  polling = true;
  try {
    const next = (await api('/call', { token: session.token, action: 'poll' })).call;
    call = next;
    if (!next?.joined || !mic) {
      closePeer();
      if (!next?.joined && !voice) stopMedia();
    } else {
      if (pc && pcJoin !== next.peerJoinId) closePeer();
      if (next.peerJoinId && !pc) { pcJoin = next.peerJoinId; pc = createPeer(); }
      for (const s of next.signals) if (pc) await handleSignal(s);
    }
    drawCall();
  } catch {} finally { polling = false; }
}
setInterval(pollCall, 1000);

async function enterCall(action, peer) {
  try {
    mic ||= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: noiseOn } });
    mic.getTracks().forEach(t => t.enabled = !muted);
    closePeer();
    await api('/call', { token: session.token, action, with: peer });
    openDm(peer);
    pollCall();
  } catch (err) {
    alert(`Não foi possível entrar na ligação: ${err.message}`);
  }
}

function endCall() {
  if (call) callApi(call.joined ? 'leave' : 'ignore').catch(() => {});
  call = null;
  closePeer();
  stopMedia();
  drawCall();
}

function toggleCall() {
  if (call?.joined) return endCall();
  if (!dmId) return alert('Abra a conversa de um amigo para ligar.');
  enterCall('start', dmId);
}

function toggleMute() {
  muted = !muted;
  document.getElementById('muteBtn').classList.toggle('active', muted);
  mic?.getTracks().forEach(t => t.enabled = !muted);
  drawCall();
}

function toggleDeafen() {
  deafened = !deafened;
  document.getElementById('deafenBtn').classList.toggle('active', deafened);
  callVideos.querySelectorAll('video').forEach(v => v.muted = deafened || v.srcObject === screenStream);
}

function addTracks(stream) {
  return [pc, ...[...peers.values()].map(p => p.pc)].filter(Boolean)
    .flatMap(c => stream.getTracks().map(t => c.addTrack(t, stream)));
}

function removeStream(stream) {
  stream.getTracks().forEach(t => {
    [pc, ...[...peers.values()].map(p => p.pc)].filter(Boolean).forEach(c => {
      const sender = c.getSenders().find(s => s.track === t);
      if (sender) c.removeTrack(sender);
    });
    t.stop();
  });
}

async function toggleCam() {
  if (!call?.joined && !voice) return;
  try {
    if (cam) { removeStream(cam); cam = null; }
    else { cam = await navigator.mediaDevices.getUserMedia({ video: true }); addTracks(cam); }
  } catch (err) { alert(`Câmera indisponível: ${err.message}`); }
  drawCall();
}

function stopShare() {
  if (screenStream) removeStream(screenStream);
  screenStream = null;
  drawCall();
}

function toggleShare() {
  if (!call?.joined && !voice) return;
  if (screenStream) return stopShare();
  const back = el('div', '', 'position:fixed;inset:0;z-index:1200;display:grid;place-items:center;background:rgba(0,0,0,.7)');
  const box = el('div', '', 'background:var(--s2);color:#f2f3f5;border:1px solid rgba(var(--ink), .12);border-radius:12px;padding:20px;display:flex;flex-direction:column;gap:8px;min-width:280px');
  box.append(el('strong', 'Transmitir tela'), el('div', 'Escolha a qualidade. Depois, escolha o monitor ou a janela.', 'font-size:13px;opacity:.7'));
  for (const [label, [width, height, frameRate, maxBitrate]] of Object.entries(QUALITY)) {
    const btn = el('button', label);
    btn.className = 'server-option';
    btn.onclick = async () => {
      back.remove();
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { max: width }, height: { max: height }, frameRate: { ideal: frameRate, max: frameRate } },
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, restrictOwnAudio: true },
          systemAudio: 'include',
          windowAudio: 'system'
        });
        if (!call?.joined && !voice) return stream.getTracks().forEach(t => t.stop());
        screenStream = stream;
        stream.getVideoTracks()[0].onended = stopShare;
        for (const sender of addTracks(stream)) {
          const params = sender.getParameters();
          if (!params.encodings?.length) continue;
          params.encodings[0].maxBitrate = maxBitrate;
          sender.setParameters(params).catch(() => {});
        }
        if (!stream.getAudioTracks().length) toast('Transmitindo sem som. Marque a opção de áudio no seletor.');
        drawCall();
      } catch {}
    };
    box.appendChild(btn);
  }
  const cancel = el('button', 'Cancelar');
  cancel.className = 'secondary-btn';
  cancel.onclick = () => back.remove();
  box.appendChild(cancel);
  back.appendChild(box);
  document.body.appendChild(back);
}

function snap() {
  const gap = 16;
  callBox.style.left = `${corner[1] === 'l' ? gap : innerWidth - callBox.offsetWidth - gap}px`;
  callBox.style.top = `${corner[0] === 't' ? gap : innerHeight - callBox.offsetHeight - gap}px`;
}

// Arrastar a janelinha: ao soltar, o "ímã" puxa para o canto mais próximo
callBox.onpointerdown = e => {
  if (callBox.parentNode !== document.body || e.target.closest('button')) return;
  const dx = e.clientX - callBox.offsetLeft, dy = e.clientY - callBox.offsetTop;
  callBox.setPointerCapture(e.pointerId);
  callBox.style.transition = 'none';
  callBox.onpointermove = m => {
    callBox.style.left = `${m.clientX - dx}px`;
    callBox.style.top = `${m.clientY - dy}px`;
  };
  callBox.onpointerup = callBox.onpointercancel = () => {
    callBox.onpointermove = null;
    callBox.style.transition = 'left .35s cubic-bezier(.2,.9,.3,1.2), top .35s cubic-bezier(.2,.9,.3,1.2)';
    corner = (callBox.offsetTop + callBox.offsetHeight / 2 < innerHeight / 2 ? 't' : 'b') +
      (callBox.offsetLeft + callBox.offsetWidth / 2 < innerWidth / 2 ? 'l' : 'r');
    snap();
  };
};
window.addEventListener('resize', () => callBox.parentNode === document.body && snap());

function drawCall() {
  inCall = !!call?.joined;
  camOn = !!cam;
  sharing = !!screenStream;
  updateCallUi();
  document.getElementById('callBtn').textContent = inCall ? 'Sair da call' : 'Ligar';
  if (screenStream) {
    let own = [...callVideos.children].find(v => v.srcObject === screenStream);
    if (!own) videoTile(screenStream).muted = true;
  }
  [...callVideos.children].forEach(v => { if (v.srcObject.getTracks().every(t => t.readyState === 'ended')) v.remove(); });
  if (!call) { callBox.remove(); callDrawn = ''; callMode = 'normal'; focused = null; return; }

  const inline = dmId === call.peer;
  const home = inline ? document.getElementById('chatView') : document.body;
  if (callBox.parentNode !== home) {
    home.prepend(callBox);
    Object.assign(callBox.style, inline
      ? { position: 'static', width: 'auto', cursor: 'default', zIndex: '' }
      : { position: 'fixed', width: '280px', cursor: 'grab', zIndex: '900' });
    callBox.querySelectorAll('video').forEach(v => v.play().catch(() => {}));
    callDrawn = '';
  }

  // quem saiu ou ignorou só vê a chamada dentro da DM
  if (call.ignored && !call.joined && !inline) { callBox.remove(); callDrawn = ''; return; }
  const state = [sharing, call.peer, call.joined, call.ignored, !!call.peerJoinId, muted, deafened, camOn, profile.avatar, inline].join();
  if (state !== callDrawn) {
    callDrawn = state;
    const friend = friends.find(f => f.accountId === call.peer);
    const name = friend?.nickname || 'Amigo';
    callHead.textContent = call.joined ? (call.peerJoinId ? '' : `Chamando ${name}...`)
      : call.ignored ? `${name} está na chamada` : `${name} está ligando`;
    callPeople.replaceChildren(...[[profile.avatar, profile.nickname, call.joined], [friend?.avatar, name, !!call.peerJoinId]].map(([src, title, on]) => {
      const img = el(src ? 'img' : 'div', src ? '' : title.slice(0, 2).toUpperCase(), `display:${call.joined || on ? 'grid' : 'none'};place-items:center;width:80px;height:80px;border-radius:50%;object-fit:cover;background:#2b2e37;border:3px solid transparent;opacity:${on ? 1 : .4}`);
      if (src) img.src = src;
      img.title = title;
      return img;
    }));
    const micBtn = iconButton(muted ? 'micOff' : 'mic', muted ? 'Ativar microfone' : 'Mutar', toggleMute, muted);
    if (call.joined) {
      callButtons.replaceChildren(
        buttonGroup(micBtn, iconButton('down', 'Opções de voz', voiceMenu), iconButton(camOn ? 'cam' : 'camOff', 'Câmera', toggleCam)),
        buttonGroup(sharing ? shareControls() : iconButton('screen', 'Transmitir tela', toggleShare),
          iconButton(deafened ? 'headOff' : 'head', deafened ? 'Ativar áudio' : 'Desativar áudio', toggleDeafen, deafened),
          ...(inline ? [] : [iconButton('open', 'Abrir conversa', () => openDm(call.peer))])),
        iconButton('phone', 'Desligar', endCall, false, 'width:64px;background:#da373c;color:#fff'));
    } else {
      const round = 'width:52px;height:52px;border-radius:50%;';
      const join = el('button', 'Entrar na chamada', 'border:0;border-radius:999px;height:52px;padding:0 34px;font-size:16px;cursor:pointer;background:#23d366;color:#fff');
      join.onclick = () => enterCall('join', call.peer);
      callButtons.replaceChildren(
        iconButton(muted ? 'micOff' : 'mic', 'Entrar com o microfone ligado ou mutado', toggleMute, false, `${round}background:${muted ? '#3b4440' : '#fff'};color:${muted ? '#f23f43' : '#000'}`),
        join,
        iconButton(deafened ? 'headOff' : 'head', 'Desativar áudio', toggleDeafen, false, `${round}background:${deafened ? '#da373c' : '#3b4440'};color:#fff`),
        ...(call.ignored ? [] : [iconButton('close', 'Ignorar', ignoreCall, false, `${round}background:transparent;color:#aaa`)]));
    }
    callButtons.style.alignItems = 'center';
  }
  callBox.style.background = '#000';
  callBox.style.color = '#fff';
  layoutCall();
  if (!inline && !callBox.onpointermove) snap();
}

// ===== Servidores compartilhados =====
let serverId = null, channelId = null, channelShown = '', sidebarShown = '';
const askedInvites = new Set();
const serverApi = body => api('/server', { token: session.token, ...body });

async function serverAction(body) {
  try {
    const data = await serverApi(body);
    syncRev = '';
    await syncNow();
    return data;
  } catch (err) { alert(err.message); }
}

function openMenu(event, items) {
  event.preventDefault();
  event.stopPropagation();
  closeMenu();
  const menu = el('div', '', 'position:fixed;z-index:1100;min-width:220px;padding:6px;border-radius:8px;background:var(--s0);border:1px solid var(--s4);display:flex;flex-direction:column');
  menu.id = 'popMenu';
  items.forEach(([label, action, color = '#f2f3f5']) => {
    const btn = el('button', label, `background:none;border:0;text-align:left;padding:8px;cursor:pointer;color:${color}`);
    btn.onclick = e => { e.stopPropagation(); closeMenu(); action(e); };
    menu.appendChild(btn);
  });
  document.body.appendChild(menu);
  menu.style.left = `${Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)}px`;
  menu.style.top = `${Math.min(event.clientY, innerHeight - menu.offsetHeight - 8)}px`;
}

function createChannel(id, type) {
  const name = prompt(type === 'category' ? 'Nome da categoria:' : 'Nome do canal:');
  if (name?.trim()) serverAction({ action: 'channel', id, type, name });
}

const createItems = id => servers.find(s => s.id === id)?.owner !== session.account.accountId ? [] : [
  ['Criar canal de texto', () => createChannel(id, 'text')],
  ['Criar canal de voz', () => createChannel(id, 'voice')],
  ['Criar categoria', () => createChannel(id, 'category')]
];

function muteMenu(event, id) {
  const set = minutes => () => {
    profile.mutes = { ...profile.mutes, [id]: minutes > 0 ? Date.now() + minutes * 60000 : minutes };
    saveProfile();
  };
  openMenu(event, [['Reativar notificações', set(0)], ['Por 15 minutos', set(15)], ['Por 1 hora', set(60)],
    ['Por 3 horas', set(180)], ['Por 8 horas', set(480)], ['Por 24 horas', set(1440)], ['Até eu reativar', set(-1)]]);
}

function inviteDialog(id) {
  const srv = servers.find(s => s.id === id);
  const back = el('div', '', 'position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:rgba(0,0,0,.7)');
  const box = el('div', '', 'width:min(380px,92vw);max-height:80vh;overflow:auto;background:var(--s2);border:1px solid rgba(var(--ink), .12);border-radius:12px;padding:18px');
  const search = el('input', '', 'width:100%;margin:10px 0;padding:10px;border-radius:8px;border:1px solid var(--s4);background:var(--s1);color:#fff');
  search.placeholder = 'Buscar amigos';
  const list = el('div');
  const draw = () => {
    const term = search.value.toLowerCase();
    const found = friends.filter(f => `${f.nickname} ${f.username}`.toLowerCase().includes(term) && !srv.members.some(m => m.accountId === f.accountId));
    list.replaceChildren(...found.map(f => friendRow(f, `@${f.username}`, [['Convidar', async e => {
      const btn = e.target;
      if (await serverAction({ action: 'invite', id, friend: f.accountId })) { btn.textContent = 'Enviado'; btn.disabled = true; }
    }]])));
    if (!found.length) list.textContent = 'Nenhum amigo para convidar.';
  };
  search.oninput = draw;
  const close = el('button', 'Fechar');
  close.className = 'secondary-btn';
  close.onclick = () => back.remove();
  box.append(el('strong', `Convidar amigos para ${srv.name}`), search, list, close);
  back.appendChild(box);
  document.body.appendChild(back);
  draw();
}

function serverMenu(event, id) {
  const srv = servers.find(s => s.id === id);
  const at = { clientX: event.clientX, clientY: event.clientY, preventDefault() {}, stopPropagation() {} };
  openMenu(event, [
    ['Convidar para o servidor', () => inviteDialog(id)],
    ['Silenciar  ▸', () => muteMenu(at, id)],
    ...createItems(id),
    ['Sair do servidor', async () => {
      if (!confirm(`Sair de ${srv.name}?`)) return;
      await serverAction({ action: 'leave', id });
      switchView('friends');
    }, '#f23f43']
  ]);
}

function friendsSidebar(show) {
  document.querySelectorAll('.dm-sidebar .sidebar-top, .quick-nav, .dm-sidebar .section-label, #dmList')
    .forEach(n => n.style.display = show ? '' : 'none');
  if (show) {
    document.getElementById('channelList')?.remove();
    document.getElementById('memberList')?.remove();
    document.querySelector('.composer').style.display = '';
    serverId = channelId = null;
    sidebarShown = '';
  }
}

function drawServer() {
  const srv = servers.find(s => s.id === serverId);
  if (!srv) return switchView('friends');
  const stamp = JSON.stringify([srv, channelId]);
  if (stamp === sidebarShown) return;
  sidebarShown = stamp;
  document.getElementById('channelList')?.remove();
  document.getElementById('memberList')?.remove();
  const list = el('div', '', 'flex:1;overflow:auto;padding:10px');
  list.id = 'channelList';
  list.appendChild(el('strong', srv.name, 'display:block;padding:8px'));
  srv.channels.forEach(c => {
    const category = c.type === 'category';
    const row = el('div', category ? c.name.toUpperCase() : `${c.type === 'voice' ? '🔊' : '#'} ${c.name}`,
      category ? 'padding:12px 8px 4px;font-size:11px;opacity:.6'
        : `padding:6px 8px;border-radius:6px;cursor:pointer;background:${c.id === channelId ? 'var(--s4)' : 'none'}`);
    if (c.type === 'text') row.onclick = () => openChannel(c.id);
    if (c.type === 'voice') row.onclick = () => joinVoice(c);
    row.oncontextmenu = e => channelMenu(e, c);
    list.appendChild(row);
    (c.voice || []).forEach(m => {
      const person = el('div', '', 'display:flex;align-items:center;gap:8px;padding:3px 8px 3px 28px;font-size:13px');
      const face = el(m.avatar ? 'img' : 'div', '', 'width:22px;height:22px;border-radius:50%;object-fit:cover;background:var(--s4);flex-shrink:0');
      if (m.avatar) face.src = m.avatar;
      person.append(face, el('span', m.nickname, 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'));
      if (m.muted) person.appendChild(el('span', '🔇'));
      if (m.sharing) person.appendChild(liveBadge(''));
      list.appendChild(person);
    });
  });
  list.oncontextmenu = e => openMenu(e, createItems(serverId));
  document.querySelector('.dock-wrap').before(list);
  const members = el('div');
  members.id = 'memberList';
  members.append(el('h3', `Membros — ${srv.members.length}`), ...srv.members.map(m =>
    friendRow(m, `${m.accountId === srv.owner ? 'Dono · ' : ''}${m.state === 'online' ? 'Disponível' : 'Offline'}`)));
  document.querySelector('.activity-pane').appendChild(members);
}

function openChannel(id) {
  channelId = id;
  channelShown = '';
  const channel = servers.find(s => s.id === serverId)?.channels.find(c => c.id === id);
  document.getElementById('stageTitle').textContent = `# ${channel.name}`;
  document.getElementById('messages').replaceChildren();
  document.getElementById('msgInput').placeholder = `Conversar em #${channel.name}`;
  document.querySelector('.composer').style.display = '';
  drawServer();
  channelRequest();
}

async function channelRequest(extra = {}) {
  if (!session || !channelId) return false;
  const channel = channelId;
  try {
    const { messages } = await serverApi({ id: serverId, channel, ...extra });
    const stamp = JSON.stringify(messages);
    if (channel !== channelId || stamp === channelShown) return true;
    channelShown = stamp;
    const box = document.getElementById('messages');
    box.replaceChildren(...messages.map((m, i) => {
      const row = el('div');
      row.className = grouped(messages, i) ? 'msg grouped' : 'msg';
      const body = el('div', '', 'min-width:0');
      const head = el('div', `${m.name} · ${new Date(m.ts).toLocaleString('pt-BR')}`, 'font-size:12px;opacity:.65');
      head.className = 'msg-head';
      body.append(head, el('div', m.text, 'white-space:pre-wrap;overflow-wrap:anywhere'));
      row.appendChild(body);
      return row;
    }));
    box.scrollTop = box.scrollHeight;
    return true;
  } catch (err) {
    if (extra.action) alert(err.message);
    return false;
  }
}
setInterval(() => channelRequest(), 2000);

const sendDm = sendMsg;
sendMsg = async function () {
  if (!channelId) return sendDm();
  const input = document.getElementById('msgInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  if (!(await channelRequest({ action: 'send', text }))) input.value = text;
};

function openServer(id) {
  const srv = servers.find(s => s.id === id);
  if (!srv) return;
  switchView('chat', srv.name);
  friendsSidebar(false);
  serverId = id;
  document.querySelector('.activity-pane h3').classList.add('hidden');
  document.getElementById('activeNowList').classList.add('hidden');
  const first = srv.channels.find(c => c.type === 'text');
  if (first) openChannel(first.id);
  else {
    document.getElementById('messages').replaceChildren();
    document.querySelector('.composer').style.display = 'none';
    drawServer();
  }
  drawCall();
  drawVoice();
}

const viewBeforeServers = switchView;
switchView = function (view, title) {
  friendsSidebar(true);
  viewBeforeServers(view, title);
};

confirmCreateServer = async function () {
  const name = document.getElementById('serverNameInput').value.trim();
  if (!name) return;
  closeCreateServerModal();
  const data = await serverAction({ action: 'create', name, icon: draftServerIcon });
  if (data) openServer(data.id);
};
joinServerByInvite = () => alert('Peça a um amigo para convidar você. O convite aparece automaticamente.');

const baseRenderServers = renderServers;
renderServers = function () {
  baseRenderServers();
  [...document.getElementById('serverList').children].forEach((btn, i) => {
    const { id } = servers[i];
    btn.onclick = () => openServer(id);
    btn.oncontextmenu = e => serverMenu(e, id);
  });
};

function applyServers(list, invites) {
  servers.splice(0, servers.length, ...list);
  renderServers();
  if (serverId) drawServer();
  for (const invite of invites) {
    if (askedInvites.has(invite.id)) continue;
    askedInvites.add(invite.id);
    const accept = confirm(`${invite.from} convidou você para o servidor ${invite.name}. Entrar?`);
    serverAction({ action: 'answer', id: invite.id, accept }).then(() => askedInvites.delete(invite.id));
  }
}

// ===== Botão de tela cheia e indicador de voz =====
const ICONS = {
  max: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  min: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5'
};
const fullBtn = el('button', '', 'position:absolute;right:6px;bottom:6px;width:32px;height:32px;padding:6px;border:0;border-radius:6px;background:rgba(var(--ink), .08);color:#fff;cursor:pointer;transition:transform .15s,background .15s');
fullBtn.onmouseenter = () => { fullBtn.style.transform = 'scale(1.15)'; fullBtn.style.background = '#5865f2'; };
fullBtn.onmouseleave = () => { fullBtn.style.transform = ''; fullBtn.style.background = 'rgba(var(--ink), .08)'; };
fullBtn.onclick = () => { callMode = callMode === 'max' ? 'normal' : 'max'; drawCall(); };
callBox.appendChild(fullBtn);

let audioContext = null;
const meters = new Map();
function isSpeaking(stream) {
  const track = stream?.getAudioTracks()[0];
  if (!track || !track.enabled) return false;
  if (!meters.has(stream)) {
    audioContext ||= new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    meters.set(stream, analyser);
  }
  audioContext.resume();
  const data = new Uint8Array(512);
  meters.get(stream).getByteTimeDomainData(data);
  return data.some(v => Math.abs(v - 128) > 6);
}

setInterval(() => {
  if (!call?.joined) return voice || meters.clear();
  const remote = [...callVideos.children].map(v => v.srcObject).find(s => s !== screenStream && !s.getVideoTracks().length);
  [mic, remote].forEach((stream, i) => {
    const avatar = callPeople.children[i];
    if (avatar) avatar.style.borderColor = isSpeaking(stream) ? '#23a55a' : 'var(--s4)';
  });
}, 150);

// ===== Perfil e menus =====
const mutedNow = id => profile.mutes?.[id] === -1 || profile.mutes?.[id] > Date.now();

function setPref(key, id, value) {
  profile[key] = { ...profile[key], [id]: value };
  saveProfile();
  syncRev = '';
  syncNow();
}

async function friendAction(path, body, done) {
  try {
    await api(path, { token: session.token, ...body });
    if (done) toast(done);
    syncRev = '';
    syncNow();
  } catch (err) { alert(err.message); }
}

const addByAccount = p => friendAction('/friends/request', { target: p.accountId }, 'Pedido enviado.');

function userMenu(event, p) {
  if (p.accountId === session.account.accountId) return event.preventDefault();
  const friend = friends.find(f => f.accountId === p.accountId);
  const at = { clientX: event.clientX, clientY: event.clientY, preventDefault() {}, stopPropagation() {} };
  openMenu(event, [
    ['Perfil', () => openProfile(p)],
    ...(friend ? [
      ['Mensagem', () => openDm(p.accountId)],
      ...(friend.isFriend ? [['Iniciar chamada', () => enterCall('start', p.accountId)]] : [])
    ] : []),
    ['Adicionar apelido', () => {
      const name = prompt('Apelido (vazio para remover):', profile.nicknames?.[p.accountId] || '');
      if (name !== null) setPref('nicknames', p.accountId, name.trim().slice(0, 32));
    }],
    [profile.pinned?.[p.accountId] ? 'Desafixar' : 'Fixar', () => setPref('pinned', p.accountId, !profile.pinned?.[p.accountId])],
    ['Silenciar  ▸', () => muteMenu(at, p.accountId)],
    ['Copiar ID do usuário', () => navigator.clipboard.writeText(p.accountId)],
    friend?.isFriend
      ? ['Desfazer amizade', () => confirm(`Desfazer amizade com ${p.nickname}?`) && friendAction('/friends/remove', { accountId: p.accountId }), '#f23f43']
      : ['Adicionar amigo', () => addByAccount(p)]
  ]);
}

function openProfile(p) {
  const friend = friends.find(f => f.accountId === p.accountId);
  const back = el('div', '', 'position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:rgba(0,0,0,.75)');
  back.onclick = e => e.target === back && back.remove();
  const box = el('div', '', 'display:flex;flex-wrap:wrap;gap:24px;width:min(720px,94vw);height:min(600px,90vh);overflow:auto;padding:28px;border-radius:14px;background:linear-gradient(var(--s2),var(--s3));border:1px solid rgba(var(--ink), .12);position:relative;align-content:flex-start');
  const left = el('div', '', 'width:290px;background:var(--s0);border-radius:12px;overflow:hidden;padding-bottom:18px;min-height:100%');
  const banner = el('div', '', 'height:110px;background:#5865f2 center/cover');
  if (p.banner) banner.style.backgroundImage = `url("${p.banner}")`;
  const avatar = el(p.avatar ? 'img' : 'div', '', 'display:block;width:96px;height:96px;margin:-50px 0 0 18px;border-radius:50%;object-fit:cover;background:var(--s3);border:6px solid var(--s0)');
  if (p.avatar) avatar.src = p.avatar;
  const info = el('div', '', 'padding:8px 18px');
  const actions = el('div', '', 'display:flex;gap:8px;margin:12px 0');
  const button = (label, action) => {
    const btn = el('button', label);
    btn.className = 'chip-btn';
    btn.onclick = action;
    actions.appendChild(btn);
  };
  if (p.accountId !== session.account.accountId) {
    if (friend) button('💬 Mensagem', () => { back.remove(); openDm(p.accountId); });
    if (!friend?.isFriend) button('Adicionar', () => addByAccount(p));
    button('⋯', e => userMenu(e, p));
  }
  const note = el('textarea', '', 'width:100%;margin-top:4px;background:transparent;color:#f2f3f5;border:1px solid var(--s4);border-radius:6px;padding:6px');
  note.placeholder = 'Clique para adicionar uma nota';
  note.value = profile.notes?.[p.accountId] || '';
  note.onchange = () => setPref('notes', p.accountId, note.value.slice(0, 200));
  info.append(el('h2', p.nickname, 'margin:0'), el('div', `@${p.username}`, 'opacity:.7'), actions,
    el('div', p.bio || '', 'white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:14px'),
    el('div', 'Nota (visível apenas para você)', 'font-size:12px;opacity:.7'), note);
  left.append(banner, avatar, info);
  const mutual = servers.filter(s => s.members.some(m => m.accountId === p.accountId));
  const right = el('div', '', 'flex:1;min-width:220px');
  right.append(el('strong', `${mutual.length} servidores em comum`, 'display:block;border-bottom:1px solid var(--s4);padding-bottom:10px;margin-bottom:10px'),
    ...mutual.map(s => el('div', s.name, 'padding:12px;margin-bottom:6px;border-radius:8px;background:rgba(var(--ink), .06)')));
  const close = el('button', '✕', 'position:absolute;top:8px;right:8px');
  close.className = 'settings-close';
  close.onclick = () => back.remove();
  box.append(left, right, close);
  back.appendChild(box);
  document.body.appendChild(back);
}

function channelMenu(event, c) {
  const owner = servers.find(s => s.id === serverId)?.owner === session.account.accountId;
  const change = (action, extra = {}) => serverAction({ action, id: serverId, channel: c.id, ...extra });
  openMenu(event, [
    ...(owner ? [
      ['Renomear', () => { const name = prompt('Novo nome:', c.name); if (name?.trim()) change('rename', { name }); }],
      ['Duplicar', () => change('duplicate')],
      ...createItems(serverId),
      ['Excluir', async () => {
        if (!confirm(`Excluir ${c.name}?`)) return;
        await change('delete');
        if (channelId === c.id) openServer(serverId);
      }, '#f23f43']
    ] : []),
    ['Copiar ID do canal', () => navigator.clipboard.writeText(c.id)]
  ]);
}

const plainRow = friendRow;
friendRow = function (f, extra, actions = []) {
  const row = plainRow(f, extra, actions);
  if (!actions.length) {
    row.oncontextmenu = e => userMenu(e, f);
    if (f.isFriend === undefined) {
      row.style.cursor = 'pointer';
      row.onclick = () => openProfile(f);
    }
  }
  return row;
};

// ===== Calls de servidor (várias pessoas) =====
let voice = null, voiceOpen = false, voiceDrawn = '', voiceBusy = false, voiceQueue = Promise.resolve();
const peers = new Map();
const tiles = new Map(); // id do stream -> <video>
const voiceGrid = el('div', '', 'display:none;background:var(--stage);overflow:auto;padding:10px;gap:8px;flex-wrap:wrap;align-content:center;justify-content:center');
document.getElementById('chatView').prepend(voiceGrid);

const voiceApi = (action, extra = {}, v = voice) => api('/voice', { token: session.token, id: v.serverId, channel: v.channelId, action, ...extra });
const myId = () => session.account.accountId;

function dropPeer(id) {
  const p = peers.get(id);
  p.pc.close();
  p.streams.forEach(({ audio }, stream) => { audio.remove(); tiles.delete(stream.id); });
  peers.delete(id);
}

// Tira o meu nome das listas de todos os canais de voz, menos do atual
function forgetMe(me, keep) {
  servers.forEach(s => s.channels.forEach(c => {
    if (c.voice && c.id !== keep) c.voice = c.voice.filter(m => m.accountId !== me);
  }));
  syncRev = ''; // pede a lista atualizada ao servidor
  if (serverId) drawServer();
}

function leaveVoice() {
  if (!voice) return;
  const old = voice;
  voice = null;
  forgetMe(old.me);
  if (session) voiceApi('leave', {}, old).catch(() => {});
  [...peers.keys()].forEach(dropPeer);
  tiles.clear();
  stopMedia();
  drawCall();
  drawVoice();
}

async function joinVoice(channel) {
  if (voice?.channelId === channel.id) { voiceOpen = true; return drawVoice(); }
  try {
    if (call) endCall();
    leaveVoice();
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: noiseOn } });
    mic.getTracks().forEach(t => t.enabled = !muted);
    const next = { serverId, channelId: channel.id, name: channel.name, members: [], me: myId() };
    await voiceApi('join', {}, next);
    voice = next;
    voiceOpen = true;
    forgetMe(voice.me, channel.id);
    drawCall();
    pollVoice();
  } catch (err) { alert(`Não foi possível entrar na call: ${err.message}`); }
}

function createVoicePeer(member, mine) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  const p = { pc, joinId: member.joinId, polite: mine > member.joinId, streams: new Map() };
  const v = voice;
  p.send = signal => {
    voiceQueue = voiceQueue.then(() => voiceApi('signal', { to: member.accountId, signal }, v)).catch(() => {});
  };
  pc.onicecandidate = e => e.candidate && p.send({ candidate: e.candidate });
  pc.onnegotiationneeded = async () => {
    try {
      p.making = true;
      await pc.setLocalDescription();
      p.send({ description: pc.localDescription });
    } finally { p.making = false; }
  };
  pc.ontrack = ({ streams: [stream] }) => {
    if (p.streams.has(stream)) return;
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.muted = deafened;
    audio.srcObject = stream;
    document.body.appendChild(audio);
    p.streams.set(stream, { audio });
    stream.onremovetrack = () => { voiceDrawn = ''; drawVoice(); };
    voiceDrawn = '';
    drawVoice();
  };
  [mic, cam, screenStream].forEach(s => s?.getTracks().forEach(t => pc.addTrack(t, s)));
  peers.set(member.accountId, p);
  return p;
}

async function voiceSignal(p, { description, candidate }) {
  try {
    if (candidate) return await p.pc.addIceCandidate(candidate);
    const clash = description.type === 'offer' && (p.making || p.pc.signalingState !== 'stable');
    if (clash && !p.polite) return;
    await p.pc.setRemoteDescription(description);
    if (description.type === 'offer') {
      await p.pc.setLocalDescription();
      p.send({ description: p.pc.localDescription });
    }
  } catch (err) { console.warn('Sinal ignorado:', err.message); }
}

async function pollVoice() {
  if (!voice || !session || voiceBusy) return;
  voiceBusy = true;
  const v = voice;
  try {
    const { members, signals } = await voiceApi('poll', { muted, sharing: !!screenStream }, v);
    if (voice !== v) return;
    const mine = members.find(m => m.accountId === myId());
    if (!mine) return leaveVoice();
    v.members = members;
    for (const [id, p] of peers) if (!members.some(m => m.accountId === id && m.joinId === p.joinId)) dropPeer(id);
    for (const m of members) if (m.accountId !== myId() && !peers.has(m.accountId)) createVoicePeer(m, mine.joinId);
    for (const s of signals) if (peers.has(s.from)) await voiceSignal(peers.get(s.from), s.signal);
    drawVoice();
  } catch (err) {
    if (/indisponível/.test(err.message)) leaveVoice();
  } finally { voiceBusy = false; }
}
setInterval(pollVoice, 1000);

function voiceTile(stream) {
  if (!tiles.has(stream.id)) {
    const video = document.createElement('video');
    video.autoplay = video.playsInline = video.muted = true;
    video.srcObject = stream;
    video.ondblclick = () => video.requestFullscreen();
    tiles.set(stream.id, video);
  }
  return tiles.get(stream.id);
}

let voiceCorner = 'br';
function snapVoice() {
  voiceGrid.style.left = `${voiceCorner[1] === 'l' ? 16 : innerWidth - voiceGrid.offsetWidth - 16}px`;
  voiceGrid.style.top = `${voiceCorner[0] === 't' ? 16 : innerHeight - voiceGrid.offsetHeight - 16}px`;
}
const voiceFloating = () => voiceGrid.parentNode === document.body;

voiceGrid.onpointerdown = e => {
  if (!voiceFloating() || e.target.closest('button')) return;
  const dx = e.clientX - voiceGrid.offsetLeft, dy = e.clientY - voiceGrid.offsetTop;
  voiceGrid.setPointerCapture(e.pointerId);
  voiceGrid.style.transition = 'none';
  voiceGrid.onpointermove = m => {
    voiceGrid.style.left = `${m.clientX - dx}px`;
    voiceGrid.style.top = `${m.clientY - dy}px`;
  };
  voiceGrid.onpointerup = voiceGrid.onpointercancel = () => {
    voiceGrid.onpointermove = null;
    voiceGrid.style.transition = 'left .35s cubic-bezier(.2,.9,.3,1.2), top .35s cubic-bezier(.2,.9,.3,1.2)';
    voiceCorner = (voiceGrid.offsetTop + voiceGrid.offsetHeight / 2 < innerHeight / 2 ? 't' : 'b') +
      (voiceGrid.offsetLeft + voiceGrid.offsetWidth / 2 < innerWidth / 2 ? 'l' : 'r');
    snapVoice();
  };
};
window.addEventListener('resize', () => voiceFloating() && snapVoice());

// Cheia no canal de voz; em qualquer outra tela vira janelinha flutuante
function drawVoice() {
  const full = !!voice && serverId === voice.serverId && voiceOpen;
  if (serverId) {
    document.getElementById('messages').style.display = full ? 'none' : '';
    document.querySelector('.composer').style.display = full || !channelId ? 'none' : '';
    document.querySelector('.activity-pane').style.display = full ? 'none' : '';
    document.querySelector('.stage-body').style.gridTemplateColumns = full ? '1fr' : '';
    if (full) document.getElementById('stageTitle').textContent = `🔊 ${voice.name}`;
  }
  if (!voice) { voiceGrid.style.display = 'none'; voiceDrawn = ''; return; }
  const home = full ? document.getElementById('chatView') : document.body;
  if (voiceGrid.parentNode !== home) {
    home.prepend(voiceGrid);
    voiceDrawn = '';
  }
  Object.assign(voiceGrid.style, { display: 'flex', touchAction: 'none' }, full
    ? { position: 'static', flex: '1', width: 'auto', height: 'auto', maxHeight: '', cursor: 'default', zIndex: '', border: '0', borderRadius: '0' }
    : { position: 'fixed', flex: '', width: '280px', height: 'auto', maxHeight: '60vh', cursor: 'grab', zIndex: '900', border: '1px solid var(--s4)', borderRadius: '12px' });
  const state = JSON.stringify([full, voice.members.map(m => [m.accountId, m.muted, m.sharing]), muted, !!cam, !!screenStream]);
  if (state === voiceDrawn) return;
  voiceDrawn = state;
  const size = full ? 'flex:1 1 300px;max-width:48%;height:220px' : 'width:124px;height:96px';
  const cards = voice.members.map(m => {
    const card = el('div', '', `position:relative;${size};display:grid;place-items:center;background:var(--s2);border:2px solid transparent;border-radius:10px`);
    card.dataset.id = m.accountId;
    const avatar = el(m.avatar ? 'img' : 'div', m.avatar ? '' : m.nickname.slice(0, 2).toUpperCase(), 'width:72px;height:72px;border-radius:50%;object-fit:cover;background:var(--s4);display:grid;place-items:center');
    if (m.avatar) avatar.src = m.avatar;
    card.append(avatar, el('div', `${m.muted ? '🔇 ' : ''}${m.nickname}`, 'position:absolute;left:8px;bottom:8px;color:#fff;background:rgba(0,0,0,.7);padding:3px 8px;border-radius:6px;font-size:12px'));
    if (m.sharing) card.appendChild(liveBadge('position:absolute;top:8px;right:8px'));
    return card;
  });
  const streams = [cam, screenStream, ...[...peers.values()].flatMap(p => [...p.streams.keys()])];
  const videos = streams.filter(s => s?.getVideoTracks().some(t => t.readyState === 'live')).map(s => {
    const video = voiceTile(s);
    video.style.cssText = `${size};object-fit:contain;background:#111;border-radius:10px`;
    return video;
  });
  const bar = el('div', '', 'width:100%;display:flex;gap:8px;justify-content:center');
  const v = voice;
  (full ? [[muted ? 'Ativar mic' : 'Mutar', toggleMute], [cam ? 'Desligar câmera' : 'Câmera', toggleCam],
    ...(screenStream ? [] : [['Transmitir tela', toggleShare]]), ['Desconectar', leaveVoice, '#da373c']]
    : [['Abrir', () => { if (serverId !== v.serverId) openServer(v.serverId); voiceOpen = true; }],
      [muted ? 'Ativar mic' : 'Mutar', toggleMute], ['Sair', leaveVoice, '#da373c']])
    .forEach(([label, action, color = 'var(--s3)']) => {
      const btn = el('button', label, `border:0;border-radius:8px;padding:9px 14px;color:${color.startsWith('var') ? 'var(--text)' : '#fff'};cursor:pointer;background:${color}`);
      btn.onclick = () => { action(); voiceDrawn = ''; drawVoice(); };
      bar.appendChild(btn);
    });
  if (full && screenStream) bar.insertBefore(shareControls(), bar.lastChild);
  voiceGrid.replaceChildren(...videos, ...cards, bar);
  videos.forEach(v => v.play().catch(() => {}));
  if (!full && !voiceGrid.onpointermove) snapVoice();
}

const liveBadge = css => el('span', 'AO VIVO', `background:#da373c;color:#fff;font-size:10px;font-weight:700;border-radius:999px;padding:2px 7px;${css}`);

setInterval(() => {
  if (!voice) return;
  voiceGrid.querySelectorAll('[data-id]').forEach(card => {
    const id = card.dataset.id;
    const stream = id === myId() ? mic : [...(peers.get(id)?.streams.keys() || [])].find(s => !s.getVideoTracks().length);
    card.style.borderColor = isSpeaking(stream) ? '#23a55a' : 'transparent';
  });
}, 150);

const endDmCall = endCall;
endCall = () => voice ? leaveVoice() : endDmCall();
const enterDmCall = enterCall;
// Só uma chamada por vez: sai da anterior antes de entrar em outra
enterCall = (action, peer) => {
  if (call?.joined && call.peer === peer) return openDm(peer);
  leaveVoice();
  if (call?.joined) endDmCall();
  return enterDmCall(action, peer);
};
// Ignorar uma ligação não derruba a call em que você está
function ignoreCall() {
  callApi('ignore').catch(() => {});
  call = null;
  drawCall();
}
const baseCallUi = updateCallUi;
updateCallUi = () => {
  if (voice) inCall = true;
  baseCallUi();
  if (voice) document.getElementById('callSub').textContent = voice.name;
};
const toggleDmCall = toggleCall;
toggleCall = () => voice ? leaveVoice() : toggleDmCall();
const baseDeafen = toggleDeafen;
toggleDeafen = () => { baseDeafen(); peers.forEach(p => p.streams.forEach(s => s.audio.muted = deafened)); };

const textChannel = openChannel;
openChannel = id => { voiceOpen = false; textChannel(id); drawVoice(); };
const viewBeforeVoice = switchView;
switchView = function (view, title) {
  document.querySelector('.activity-pane').style.display = '';
  document.querySelector('.stage-body').style.gridTemplateColumns = '';
  document.getElementById('messages').style.display = '';
  voiceOpen = false;
  viewBeforeVoice(view, title);
  drawVoice();
};

// ===== Lista de quem está em cada call, sempre igual à do servidor =====
let voiceVersion = 0, joinChain = Promise.resolve();

// Muda a lista na hora do clique, sem esperar o servidor
function placeMe() {
  voiceVersion++;
  servers.forEach(srv => srv.channels.forEach(c => {
    if (c.type !== 'voice') return;
    c.voice = (c.voice || []).filter(m => m.accountId !== session?.account.accountId);
    if (voice?.channelId === c.id) {
      c.voice.push({ accountId: session.account.accountId, nickname: profile.nickname, avatar: profile.avatar, muted, sharing: !!screenStream });
    }
  }));
  if (serverId) drawServer();
}

async function refreshVoiceList() {
  if (!session || !serverId) return;
  const id = serverId, version = voiceVersion;
  try {
    const { channels } = await api('/voice', { token: session.token, id, action: 'state' });
    if (id !== serverId || version !== voiceVersion) return; // resposta antiga
    servers.find(s => s.id === id)?.channels.forEach(c => { if (channels[c.id]) c.voice = channels[c.id]; });
    drawServer();
  } catch {}
}
setInterval(refreshVoiceList, 1000);

const leaveVoiceRoom = leaveVoice;
leaveVoice = () => { if (!voice) return; leaveVoiceRoom(); placeMe(); };
const joinVoiceRoom = joinVoice;
// Um clique por vez: dois cliques rápidos não abrem duas calls
joinVoice = channel => {
  joinChain = joinChain.then(async () => { await joinVoiceRoom(channel); placeMe(); refreshVoiceList(); });
  return joinChain;
};

// ===== Temas =====
function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  localStorage.setItem('lycord_theme', name);
  document.getElementById('themeSelect').value = name;
}
applyTheme(localStorage.getItem('lycord_theme') || '');

// ===== Botões laterais do mouse (voltar/avançar) desativados =====
['mousedown', 'mouseup', 'auxclick'].forEach(type =>
  window.addEventListener(type, e => {
    if (e.button === 1 || e.button === 3 || e.button === 4) { // meio e laterais
      e.preventDefault();
    }
  }, true));
window.addEventListener('keydown', e => {
  if ((e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) || ['BrowserBack', 'BrowserForward'].includes(e.key)) e.preventDefault();
}, true);
history.pushState(null, '');
window.addEventListener('popstate', () => history.pushState(null, ''));

// ===== Controles de quem transmite =====
function shareControls() {
  const group = el('span', '', 'display:inline-flex;gap:2px');
  const make = (label, title, action) => {
    const btn = el('button', label, 'border:0;border-radius:8px;padding:9px 12px;cursor:pointer;background:var(--s3);color:var(--text)');
    btn.title = title;
    btn.onclick = e => { e.stopPropagation(); action(e); };
    group.appendChild(btn);
    return btn;
  };
  const stop = make('🖥 Transmitindo', 'Fechar transmissão', stopShare);
  stop.onmouseenter = () => { stop.textContent = '✕ Fechar transmissão'; stop.style.background = '#da373c'; stop.style.color = '#fff'; };
  stop.onmouseleave = () => { stop.textContent = '🖥 Transmitindo'; stop.style.background = 'var(--s3)'; stop.style.color = 'var(--text)'; };
  make('▴', 'Opções da transmissão', e => openMenu(e, [['Mudar a tela transmitida', () => { stopShare(); toggleShare(); }]]));
  return group;
}

// ===== Preferências de áudio (só neste PC) =====
let audioPrefs = {};
try { audioPrefs = JSON.parse(localStorage.getItem('lycord_audio')) || {}; } catch {}
audioPrefs.users ||= {};
const saveAudio = () => localStorage.setItem('lycord_audio', JSON.stringify(audioPrefs));
const userAudio = id => audioPrefs.users[id] ||= { voice: 100, stream: 100, muted: false };

const askMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
navigator.mediaDevices.getUserMedia = c => askMedia(c.audio && audioPrefs.mic
  ? { ...c, audio: { ...c.audio, deviceId: { ideal: audioPrefs.mic } } } : c);

// Volume de 0% a 200% por pessoa
const gains = new Map();
let mixer = null;
function remoteAudio() {
  const list = [];
  peers.forEach((p, id) => p.streams.forEach(({ audio }, stream) => list.push([audio, stream, id])));
  if (call) [...callVideos.children].forEach(v => v.srcObject !== screenStream && list.push([v, v.srcObject, call.peer]));
  return list;
}
function applyVolumes() {
  const live = new Set();
  for (const [node, stream, id] of remoteAudio()) {
    if (!stream.getAudioTracks().length) continue;
    live.add(stream);
    mixer ||= new AudioContext();
    if (!gains.has(stream)) {
      const gain = mixer.createGain();
      const source = mixer.createMediaStreamSource(stream);
      source.connect(gain).connect(mixer.destination);
      gains.set(stream, { gain, source });
    }
    node.muted = true;
    const pref = userAudio(id);
    const isShare = stream.getVideoTracks().length > 0;
    const level = isShare ? (pref.muted ? 0 : pref.stream) : pref.voice;
    gains.get(stream).gain.gain.value = deafened ? 0 : level / 100 * (audioPrefs.output ?? 100) / 100;
  }
  gains.forEach((g, stream) => {
    if (live.has(stream)) return;
    g.source.disconnect();
    g.gain.disconnect();
    gains.delete(stream);
  });
  mixer?.resume();
}
setInterval(applyVolumes, 200);

// ===== Botão direito na transmissão ou no participante =====
function personMenu(event, id, isShare) {
  const pref = userAudio(id);
  const person = friends.find(f => f.accountId === id) || servers.flatMap(x => x.members).find(m => m.accountId === id);
  if (!person) return;
  const key = isShare ? 'stream' : 'voice';
  openMenu(event, [
    ...(isShare ? [[pref.muted ? 'Reativar som da transmissão' : 'Silenciar transmissão', () => { pref.muted = !pref.muted; saveAudio(); }]] : []),
    ['Perfil', () => openProfile(person)],
    ...(friends.some(f => f.accountId === id) ? [['Mensagem', () => openDm(id)]] : []),
    ...(friends.some(f => f.accountId === id && f.isFriend) ? [
      ['Iniciar chamada', () => enterCall('start', id)],
      ['Desfazer amizade', () => confirm(`Desfazer amizade com ${person.nickname}?`) && friendAction('/friends/remove', { accountId: id }), '#f23f43']
    ] : [])
  ]);
  const menu = document.getElementById('popMenu');
  const label = el('div', '', 'padding:8px 8px 2px;font-size:13px');
  const slider = el('input', '', 'width:100%');
  Object.assign(slider, { type: 'range', min: 0, max: 200, value: pref[key] });
  const show = () => label.textContent = `${isShare ? 'Volume da transmissão' : 'Volume do usuário'}: ${slider.value}%`;
  slider.oninput = () => { pref[key] = Number(slider.value); saveAudio(); show(); };
  show();
  menu.onclick = e => e.stopPropagation();
  menu.prepend(label, slider);
  menu.style.top = `${Math.max(8, Math.min(event.clientY, innerHeight - menu.offsetHeight - 8))}px`;
}

document.addEventListener('contextmenu', e => {
  const video = e.target.closest?.('video');
  const card = e.target.closest?.('[data-id]');
  let id = card?.dataset.id;
  if (video) id = remoteAudio().find(([, stream]) => stream === video.srcObject)?.[2];
  if (!id && video && call && video.srcObject !== screenStream) id = call.peer;
  if (id && id !== session?.account.accountId) personMenu(e, id, !!video);
}, true);

// ===== Voz: dispositivos e aperte para falar =====
let pttHeld = false, recording = false;
const $ = id => document.getElementById(id);
const keyName = code => code?.startsWith('Mouse') ? `MOUSE${[1, 3, 2, 4, 5][code.slice(5)] || Number(code.slice(5)) + 1}` : code;

function applyMic() {
  mic?.getAudioTracks().forEach(t => t.enabled = !muted && (!audioPrefs.ptt || pttHeld));
}
setInterval(applyMic, 100);

function mutedWarning() {
  if ($('mutedTip')) return;
  const box = $('muteBtn').getBoundingClientRect();
  const tip = el('div', 'Você está silenciado(a)!', `position:fixed;z-index:1300;background:#248046;color:#fff;padding:8px 12px;border-radius:8px;font-size:13px;left:${Math.max(8, box.left - 80)}px;top:${box.top - 44}px`);
  tip.id = 'mutedTip';
  document.body.appendChild(tip);
  setTimeout(() => tip.remove(), 2000);
}

function showPtt() {
  $('pttToggle').checked = !!audioPrefs.ptt;
  $('pttShow').textContent = keyName(audioPrefs.key || 'KeyV');
  $('pttKey').value = audioPrefs.key || 'KeyV';
  $('voiceMode').value = audioPrefs.ptt ? 'ptt' : 'vad';
  $('pttRecord').textContent = recording ? 'Parar gravação' : 'Editar atalho';
  $('pttRecord').style.borderColor = recording ? '#f23f43' : 'transparent';
  updatePttLabel();
}

function press(code, event) {
  if (recording) {
    event.preventDefault();
    event.stopPropagation();
    // clicar em "Parar gravação" só cancela; qualquer tecla (ou outro botão do mouse) é gravada
    const cancel = event.type === 'mousedown' && event.target === $('pttRecord');
    if (!cancel) audioPrefs.key = code;
    recording = false;
    saveAudio();
    $('pttRecord').blur();
    if (cancel) setTimeout(showPtt);
    else showPtt();
    return;
  }
  if (!audioPrefs.ptt || code !== (audioPrefs.key || 'KeyV')) return;
  if (muted && (call?.joined || voice)) mutedWarning();
  pttHeld = true;
  applyMic();
}
const release = code => { if (code === (audioPrefs.key || 'KeyV')) { pttHeld = false; applyMic(); } };
window.addEventListener('keydown', e => !e.repeat && press(e.code, e), true);
window.addEventListener('keyup', e => release(e.code), true);
window.addEventListener('mousedown', e => press(`Mouse${e.button}`, e), true);
window.addEventListener('mouseup', e => release(`Mouse${e.button}`), true);
window.addEventListener('blur', () => { pttHeld = false; applyMic(); });
$('pttRecord').onclick = () => { recording = !recording; showPtt(); };
$('pttToggle').onchange = e => { audioPrefs.ptt = e.target.checked; saveAudio(); showPtt(); };

async function listDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  for (const [id, kind, saved] of [['micSelect', 'audioinput', audioPrefs.mic], ['outSelect', 'audiooutput', audioPrefs.speaker]]) {
    $(id).replaceChildren(new Option('Padrão do Windows', ''), ...devices
      .filter(d => d.kind === kind && d.deviceId !== 'default')
      .map((d, i) => new Option(d.label || `Dispositivo ${i + 1}`, d.deviceId)));
    $(id).value = saved || '';
  }
  $('outVolume').value = audioPrefs.output ?? 100;
}
$('micSelect').onchange = e => { audioPrefs.mic = e.target.value; saveAudio(); toast('O microfone novo vale a partir da próxima chamada.'); };
$('outSelect').onchange = e => {
  audioPrefs.speaker = e.target.value;
  saveAudio();
  mixer ||= new AudioContext();
  mixer.setSinkId?.(e.target.value).catch(() => {});
};
$('outVolume').oninput = e => { audioPrefs.output = Number(e.target.value); saveAudio(); };
if (audioPrefs.speaker) { mixer = new AudioContext(); mixer.setSinkId?.(audioPrefs.speaker).catch(() => {}); }

const tabBeforeDevices = selectSettingsTab;
selectSettingsTab = tab => { tabBeforeDevices(tab); if (tab === 'voice') { listDevices(); showPtt(); } };
showPtt();

// ===== Ícones e botões de ligação =====
const PATHS = {
  mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3',
  head: 'M4 17v-5a8 8 0 0 1 16 0v5M4 14h3v6H4zM17 14h3v6h-3z',
  cam: 'M3 7h12v10H3zM15 11l6-4v10l-6-4',
  screen: 'M3 4h18v12H3zM8 20h8M12 16v4M9 11l3-3 3 3M12 8v5',
  phone: 'M3 15c5-6 13-6 18 0l-3 3-3-2v-3a10 10 0 0 0-6 0v3l-3 2z',
  down: 'M6 9l6 6 6-6', close: 'M6 6l12 12M18 6L6 18', open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6'
};
const svg = name => {
  const off = name.endsWith('Off');
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none"><path d="${PATHS[name.replace('Off', '')]}${off ? 'M3 3l18 18' : ''}"/></svg>`;
};
function iconButton(icon, title, action, red = false, css = '') {
  const btn = el('button', '', `display:grid;place-items:center;min-width:44px;height:44px;border:0;border-radius:10px;cursor:pointer;background:${red ? 'rgba(242,63,67,.2)' : 'transparent'};color:${red ? '#f23f43' : '#fff'};${css}`);
  btn.innerHTML = svg(icon);
  btn.title = title;
  btn.onclick = e => { e.stopPropagation(); action(e); };
  return btn;
}
function buttonGroup(...items) {
  const group = el('div', '', 'display:flex;align-items:center;gap:2px;padding:3px;border:1px solid #3a3c43;border-radius:12px');
  group.append(...items);
  return group;
}

async function deviceMenu(event, kind, key) {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === kind && d.deviceId !== 'default');
  openMenu(event, [['Padrão do Windows', ''], ...devices.map((d, i) => [d.label || `Dispositivo ${i + 1}`, d.deviceId])]
    .map(([label, id]) => [`${(audioPrefs[key] || '') === id ? '✓ ' : ''}${label}`, () => {
      audioPrefs[key] = id;
      saveAudio();
      if (key === 'speaker') { mixer ||= new AudioContext(); mixer.setSinkId?.(id).catch(() => {}); }
      else toast('O microfone novo vale a partir da próxima chamada.');
    }]));
}

function voiceMenu(event) {
  const at = { clientX: event.clientX, clientY: event.clientY, preventDefault() {}, stopPropagation() {} };
  openMenu(event, [
    ['Dispositivo de entrada  ▸', () => deviceMenu(at, 'audioinput', 'mic')],
    ['Dispositivo de saída  ▸', () => deviceMenu(at, 'audiooutput', 'speaker')],
    [`${audioPrefs.ptt ? '☑' : '☐'} Aperte para falar`, () => { audioPrefs.ptt = !audioPrefs.ptt; saveAudio(); showPtt(); }],
    [`${deafened ? '☑' : '☐'} Desativar áudio`, toggleDeafen],
    ['⚙ Configurações de voz', () => openSettings('voice')]
  ]);
  const menu = document.getElementById('popMenu');
  const slider = el('input', '', 'width:100%');
  Object.assign(slider, { type: 'range', min: 0, max: 200, value: audioPrefs.output ?? 100 });
  slider.oninput = () => { audioPrefs.output = Number(slider.value); saveAudio(); };
  slider.onclick = e => e.stopPropagation();
  menu.append(el('div', 'Volume de saída', 'padding:6px 8px;font-size:13px'), slider);
  menu.style.top = `${Math.max(8, Math.min(event.clientY, innerHeight - menu.offsetHeight - 8))}px`;
}

function paintAudio() {
  for (const [id, icon, on] of [['muteBtn', 'mic', muted], ['deafenBtn', 'head', deafened]]) {
    const btn = document.getElementById(id);
    btn.classList.toggle('active', on);
    btn.innerHTML = svg(on ? `${icon}Off` : icon);
  }
  applyMic();
  callVideos.querySelectorAll('video').forEach(v => v.muted = deafened || v.srcObject === screenStream);
  peers.forEach(p => p.streams.forEach(x => x.audio.muted = deafened));
  applyVolumes();
  callDrawn = voiceDrawn = '';
  drawCall();
  drawVoice();
}
// Desativar o áudio também muta o microfone; reativar devolve os dois
toggleDeafen = () => { deafened = !deafened; muted = deafened; paintAudio(); };
toggleMute = () => {
  if (deafened) return toggleDeafen();
  muted = !muted;
  paintAudio();
};
paintAudio();

// ===== Tela "Conectando ao servidor" =====
const PUBLISHED_UI = 'https://raw.githubusercontent.com/caccxzn/lycord-releases/main/ui/main.js';
let failures = 0, checking = false;

async function serverAlive(url) {
  try {
    const res = await fetch(`${url}/sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      signal: AbortSignal.timeout(6000)
    });
    return res.status === 401; // resposta do próprio servidor do Lycord
  } catch { return false; }
}

// Lê no GitHub o endereço que o servidor publicou por último
async function publishedUrl() {
  try {
    const res = await fetch(`${PUBLISHED_UI}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    return (await res.text()).match(/const AUTH_API_URL = 'https://del-stands-saved-birds.trycloudflare.com']+)'/)?.[1];
  } catch { return null; }
}

function connectingScreen(show) {
  const current = document.getElementById('connecting');
  if (!show) return current?.remove();
  if (current) return;
  const screen = el('div', '', 'position:fixed;inset:0;z-index:2000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:#282b30;color:#fff;font-style:italic;font-size:17px;text-transform:uppercase');
  screen.id = 'connecting';
  const logo = document.querySelector('.server-rail > .server-pill');
  const cat = el('div', '', 'width:150px;height:150px;border-radius:50%;background-position:center;background-size:cover');
  cat.style.backgroundImage = getComputedStyle(logo).backgroundImage;
  cat.animate([{ transform: 'rotate(-10deg) scale(.95)' }, { transform: 'rotate(10deg) scale(1.05)' }],
    { duration: 1200, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
  const bar = el('div', '', 'width:262px;height:11px;border-radius:9px;background:#3d4045;overflow:hidden');
  const fill = el('div', '', 'width:35%;height:100%;border-radius:9px;background:#7a8290');
  fill.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(290%)' }], { duration: 1400, iterations: Infinity });
  bar.appendChild(fill);
  const detail = el('div', '', 'font-size:12px;opacity:.7;text-transform:none;max-width:80%;text-align:center');
  detail.className = 'detail';
  screen.append(cat, el('div', 'Conectando ao servidor...'), bar, detail);
  document.body.appendChild(screen);
}

async function checkConnection() {
  if (checking) return;
  checking = true;
  let ok = navigator.onLine !== false && await serverAlive(serverUrl);
  if (!ok && ++failures >= 2) {
    connectingScreen(true);
    synced = false;
    const url = await publishedUrl();
    if (url && url !== serverUrl && await serverAlive(url)) {
      serverUrl = url;
      ok = true;
    }
  }
  if (ok) {
    failures = 0;
    // Conectado mas sem dados na tela: carrega tudo de novo
    if (session && (!synced || document.getElementById('connecting'))) {
      connectingScreen(true);
      pushQueue = Promise.resolve();
      syncRev = '';
      await syncNow();
    }
    if (!session || synced) connectingScreen(false);
    else if (syncError) document.querySelector('#connecting .detail').textContent = syncError;
  }
  checking = false;
}
setInterval(checkConnection, 4000);
window.addEventListener('offline', () => connectingScreen(true));
window.addEventListener('online', checkConnection);
checkConnection();

// ===== Inicialização (no final, depois de tudo declarado) =====
renderServers();
renderActiveNow();
renderProfileEverywhere();
renderBadges();
renderDms();
renderFriends();
updatePttLabel();
updateCallUi();
(function boot() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch {}
  if (saved?.token) {
    session = saved;
    showScreen(true);
    syncNow();
  }
  else showScreen(false);
})();
