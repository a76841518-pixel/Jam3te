import { authApi } from './firebase.js';

// ==== إعدادات ====
const API_BASE = "https://quiz-api.YOUR-SUBDOMAIN.workers.dev"; // ← رابط Worker
const CATEGORIES = [
  { id: 'general',     name: 'عام',        emoji: '🌍' },
  { id: 'science',     name: 'علوم',       emoji: '🔬' },
  { id: 'history',     name: 'تاريخ',      emoji: '📜' },
  { id: 'geography',   name: 'جغرافيا',    emoji: '🗺️' },
  { id: 'sports',      name: 'رياضة',      emoji: '⚽' },
  { id: 'technology',  name: 'تقنية',      emoji: '💻' },
  { id: 'entertainment', name: 'ترفيه',    emoji: '🎬' },
  { id: 'islamic',     name: 'إسلاميات',   emoji: '🕌' },
];

const ACHIEVEMENTS = [
  { id: 'first_win',  emoji: '🥇', name: 'البداية', desc: 'أكمل أول لعبة' },
  { id: 'streak_5',   emoji: '🔥', name: 'سلسلة 5', desc: '5 إجابات صحيحة متتالية' },
  { id: 'streak_10',  emoji: '⚡', name: 'سلسلة 10', desc: '10 إجابات صحيحة متتالية' },
  { id: 'score_500',  emoji: '💯', name: 'خمسمئة', desc: 'احصل على 500 نقطة في جلسة' },
  { id: 'perfect',    emoji: '✨', name: 'الكل صحيح', desc: 'أجب على كل الأسئلة صحيحة' },
  { id: 'games_10',   emoji: '🎮', name: 'مدمن', desc: 'العب 10 ألعاب' },
  { id: 'top_10',     emoji: '🏆', name: 'ضمن العشرة', desc: 'ادخل قائمة أفضل 10' },
  { id: 'survival_10',emoji: '💀', name: 'صامد', desc: 'اعبر 10 أسئلة في طور البقاء' },
];

// ==== الحالة ====
const state = {
  user: null,
  profile: { coins: 0, level: 1, streakDays: 0 },
  mode: null,
  category: 'general',
  questions: [],
  currentQ: 0,
  score: 0,
  correct: 0,
  wrong: 0,
  combo: 0,
  maxCombo: 0,
  lives: 3,
  timeLeft: 30,
  timerInterval: null,
  powerups: { fifty: 2, freeze: 1, skip: 1 },
  answers: [],
  startTime: 0,
  usedQuestions: []
};

// ==== أدوات مساعدة ====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const show = (id) => { $$('.screen').forEach(s => s.classList.remove('active')); $(`#${id}`).classList.add('active'); };
const toast = (msg) => {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2500);
};
const shuffle = (a) => a.sort(() => Math.random() - 0.5);

