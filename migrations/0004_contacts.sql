-- Other people who get an account's messages. The account's own phone is not a row here: alerts.to_owner says it.
CREATE TABLE contacts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('telefon', 'email')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  address text NOT NULL CHECK (length(address) BETWEEN 3 AND 254),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, address)
);
CREATE TABLE alert_contacts (
  alert_id bigint NOT NULL REFERENCES alerts ON DELETE CASCADE,
  contact_id bigint NOT NULL REFERENCES contacts ON DELETE CASCADE,
  PRIMARY KEY (alert_id, contact_id)
);
CREATE INDEX alert_contacts_contact ON alert_contacts (contact_id);
ALTER TABLE alerts ADD COLUMN to_owner boolean NOT NULL DEFAULT true;
