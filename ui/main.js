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
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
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

  document.getElementById('settingsDisplayName').textContent = profile.nickname;
  document.getElementById('accountNameValue').textContent = profile.nickname;
  document.getElementById('accountIdValue').textContent = profile.accountId;

  const avatarTargets = [
    document.getElementById('avatar'),
    document.getElementById('popAvatar'),
    document.getElementById('editorAvatar'),
    document.getElementById('settingsAvatar')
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
  document.body.classList.add('settings-open');
  document.getElementById('settingsBackdrop').classList.add('open');
}

function closeSettings() {
  document.getElementById('settingsBackdrop').classList.remove('open');
  document.body.classList.remove('settings-open');
}

function handleBackdropClick(e) {
  if (e.target.id === 'settingsBackdrop') closeSettings();
}

function selectSettingsTab(tab) {
  const titles = {
    account: 'Minha conta',
    profile: 'Perfis (Foto & Banner GIF)',
    voice: 'Voz, PTT & 1080p60',
    system: 'Sistema & Bandeja'
  };
  document.querySelectorAll('.settings-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
  document.querySelectorAll('.settings-section').forEach(sec => sec.classList.toggle('hidden', sec.id !== `tab-${tab}`));
  document.getElementById('settingsTitle').textContent = titles[tab] || 'Configurações';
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

saveProfile();
renderProfileEverywhere();
renderBadges();
renderDms();
renderFriends();
updatePttLabel();
updateCallUi();
const AUTH_API_URL = ""; // Opcional: ex. "https://seu-backend.workers.dev"
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_KEY = "lycord_session_v1";
const ACCOUNTS_KEY = "lycord_accounts_dev_v1";

let pendingRegistration = null;

function readAccountsDev() {
  try { return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "[]"); } catch { return []; }
}

function writeAccountsDev(list) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
}

function setAuthMode(mode) {
  document.getElementById("tabLogin").classList.toggle("active", mode === "login");
  document.getElementById("tabRegister").classList.toggle("active", mode === "register");
  document.getElementById("loginForm").classList.toggle("hidden", mode !== "login");
  document.getElementById("registerForm").classList.toggle("hidden", mode !== "register");
  document.getElementById("verifyForm").classList.add("hidden");
  setAuthFeedback("", false);
}

