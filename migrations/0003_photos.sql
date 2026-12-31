-- Photos are JPEGs already made small by the browser; kept here so the database copy has everything.
CREATE TABLE photos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  memo_id bigint NOT NULL REFERENCES memos ON DELETE CASCADE,
  position int NOT NULL,
  picture bytea NOT NULL,
  thumb bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE photos ALTER picture SET STORAGE EXTERNAL, ALTER thumb SET STORAGE EXTERNAL;
CREATE INDEX photos_memo ON photos (memo_id, position);
