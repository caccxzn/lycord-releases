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

function saveProfile() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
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

function handlePickerFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => applySelectedMedia(reader.result);
  reader.readAsDataURL(file);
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
  const dmList = document.getElementById('dmList');
  dmList.innerHTML = friends.length === 0 ? '<div class="dm-empty">Nenhuma conversa direta ainda.</div>' : '';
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
  const listEl = document.getElementById('friendsList');
  const countEl = document.getElementById('friendsCount');
  countEl.textContent = `${friendFilter === 'pending' ? 'Pendente' : friendFilter === 'online' ? 'Disponível' : 'Todos'} — 0`;
  listEl.innerHTML = `
    <div class="empty-state">
      <div class="empty-title">Você ainda não tem nenhum amigo.</div>
      <div class="empty-sub">Você também não entrou em nenhum servidor ainda. Adicione alguém pelo nickname ou ID.</div>
      <button class="tab cta" onclick="openAddFriendView()">Adicionar amigo</button>
    </div>
  `;
}

function addFriend() {
  const q = document.getElementById('friendQuery').value.trim();
  const note = document.getElementById('friendNote').value.trim();
  const statusEl = document.getElementById('friendStatus');
  if (!q) {
    statusEl.textContent = 'Informe um nickname ou ID numérico.';
    return;
  }
  const isId = /^\d{10,20}$/.test(q);
  pendingRequests.push({ target: q, byId: isId, note });
  statusEl.textContent = `Pedido enviado para ${isId ? `ID ${q}` : `nickname ${q}`}.`;
  document.getElementById('friendQuery').value = '';
  document.getElementById('friendNote').value = '';
  renderBadges();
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

const AUTH_API_URL = 'https://purposes-blessed-fly-banner.trycloudflare.com'; // troque pela URL do servidor publicado
const SESSION_KEY = 'lycord_session_v2';
let pendingRegistration = null;
let session = null;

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

function activateSession(data) {
  session = data;
  localStorage.setItem(SESSION_KEY, JSON.stringify(data));
  const account = data.account;
  const same = profile.accountId === account.accountId;
  profile = { ...defaultProfile, ...(same ? profile : {}), ...account, nickname: (same && profile.nickname) || account.nickname };
  saveProfile();
  showScreen(true);
  setAuthFeedback('');
  renderAccountData();
  renderProfileEverywhere();
}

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
    activateSession({ ...session, account: data.account });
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

function loadSavedServers() {
  try {
    const list = JSON.parse(localStorage.getItem(SERVERS_STORAGE_KEY) || "[]");
    if (Array.isArray(list)) {
      servers.length = 0;
      list.forEach(s => servers.push(s));
    }
  } catch {}
}

function saveServers() {
  localStorage.setItem(SERVERS_STORAGE_KEY, JSON.stringify(servers));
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



// ===== Inicialização (no final, depois de tudo declarado) =====
loadSavedServers();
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
  if (saved?.account) activateSession(saved);
  else showScreen(false);
})();