function setAuthFeedback(msg, ok = false) {
  const el = document.getElementById("authFeedback");
  el.textContent = msg;
  el.classList.toggle("ok", ok);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function activateSession(account) {
  localStorage.setItem(SESSION_KEY, account.accountId);
  profile = {
    ...defaultProfile,
    ...profile,
    accountId: account.accountId,
    email: account.email,
    username: account.username,
    usernameChangedAt: account.usernameChangedAt || Date.now(),
    birthdate: account.birthdate,
    nickname: account.nickname || account.username
  };
  saveProfile();
  document.getElementById("authGate").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");
  renderAccountData();
  renderProfileEverywhere();
}

function logoutAccount() {
  localStorage.removeItem(SESSION_KEY);
  closeSettings();
  document.getElementById("appShell").classList.add("hidden");
  document.getElementById("authGate").classList.remove("hidden");
  setAuthMode("login");
}

async function submitLogin(e) {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim().toLowerCase();
  const passHash = await sha256Hex(document.getElementById("loginPassword").value);

  if (AUTH_API_URL) {
    const res = await fetch(`${AUTH_API_URL}/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: document.getElementById("loginPassword").value })
    });
    const data = await res.json();
    if (!res.ok) return setAuthFeedback(data.error || "Falha ao entrar.");
    return activateSession(data.account);
  }

  const acc = readAccountsDev().find(a => a.email === email && a.passHash === passHash);
  if (!acc) return setAuthFeedback("E-mail ou senha inválidos.");
  activateSession(acc);
}

async function submitRegister(e) {
  e.preventDefault();
  const email = document.getElementById("regEmail").value.trim().toLowerCase();
  const username = document.getElementById("regUsername").value.trim().toLowerCase();
  const birthdate = document.getElementById("regBirthdate").value;
  const pass = document.getElementById("regPassword").value;
  const passConfirm = document.getElementById("regPasswordConfirm").value;

  if (pass !== passConfirm) return setAuthFeedback("As senhas não coincidem.");
  if (!/^[a-z0-9._]{3,24}$/.test(username)) return setAuthFeedback("Nome da conta inválido.");

  const accounts = readAccountsDev();
  if (accounts.some(a => a.email === email)) return setAuthFeedback("Este e-mail já está cadastrado.");
  if (accounts.some(a => a.username === username)) return setAuthFeedback("Este nome da conta já está em uso.");

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const passHash = await sha256Hex(pass);

  pendingRegistration = {
    accountId: generateAccountId(),
    email,
    username,
    nickname: username,
    birthdate,
    passHash,
    usernameChangedAt: Date.now(),
    code,
    expiresAt: Date.now() + 10 * 60 * 1000
  };

  if (AUTH_API_URL) {
    const res = await fetch(`${AUTH_API_URL}/auth/send-code`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, username, birthdate, password: pass })
    });
    const data = await res.json();
    if (!res.ok) return setAuthFeedback(data.error || "Erro ao enviar código.");
  }

  document.getElementById("registerForm").classList.add("hidden");
  document.getElementById("verifyForm").classList.remove("hidden");
  document.getElementById("verifyHint").textContent = `Enviamos um código de 6 dígitos para ${email}.`;
  setAuthFeedback(AUTH_API_URL ? "Código enviado para o seu e-mail." : `Modo local (sem backend): código de teste ${code}`, true);
}

function resendCode() {
  if (!pendingRegistration) return;
  pendingRegistration.code = String(Math.floor(100000 + Math.random() * 900000));
  pendingRegistration.expiresAt = Date.now() + 10 * 60 * 1000;
  setAuthFeedback(AUTH_API_URL ? "Novo código enviado." : `Novo código de teste: ${pendingRegistration.code}`, true);
}

async function submitVerifyCode(e) {
  e.preventDefault();
  if (!pendingRegistration) return;
  const typed = document.getElementById("verifyCode").value.trim();

  if (AUTH_API_URL) {
    const res = await fetch(`${AUTH_API_URL}/auth/verify`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: pendingRegistration.email, code: typed })
    });
    const data = await res.json();
    if (!res.ok) return setAuthFeedback(data.error || "Código inválido.");
    pendingRegistration = null;
    return activateSession(data.account);
  }

  if (Date.now() > pendingRegistration.expiresAt) return setAuthFeedback("Código expirado. Reenvie.");
  if (typed !== pendingRegistration.code) return setAuthFeedback("Código incorreto.");

  const accounts = readAccountsDev();
  const newAccount = { ...pendingRegistration };
  delete newAccount.code;
  delete newAccount.expiresAt;
  accounts.push(newAccount);
  writeAccountsDev(accounts);
  pendingRegistration = null;
  activateSession(newAccount);
}

function renderAccountData() {
  const username = profile.username || profile.nickname || "caue.lyc";
  document.getElementById("accountUsernameValue").textContent = username;
  document.getElementById("accountEmailValue").textContent = profile.email || "-";
  document.getElementById("accountBirthdateValue").textContent = profile.birthdate || "-";
  document.getElementById("popHandle").textContent = `@${username}`;

  const input = document.getElementById("accountUsernameInput");
  const msg = document.getElementById("usernameCooldownMsg");
  input.value = username;

  const lastChange = profile.usernameChangedAt || 0;
  const remaining = THIRTY_DAYS_MS - (Date.now() - lastChange);
  if (remaining > 0) {
    const days = Math.ceil(remaining / (24 * 60 * 60 * 1000));
    input.disabled = true;
    msg.textContent = `Bloqueado: só poderá alterar novamente em ${days} dia(s).`;
  } else {
    input.disabled = false;
    msg.textContent = "Disponível para alterar agora (após salvar, ficará bloqueado por 30 dias).";
  }
}

function updateFixedUsername() {
  const input = document.getElementById("accountUsernameInput");
  const msg = document.getElementById("usernameCooldownMsg");
  if (input.disabled) return;

  const next = input.value.trim().toLowerCase();
  if (!/^[a-z0-9._]{3,24}$/.test(next)) {
    msg.textContent = "Use 3 a 24 caracteres (letras minúsculas, números, . ou _).";
    return;
  }

  const accounts = readAccountsDev();
  if (accounts.some(a => a.username === next && a.accountId !== profile.accountId)) {
    msg.textContent = "Esse nome da conta já está em uso.";
    return;
  }

  profile.username = next;
  profile.usernameChangedAt = Date.now();
  saveProfile();

  const idx = accounts.findIndex(a => a.accountId === profile.accountId);
  if (idx >= 0) {
    accounts[idx].username = next;
    accounts[idx].usernameChangedAt = profile.usernameChangedAt;
    writeAccountsDev(accounts);
  }
  renderAccountData();
}

// Sobrescreve addFriend para aceitar nome da conta ou ID numérico
const _origAddFriend = addFriend;
addFriend = function () {
  const q = document.getElementById("friendQuery").value.trim().toLowerCase();
  const note = document.getElementById("friendNote").value.trim();
  const statusEl = document.getElementById("friendStatus");
  if (!q) {
    statusEl.textContent = "Informe o nome da conta ou o ID numérico.";
    return;
  }
  const isId = /^\d{10,20}$/.test(q);
  pendingRequests.push({ target: q, byId: isId, note });
  statusEl.textContent = `Pedido enviado para ${isId ? `ID ${q}` : `nome da conta ${q}`}.`;
  document.getElementById("friendQuery").value = "";
  document.getElementById("friendNote").value = "";
  renderBadges();
};

// Inicialização da sessão
(function bootAuth() {
  const sessionId = localStorage.getItem(SESSION_KEY);
  const acc = readAccountsDev().find(a => a.accountId === sessionId);
  if (acc) {
    activateSession(acc);
  } else {
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authGate").classList.remove("hidden");
  }
})();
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

renderServers = function () {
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
};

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

loadSavedServers();
renderServers();
renderActiveNow();
function openLogoutConfirm() {
  const el = document.getElementById("logoutConfirmBackdrop");
  if (el) el.classList.add("open");
}

function closeLogoutConfirm() {
  const el = document.getElementById("logoutConfirmBackdrop");
  if (el) el.classList.remove("open");
}

function handleLogoutBackdrop(e) {
  if (e.target && e.target.id === "logoutConfirmBackdrop") {
    closeLogoutConfirm();
  }
}

function confirmLogoutAccount() {
  closeLogoutConfirm();
  if (typeof logoutAccount === "function") {
    logoutAccount();
  } else {
    localStorage.removeItem("lycord_session_v1");
    if (typeof closeSettings === "function") closeSettings();
    document.getElementById("appShell")?.classList.add("hidden");
    document.getElementById("authGate")?.classList.remove("hidden");
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const logoutEl = document.getElementById("logoutConfirmBackdrop");
    if (logoutEl && logoutEl.classList.contains("open")) {
      closeLogoutConfirm();
    }
  }
});
function openSettings(tab = "account") {
  const el = document.getElementById("settingsBackdrop");
  if (!el) return;
  el.classList.add("open");
  selectSettingsTab(tab);
}
function closeSettings() {
  document.getElementById("settingsBackdrop")?.classList.remove("open");
}
function selectSettingsTab(tab) {
  document.querySelectorAll(".settings-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".settings-section").forEach(s => s.classList.add("hidden"));
  document.getElementById(`tab-${tab}`)?.classList.remove("hidden");
  const titles = {
    account: "Minha conta",
    "account-data": "Dados de conta",
    voice: "Voz, PTT e 1080p60",
    system: "Sistema e Bandeja"
  };
  const titleEl = document.getElementById("settingsTitle");
  if (titleEl && titles[tab]) titleEl.textContent = titles[tab];
  if (typeof renderAccountData === "function") renderAccountData();
}
if (typeof openProfileEditor !== "function") {
  window.openProfileEditor = () => openSettings("account");
}
if (typeof toggleSelfPopover !== "function") {
  window.toggleSelfPopover = (e) => { if (e) e.stopPropagation(); openSettings("account"); };
}
document.addEventListener("contextmenu", (e) => {
  const target = e.target;
  const isEditable = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
  if (!isEditable) {
    e.preventDefault();
  }
}, { capture: true });

function showAuthGateScreen() {
  const shell = document.getElementById("appShell");
  const gate = document.getElementById("authGate");
  if (shell) {
    shell.classList.add("hidden");
    shell.style.display = "none";
  }
  if (gate) {
    gate.classList.remove("hidden");
    gate.style.display = "grid";
  }
}

function hideAuthGateScreen() {
  const shell = document.getElementById("appShell");
  const gate = document.getElementById("authGate");
  if (gate) {
    gate.classList.add("hidden");
    gate.style.display = "none";
  }
  if (shell) {
    shell.classList.remove("hidden");
    shell.style.display = "";
  }
}

function logoutAccount() {
  try {
    localStorage.removeItem("lycord_session_v1");
    localStorage.removeItem("lycord_token");
    sessionStorage.clear();
  } catch {}
  if (typeof closeLogoutConfirm === "function") closeLogoutConfirm();
  if (typeof closeSettings === "function") closeSettings();
  showAuthGateScreen();
}

function confirmLogoutAccount() {
  logoutAccount();
}

async function submitQuickLogin() {
  const identifier = document.getElementById("loginIdentifier")?.value?.trim() || "";
  const password = document.getElementById("loginPassword")?.value || "";
  const statusEl = document.getElementById("loginStatusMsg");
  if (!identifier || !password) {
    if (statusEl) statusEl.textContent = "Preencha e-mail/usuário e senha.";
    return;
  }
  try {
    const baseUrl = (typeof AUTH_API_URL === "string" && AUTH_API_URL) ? AUTH_API_URL : "http://127.0.0.1:8787";
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (statusEl) statusEl.textContent = data.error || "Falha ao entrar.";
      return;
    }
    localStorage.setItem("lycord_session_v1", JSON.stringify(data));
    if (statusEl) statusEl.textContent = "";
    hideAuthGateScreen();
    location.reload();
  } catch {
    if (statusEl) statusEl.textContent = "Não foi possível conectar ao servidor de autenticação.";
  }
}

;(() => {
  const blockMenu = (e) => {
    const t = e.target;
    const isInput = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    if (!isInput) e.preventDefault();
  };
  document.addEventListener("contextmenu", blockMenu, { capture: true });
  window.addEventListener("contextmenu", blockMenu, { capture: true });

  function clearAllLycordSession() {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /lycord|auth|session|token/i.test(k)) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      sessionStorage.clear();
    } catch {}
  }

  function showLoginScreen() {
    const shell = document.getElementById("appShell") || document.querySelector(".app-shell, .shell, main");
    const gate = document.getElementById("authGate");
    if (shell) {
      shell.classList.add("hidden");
      shell.style.display = "none";
    }
    if (gate) {
      gate.classList.remove("hidden");
      gate.style.display = "grid";
    }
  }

  const doLogout = () => {
    clearAllLycordSession();
    try { if (typeof closeLogoutConfirm === "function") closeLogoutConfirm(); } catch {}
    try { if (typeof closeSettings === "function") closeSettings(); } catch {}
    showLoginScreen();
    if (!document.getElementById("authGate")) {
      location.reload();
    }
  };

  window.logoutAccount = doLogout;
  window.confirmLogoutAccount = doLogout;
})();

;(() => {
  const blockAllContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    return false;
  };
  document.addEventListener("contextmenu", blockAllContextMenu, { capture: true });
  window.addEventListener("contextmenu", blockAllContextMenu, { capture: true });

  window.submitQuickLogin = async function submitQuickLogin() {
    const identifier = document.getElementById("loginIdentifier")?.value?.trim() || "";
    const password = document.getElementById("loginPassword")?.value || "";
    const statusEl = document.getElementById("loginStatusMsg");
    if (!identifier || !password) {
      if (statusEl) statusEl.textContent = "Preencha e-mail/usuário e senha.";
      return;
    }

    const candidates = [
      window.AUTH_API_URL,
      localStorage.getItem("lycord_auth_url"),
      "http://127.0.0.1:8787",
      "http://localhost:8787",
      "http://127.0.0.1:3000",
      "http://localhost:3000"
    ].filter(Boolean);

    const bases = [...new Set(candidates)];
    let lastError = "Não foi possível conectar ao servidor de autenticação.";

    for (const base of bases) {
      const cleanBase = String(base).replace(/\/+$/, "");
      for (const path of ["/auth/login", "/api/auth/login", "/login"]) {
        try {
          const res = await fetch(`${cleanBase}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier, password })
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            localStorage.setItem("lycord_auth_url", cleanBase);
            localStorage.setItem("lycord_session_v1", JSON.stringify(data));
            if (statusEl) statusEl.textContent = "";
            if (typeof hideAuthGateScreen === "function") hideAuthGateScreen();
            location.reload();
            return;
          }
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            if (statusEl) statusEl.textContent = data.error || "E-mail/usuário ou senha inválidos.";
            return;
          }
        } catch (err) {
          lastError = `Sem conexão em ${cleanBase} (verifique se o backend Node está rodando).`;
        }
      }
    }

    if (statusEl) statusEl.textContent = lastError;
  };
})();
