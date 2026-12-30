CREATE TABLE memos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('vehicul', 'acte', 'altceva')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memos_user ON memos (user_id);

-- An alert without a date is a suggestion: shown, but inactive.
CREATE TABLE alerts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  memo_id bigint NOT NULL REFERENCES memos ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  due_on date,
  days_before int NOT NULL DEFAULT 7 CHECK (days_before BETWEEN 0 AND 365),
  first_time time NOT NULL DEFAULT '07:00',
  second_time time DEFAULT '11:00',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alerts_memo ON alerts (memo_id);