// ==== API Helper ====
async function api(path, opts = {}) {
  const token = await authApi.getIdToken();
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

// ==== تحميل ملف اللاعب من D1 ====
async function loadProfile() {
  try {
    const data = await api('/api/profile');
    state.profile = { coins: data.coins ?? 0, level: data.level ?? 1, streakDays: data.streak_days ?? 0 };
    $('#stat-coins').textContent = `🪙 ${state.profile.coins}`;
    $('#stat-streak').textContent = `🔥 ${state.profile.streakDays}`;
    $('#user-level').textContent = `المستوى ${state.profile.level}`;
  } catch (e) { console.warn('profile load failed', e); }
}

// ==== المصادقة ====
authApi.onAuthStateChanged(async (user) => {
  state.user = user;
  if (user) {
    $('#user-name').textContent = user.displayName || (user.isAnonymous ? 'ضيف' : user.email.split('@')[0]);
    $('#user-avatar').src = user.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.uid}`;
    await loadProfile();
    show('screen-menu');
    renderAchievements();
    renderShop();
  } else {
    show('screen-auth');
  }
});

// ربط أزرار الدخول
$('#btn-google')?.addEventListener('click', async () => {
  try { await authApi.signInGoogle(); }
  catch (e) { showAuthError(e.message); }
});

$('#email-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#email').value, pass = $('#password').value;
  try { await authApi.signInEmail(email, pass); }
  catch (e) { showAuthError(e.message); }
});

$('#btn-signup')?.addEventListener('click', async () => {
  const email = $('#email').value, pass = $('#password').value;
  if (!email || pass.length < 6) return showAuthError('أدخل بريداً وكلمة مرور (6+ أحرف)');
  try { await authApi.signUpEmail(email, pass); }
  catch (e) { showAuthError(e.message); }
});

$('#btn-guest')?.addEventListener('click', () => authApi.signInAnon().catch(e => showAuthError(e.message)));
$('#btn-logout')?.addEventListener('click', () => authApi.signOut());

function showAuthError(msg) {
  const el = $('#auth-error');
  el.textContent = msg; el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

// ==== التنقل ====
document.addEventListener('click', (e) => {
  const back = e.target.closest('[data-back]');
  if (back) show(`screen-${back.dataset.back}`);
});

// ==== القائمة الرئيسية ====
$$('.mode-card').forEach(btn => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode;
    if (mode === 'category') {
      renderCategories();
      show('screen-category');
    } else {
      startGame(mode);
    }
  });
});

$('#btn-leaderboard')?.addEventListener('click', () => { loadLeaderboard('quick'); show('screen-leaderboard'); });
$('#btn-profile')?.addEventListener('click', () => { loadProfileData(); show('screen-profile'); });
$('#btn-achievements')?.addEventListener('click', () => { renderAchievements(); show('screen-achievements'); });
$('#btn-shop')?.addEventListener('click', () => show('screen-shop'));

// ==== الفئات ====
function renderCategories() {
  $('#category-grid').innerHTML = CATEGORIES.map(c =>
    `<button class="cat-card" data-cat="${c.id}"><span class="emoji">${c.emoji}</span>${c.name}</button>`
  ).join('');
  $$('.cat-card').forEach(b => b.addEventListener('click', () => {
    state.category = b.dataset.cat;
    startGame('category');
  }));
}

// ==== بدء اللعبة ====
async function startGame(mode) {
  state.mode = mode;
  state.category = state.category || 'general';
  state.score = 0; state.correct = 0; state.wrong = 0;
  state.combo = 0; state.maxCombo = 0; state.currentQ = 0;
  state.lives = 3; state.timeLeft = mode === 'timeattack' ? 60 : 30;
  state.powerups = { fifty: 2, freeze: 1, skip: 1 };
  state.startTime = Date.now();

  // إظهار/إخفاء عناصر HUD حسب الطور
  $('#hud-lives-wrap').style.display = mode === 'survival' ? 'block' : 'none';
  $('#hud-timer-wrap').style.display = 'block';
  $('#hud-lives').textContent = '❤️'.repeat(state.lives);

  show('screen-game');

  try {
    const limit = mode === 'survival' ? 30 : mode === 'timeattack' ? 50 : 10;
    const data = await api(`/api/questions?category=${state.category}&limit=${limit}`);
    state.questions = data.questions || fallbackQuestions();
  } catch {
    state.questions = fallbackQuestions();
    toast('تعذر الاتصال — استخدمنا أسئلة محلية');
  }

  state.questions = shuffle(state.questions);
  updateHUD();
  loadQuestion();

  if (mode === 'timeattack') startGlobalTimer();
}

function fallbackQuestions() {
  return [
    { id: 1, category: 'general', question: 'ما هي عاصمة اليابان؟', options: ['طوكيو', 'كيوتو', 'أوساكا', 'ناغويا'], correct: 0, difficulty: 1 },
    { id: 2, category: 'science', question: 'ما هو الرمز الكيميائي للماء؟', options: ['H2O', 'CO2', 'O2', 'NaCl'], correct: 0, difficulty: 1 },
    { id: 3, category: 'general', question: 'كم عدد أيام السنة الكبيسة؟', options: ['365', '366', '364', '367'], correct: 1, difficulty: 1 },
    { id: 4, category: 'geography', question: 'ما أطول نهر في العالم؟', options: ['النيل', 'الأمازون', 'المسيسيبي', 'اليانغتسي'], correct: 0, difficulty: 2 },
    { id: 5, category: 'history', question: 'في أي عام سقطت الأندلس؟', options: ['1492', '1453', '1517', '1300'], correct: 0, difficulty: 3 },
    { id: 6, category: 'technology', question: 'من مؤسس شركة Apple؟', options: ['ستيف جوبز', 'بيل غيتس', 'مارك زوكربيرغ', 'إيلون ماسك'], correct: 0, difficulty: 1 },
    { id: 7, category: 'islamic', question: 'كم عدد أركان الإسلام؟', options: ['5', '6', '4', '7'], correct: 0, difficulty: 1 },
    { id: 8, category: 'sports', question: 'كم لاعباً في فريق كرة القدم؟', options: ['11', '10', '12', '9'], correct: 0, difficulty: 1 },
    { id: 9, category: 'science', question: 'ما أكبر كوكب في المجموعة الشمسية؟', options: ['المشتري', 'زحل', 'نبتون', 'المريخ'], correct: 0, difficulty: 1 },
    { id: 10, category: 'general', question: 'من مؤلف رواية "مئة عام من العزلة"؟', options: ['غابرييل غارسيا ماركيز', 'بابلو نيرودا', 'خورخي بورخيس', 'ماريو بارغاس يوسا'], correct: 0, difficulty: 3 },
  ].map(q => ({ ...q, options: shuffle([...q.options]), correct: q.correct }));
}

// ==== عرض سؤال ====
function loadQuestion() {
  if (state.currentQ >= state.questions.length) return endGame();
  if (state.mode === 'survival' && state.lives <= 0) return endGame();

  const q = state.questions[state.currentQ];
  $('#q-category').textContent = CATEGORIES.find(c => c.id === q.category)?.name || 'عام';
  $('#q-text').textContent = q.question;
  $('#combo-indicator').textContent = state.combo > 1 ? `🔥 ×${state.combo}` : '';

  $('#options').innerHTML = q.options.map((opt, i) =>
    `<button class="option" data-idx="${i}">${opt}</button>`
  ).join('');

  $$('.option').forEach(btn => btn.addEventListener('click', () => handleAnswer(parseInt(btn.dataset.idx))));

  // المؤقت
  clearInterval(state.timerInterval);
  state.timeLeft = 30;
  startLocalTimer();

  updateHUD();
}

function startLocalTimer() {
  clearInterval(state.timerInterval);
  state.timerInterval = setInterval(() => {
    state.timeLeft--;
    $('#hud-timer').textContent = state.timeLeft;
    $('#hud-timer').classList.toggle('low', state.timeLeft <= 5);
    if (state.timeLeft <= 0) {
      clearInterval(state.timerInterval);
      handleTimeout();
    }
  }, 1000);
}

function startGlobalTimer() {
  const end = Date.now() + 60000;
  const t = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    $('#hud-timer').textContent = left;
    if (left <= 10) $('#hud-timer').classList.add('low');
    if (left <= 0) { clearInterval(t); endGame(); }
  }, 250);
}

function handleTimeout() {
  state.wrong++;
  state.combo = 0;
  const q = state.questions[state.currentQ];
  $$('.option').forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.correct) btn.classList.add('correct');
  });
  if (state.mode === 'survival') {
    state.lives--;
    $('#hud-lives').textContent = '❤️'.repeat(Math.max(0, state.lives));
  }
  setTimeout(() => {
    state.currentQ++;
    loadQuestion();
  }, 1200);
}

function handleAnswer(idx) {
  clearInterval(state.timerInterval);
  const q = state.questions[state.currentQ];
  const isCorrect = idx === q.correct;

  state.answers.push({ qid: q.id, correct: isCorrect });

  $$('.option').forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.correct) btn.classList.add('correct');
    else if (i === idx) btn.classList.add('wrong');
  });

  if (isCorrect) {
    state.correct++;
    state.combo++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const timeBonus = Math.max(0, state.timeLeft);
    const comboBonus = Math.min(state.combo, 5) * 5;
    state.score += 10 + timeBonus + comboBonus;

    if (state.combo > 1) {
      const ci = $('#combo-indicator');
      ci.textContent = `🔥 ×${state.combo}`;
      ci.classList.remove('show'); void ci.offsetWidth; ci.classList.add('show');
    }
  } else {
    state.wrong++;
    state.combo = 0;
    if (state.mode === 'survival') {
      state.lives--;
      $('#hud-lives').textContent = '❤️'.repeat(Math.max(0, state.lives));
    }
  }

  updateHUD();
  setTimeout(() => {
    state.currentQ++;
    loadQuestion();
  }, 1200);
}

function updateHUD() {
  $('#hud-score').textContent = state.score;
  $('#hud-progress').textContent = `${state.currentQ + 1} / ${state.questions.length}`;
  $('#progress-fill').style.width = `${((state.currentQ) / state.questions.length) * 100}%`;
  $('#hud-timer').textContent = state.timeLeft;
}

// ==== Powerups ====
$$('.powerup').forEach(btn => btn.addEventListener('click', () => usePowerup(btn.dataset.power)));

function usePowerup(type) {
  if (state.powerups[type] <= 0) return;
  const q = state.questions[state.currentQ];
  if (type === 'fifty') {
    const wrong = q.options.map((_, i) => i).filter(i => i !== q.correct);
    shuffle(wrong).slice(0, 2).forEach(i => {
      $(`.option[data-idx="${i}"]`)?.classList.add('eliminated');
      $(`.option[data-idx="${i}"]`)?.setAttribute('disabled', 'true');
    });
  } else if (type === 'freeze') {
    clearInterval(state.timerInterval);
    setTimeout(() => startLocalTimer(), 5000);
  } else if (type === 'skip') {
    state.currentQ++;
    loadQuestion();
    state.powerups[type]--;
    updatePowerupsUI();
    return;
  }
  state.powerups[type]--;
  updatePowerupsUI();
}

function updatePowerupsUI() {
  $('#pu-fifty').textContent = `×${state.powerups.fifty}`;
  $('#pu-freeze').textContent = `×${state.powerups.freeze}`;
  $('#pu-skip').textContent = `×${state.powerups.skip}`;
  $$('.powerup').forEach(b => {
    const t = b.dataset.power;
    b.disabled = state.powerups[t] <= 0;
  });
}

// ==== نهاية اللعبة ====
async function endGame() {
  clearInterval(state.timerInterval);
  const total = state.correct + state.wrong;
  const accuracy = total ? Math.round((state.correct / total) * 100) : 0;

  $('#res-score').textContent = state.score;
  $('#res-correct').textContent = state.correct;
  $('#res-wrong').textContent = state.wrong;
  $('#res-accuracy').textContent = `${accuracy}%`;
  $('#res-maxcombo').textContent = state.maxCombo;
  $('#res-title').textContent = accuracy >= 80 ? '🎉 أحسنت!' : accuracy >= 50 ? '👍 جيد' : '💪 حاول مجدداً';

  show('screen-results');

  // إرسال النتيجة إلى Cloudflare D1
  try {
    await api('/api/scores', {
      method: 'POST',
      body: JSON.stringify({
        mode: state.mode,
        category: state.category,
        score: state.score,
        correct: state.correct,
        wrong: state.wrong,
        max_combo: state.maxCombo,
        duration_ms: Date.now() - state.startTime,
      }),
    });
    await loadProfile();
    await checkAchievements();
  } catch (e) { console.warn('score submit failed', e); }

  if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
}

$('#btn-play-again')?.addEventListener('click', () => startGame(state.mode));
$('#btn-home')?.addEventListener('click', () => show('screen-menu'));

// ==== الإنجازات ====
async function checkAchievements() {
  const unlocked = [];
  if (state.correct > 0) unlocked.push('first_win');
  if (state.maxCombo >= 5) unlocked.push('streak_5');
  if (state.maxCombo >= 10) unlocked.push('streak_10');
  if (state.score >= 500) unlocked.push('score_500');
  if (state.wrong === 0 && state.correct > 0) unlocked.push('perfect');
  if (state.mode === 'survival' && state.currentQ >= 10) unlocked.push('survival_10');
  for (const id of unlocked) {
    try { await api('/api/achievements', { method: 'POST', body: JSON.stringify({ id }) }); } catch {}
  }
}

function renderAchievements() {
  $('#achievements-grid').innerHTML = ACHIEVEMENTS.map(a =>
    `<div class="ach-card locked" data-ach="${a.id}">
      <span class="ach-emoji">${a.emoji}</span>
      <div class="ach-name">${a.name}</div>
      <div class="ach-desc">${a.desc}</div>
    </div>`
  ).join('');
}

// ==== المتصدرون ====
async function loadLeaderboard(mode) {
  $('#lb-list').innerHTML = '<p class="muted">جاري التحميل...</p>';
  try {
    const data = await api(`/api/leaderboard?mode=${mode}&limit=20`);
    const items = data.leaderboard || [];
    if (!items.length) return $('#lb-list').innerHTML = '<p class="muted">لا توجد نتائج بعد</p>';
    $('#lb-list').innerHTML = items.map((it, i) => `
      <div class="lb-item">
        <div class="lb-rank ${i < 3 ? `top-${i+1}` : ''}">${i+1}</div>
        <img class="lb-avatar" src="${it.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${it.uid}`}">
        <div class="lb-info"><div class="lb-name">${it.name || 'لاعب'}</div></div>
        <div class="lb-score">${it.score}</div>
      </div>
    `).join('');
  } catch { $('#lb-list').innerHTML = '<p class="muted">تعذر تحميل البيانات</p>'; }
}

$$('#lb-tabs .tab').forEach(t => t.addEventListener('click', () => {
  $$('#lb-tabs .tab').forEach(x => x.classList.remove('active'));
  t.classList.add('active');
  loadLeaderboard(t.dataset.lb);
}));

// ==== الملف الشخصي ====
async function loadProfileData() {
  const u = state.user; if (!u) return;
  $('#profile-avatar').src = u.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${u.uid}`;
  $('#profile-name').textContent = u.displayName || (u.isAnonymous ? 'ضيف' : u.email);
  $('#profile-email').textContent = u.email || 'حساب ضيف';
  try {
    const data = await api('/api/profile');
    $('#p-games').textContent = data.games || 0;
    $('#p-score').textContent = data.total_score || 0;
    $('#p-best').textContent = data.best_score || 0;
    $('#p-rank').textContent = data.rank ? `#${data.rank}` : '-';
    const recent = data.recent || [];
    $('#recent-games').innerHTML = recent.length
      ? recent.map(g => `<div class="recent-item"><span>${g.mode}</span><strong>${g.score} نقطة</strong></div>`).join('')
      : '<p class="muted">لا توجد جلسات بعد</p>';
  } catch {}
}

// ==== المتجر ====
const SHOP_ITEMS = [
  { id: 'pack_fifty', emoji: '🎯', name: 'حزمة 50/50 (×5)', price: 100 },
  { id: 'pack_freeze', emoji: '❄️', name: 'حزمة تجميد (×5)', price: 150 },
  { id: 'pack_skip', emoji: '⏭️', name: 'حزمة تخطي (×5)', price: 120 },
  { id: 'avatar_gold', emoji: '👑', name: 'إطار ذهبي', price: 500 },
];

function renderShop() {
  $('#shop-grid').innerHTML = SHOP_ITEMS.map(item => `
    <div class="shop-item">
      <div class="emoji">${item.emoji}</div>
      <div>${item.name}</div>
      <div class="shop-price">🪙 ${item.price}</div>
      <button class="btn btn-primary" data-buy="${item.id}">شراء</button>
    </div>
  `).join('');
  $$('[data-buy]').forEach(b => b.addEventListener('click', () => buyItem(b.dataset.buy)));
}

async function buyItem(id) {
  try {
    await api('/api/shop/buy', { method: 'POST', body: JSON.stringify({ item: id }) });
    toast('✅ تم الشراء بنجاح');
    await loadProfile();
  } catch { toast('❌ رصيد غير كافٍ'); }
}

// ==================== بدء التشغيل ====================
setTimeout(() => {
  if (!state.user) show('screen-auth');
}, 1500);