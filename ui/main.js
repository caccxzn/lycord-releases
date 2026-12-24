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
  const body = { token: session.token, profile: { ...profile, servers: [...servers] } };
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
    rows = friends.filter(f => match(f) && (friendFilter === 'all' || f.state === 'online')).map(f => friendRow(f));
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
  const titles = { account: 'Minha conta', 'account-data': 'Dados de conta', voice: 'Voz, PTT e 1080p60', system: 'Sistema e Bandeja' };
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
    if (sharing) tags.push('1080p @ 60fps');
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

const AUTH_API_URL = 'https://allocation-gourmet-fantasy-rotary.trycloudflare.com'; // troque pela URL do servidor publicado
const SESSION_KEY = 'lycord_session_v2';
let pendingRegistration = null;
let session = null;
let syncRev = '';
const outgoingRequests = [];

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
    res = await fetch(AUTH_API_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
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
  servers.splice(0, servers.length, ...(saved.servers || []));
  saveProfile(false);
  renderServers();
  renderProfileEverywhere();
  renderAccountData();
}

function clearFriends() {
  syncRev = '';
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
    syncRev = res.rev;
    const { account, incoming, outgoing } = res.data;
    friends.splice(0, friends.length, ...res.data.friends.map(f => ({ ...f, isFriend: true })));
    pendingRequests.splice(0, pendingRequests.length, ...incoming);
    outgoingRequests.splice(0, outgoingRequests.length, ...outgoing);
    applyAccount(account);
    renderBadges();
    renderDms();
    renderFriends();
  } catch {}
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
  const banner = el('div', '', 'height:90px;border-radius:10px;background:#5865f2 center/cover');
  if (f.banner) banner.style.backgroundImage = `url("${f.banner}")`;
  const avatar = el('img', '', 'width:72px;height:72px;border-radius:50%;object-fit:cover;margin-top:-44px;margin-left:10px;border:4px solid #1e2026;background:#2b2e37');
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
    return false;
  }
}

function drawMessages(list) {
  const stamp = JSON.stringify(list);
  if (stamp === dmShown) return;
  dmShown = stamp;
  const box = document.getElementById('messages');
  const friend = friends.find(x => x.accountId === dmId);
  box.replaceChildren(...list.map(m => {
    const mine = m.from === session.account.accountId;
    const row = el('div', '', 'justify-content:space-between;gap:8px');
    row.className = 'msg';
    const body = el('div', '', 'min-width:0;overflow-wrap:anywhere');
    const head = el('div', `${mine ? profile.nickname : friend?.nickname} · ${new Date(m.ts).toLocaleString('pt-BR')}${m.edited ? ' (editada)' : ''}`, 'font-size:12px;opacity:.65');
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
  const menu = el('div', '', 'position:fixed;z-index:500;min-width:190px;padding:6px;border-radius:8px;background:#111318;border:1px solid #333845;display:flex;flex-direction:column');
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
  if (!syncRev) { lastSeenMsgs = null; return; }
  const now = new Set([
    ...friends.filter(f => f.last && f.last.from === f.accountId).map(f => `m:${f.accountId}:${f.last.id}`),
    ...pendingRequests.map(f => `p:${f.accountId}`)
  ]);
  if (lastSeenMsgs && profile.status !== 'dnd') {
    for (const key of now) {
      if (lastSeenMsgs.has(key)) continue;
      const [type, id] = key.split(':');
      if (type === 'p') toast('Novo pedido de amizade');
      else if (id !== dmId) toast(`Nova mensagem de ${friends.find(f => f.accountId === id).nickname}`);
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

const callBox = el('div', '', 'background:#000;border:1px solid #333845;border-radius:12px;padding:10px;text-align:center;touch-action:none');
const callHead = el('div');
const callVideos = el('div', '', 'display:flex;gap:6px;justify-content:center;flex-wrap:wrap');
const callButtons = el('div', '', 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px');
callBox.append(callHead, callVideos, callButtons);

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
      video = document.createElement('video');
      video.autoplay = video.playsInline = true;
      video.muted = deafened;
      video.srcObject = stream;
      video.ondblclick = () => video.requestFullscreen();
      callVideos.appendChild(video);
    }
    const refresh = () => {
      const has = stream.getVideoTracks().some(t => t.readyState === 'live');
      video.style.cssText = has ? 'width:100%;max-height:45vh;background:#111' : 'display:none';
      if (!stream.getTracks().length) video.remove();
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
      if (!next?.joined) stopMedia();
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
  callVideos.querySelectorAll('video').forEach(v => v.muted = deafened);
}

function addTracks(stream) {
  return pc ? stream.getTracks().map(t => pc.addTrack(t, stream)) : [];
}

function removeStream(stream) {
  stream.getTracks().forEach(t => {
    const sender = pc?.getSenders().find(s => s.track === t);
    if (sender) pc.removeTrack(sender);
    t.stop();
  });
}

async function toggleCam() {
  if (!call?.joined) return;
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
  if (!call?.joined) return;
  if (screenStream) return stopShare();
  const back = el('div', '', 'position:fixed;inset:0;z-index:1200;display:grid;place-items:center;background:rgba(0,0,0,.7)');
  const box = el('div', '', 'background:#1e2026;border-radius:12px;padding:20px;display:flex;flex-direction:column;gap:8px;min-width:280px');
  box.append(el('strong', 'Transmitir tela'), el('div', 'Escolha a qualidade. Depois, escolha o monitor ou a janela.', 'font-size:13px;opacity:.7'));
  for (const [label, [width, height, frameRate, maxBitrate]] of Object.entries(QUALITY)) {
    const btn = el('button', label);
    btn.className = 'tab cta';
    btn.onclick = async () => {
      back.remove();
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { max: width }, height: { max: height }, frameRate: { ideal: frameRate, max: frameRate } }
        });
        if (!call?.joined) return stream.getTracks().forEach(t => t.stop());
        screenStream = stream;
        stream.getVideoTracks()[0].onended = stopShare;
        for (const sender of addTracks(stream)) {
          const params = sender.getParameters();
          if (!params.encodings?.length) continue;
          params.encodings[0].maxBitrate = maxBitrate;
          sender.setParameters(params).catch(() => {});
        }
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
  if (!call) { callBox.remove(); callDrawn = ''; return; }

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

  const state = [call.peer, call.joined, !!call.peerJoinId, muted, camOn, sharing].join();
  if (state !== callDrawn) {
    callDrawn = state;
    const friend = friends.find(f => f.accountId === call.peer);
    const name = friend?.nickname || 'Amigo';
    callHead.textContent = !call.joined ? `${name} está ligando` : call.peerJoinId ? `Em ligação com ${name}` : `Chamando ${name}...`;
    const button = (label, action, color = '#2b2e37') => {
      const btn = el('button', label, `border:0;border-radius:8px;padding:10px 14px;cursor:pointer;color:#fff;background:${color}`);
      btn.onclick = action;
      return btn;
    };
    const open = inline ? [] : [button('Abrir', () => openDm(call.peer))];
    callButtons.replaceChildren(...(call.joined ? [
      button(muted ? 'Ativar mic' : 'Mutar', toggleMute),
      button(camOn ? 'Desligar câmera' : 'Câmera', toggleCam),
      button(sharing ? 'Parar transmissão' : 'Transmitir tela', toggleShare),
      ...open,
      button('Desligar', endCall, '#da373c')
    ] : [
      button('Juntar-se à chamada', () => enterCall('join', call.peer), '#23a55a'),
      button('Ignorar', endCall, '#da373c')
    ]));
  }
  if (!inline && !callBox.onpointermove) snap();
}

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
