-- スマホ（フリック）版のランキング。PC版の表（scores・score_requests）には一切触れない。
-- 遊び方と調整値が違うので、順位も回数制限も別に数える。
CREATE TABLE scores_flick (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'normal', 'hard')),
  name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0),
  served INTEGER NOT NULL,
  max_combo INTEGER NOT NULL,
  angry INTEGER NOT NULL,
  accuracy REAL NOT NULL,
  kps REAL NOT NULL,
  player TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  seed INTEGER,
  record TEXT,
  prep TEXT,
  title_front TEXT,
  title_link TEXT,
  title_back TEXT,
  plate TEXT,
  UNIQUE (date, difficulty, player)
);
CREATE INDEX scores_flick_board ON scores_flick (date, difficulty, score DESC, created_at, player);

CREATE TABLE score_requests_flick (
  request_id TEXT PRIMARY KEY,
  player TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX requests_flick_player ON score_requests_flick (player, created_at);
CREATE INDEX requests_flick_ip ON score_requests_flick (ip_hash, created_at);
CREATE INDEX requests_flick_time ON score_requests_flick (created_at);
