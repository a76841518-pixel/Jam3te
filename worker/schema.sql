-- جدول الأسئلة
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  options TEXT NOT NULL,      -- JSON array
  correct_index INTEGER NOT NULL,
  difficulty INTEGER DEFAULT 1,
  active INTEGER DEFAULT 1,
  created_at INTEGER DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_q_cat ON questions(category, active);

-- جدول اللاعبين
CREATE TABLE IF NOT EXISTS players (
  uid TEXT PRIMARY KEY,
  name TEXT,
  avatar TEXT,
  coins INTEGER DEFAULT 100,
  level INTEGER DEFAULT 1,
  xp INTEGER DEFAULT 0,
  streak_days INTEGER DEFAULT 0,
  total_score INTEGER DEFAULT 0,
  games INTEGER DEFAULT 0,
  best_score INTEGER DEFAULT 0,
  last_login INTEGER DEFAULT (unixepoch()),
  created_at INTEGER DEFAULT (unixepoch())
);

-- سجل النتائج
CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL,
  mode TEXT NOT NULL,
  category TEXT,
  score INTEGER NOT NULL,
  correct INTEGER DEFAULT 0,
  wrong INTEGER DEFAULT 0,
  max_combo INTEGER DEFAULT 0,
  duration_ms INTEGER DEFAULT 0,
  created_at INTEGER DEFAULT (unixepoch()),
  FOREIGN KEY(uid) REFERENCES players(uid)
);
CREATE INDEX IF NOT EXISTS idx_scores_mode ON scores(mode, score DESC);
CREATE INDEX IF NOT EXISTS idx_scores_uid ON scores(uid, created_at DESC);

-- الإنجازات
CREATE TABLE IF NOT EXISTS achievements (
  uid TEXT NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked_at INTEGER DEFAULT (unixepoch()),
  PRIMARY KEY (uid, achievement_id)
);

-- التحدي اليومي
CREATE TABLE IF NOT EXISTS daily_challenges (
  date TEXT PRIMARY KEY,
  question_ids TEXT NOT NULL     -- JSON array of ids
);

-- أسئلة عيّنة
INSERT INTO questions (category, question, options, correct_index, difficulty) VALUES
('general', 'ما هي عاصمة اليابان؟', '["طوكيو","كيوتو","أوساكا","ناغويا"]', 0, 1),
('general', 'كم عدد أيام السنة الكبيسة؟', '["365","366","364","367"]', 1, 1),
('general', 'من مؤلف "مئة عام من العزلة"؟', '["غابرييل غارسيا ماركيز","بابلو نيرودا","خورخي بورخيس","ماريو بارغاس يوسا"]', 0, 3),
('science', 'الرمز الكيميائي للماء؟', '["H2O","CO2","O2","NaCl"]', 0, 1),
('science', 'أكبر كوكب في المجموعة الشمسية؟', '["المشتري","زحل","نبتون","المريخ"]', 0, 1),
('science', 'ما سرعة الضوء تقريباً؟', '["300,000 كم/ث","150,000 كم/ث","1,080 كم/ث","30,000 كم/ث"]', 0, 2),
('geography', 'أطول نهر في العالم؟', '["النيل","الأمازون","المسيسيبي","اليانغتسي"]', 0, 2),
('geography', 'أكبر صحراء في العالم؟', '["الصحراء الكبرى","الربع الخالي","غوبي","كالاهاري"]', 0, 2),
('history', 'في أي عام سقطت الأندلس؟', '["1492","1453","1517","1300"]', 0, 3),
('history', 'من هو أول خليفة أموي؟', '["معاوية بن أبي سفيان","عمر بن عبد العزيز","هشام بن عبد الملك","عبد الملك بن مروان"]', 0, 2),
('technology', 'من مؤسس شركة Apple؟', '["ستيف جوبز","بيل غيتس","مارك زوكربيرغ","إيلون ماسك"]', 0, 1),
('technology', 'ما لغة البرمجة المستخدمة في المتصفح؟', '["JavaScript","Python","Java","C++"]', 0, 1),
('sports', 'كم لاعباً في فريق كرة القدم؟', '["11","10","12","9"]', 0, 1),
('sports', 'كم مرة فازت البرازيل بكأس العالم؟', '["5","4","6","3"]', 0, 2),
('islamic', 'كم عدد أركان الإسلام؟', '["5","6","4","7"]', 0, 1),
('islamic', 'في أي سنة هجرية وقعت غزوة بدر؟', '["2 هـ","1 هـ","3 هـ","4 هـ"]', 0, 2),
('entertainment', 'من بطل فيلم "The Matrix"؟', '["كيانو ريفز","توم كروز","براد بيت","ليوناردو دي كابريو"]', 0, 2),
('entertainment', 'من رسم لوحة الموناليزا؟', '["ليوناردو دافنشي","بابلو بيكاسو","فان جوخ","مايكل أنجلو"]', 0, 2);