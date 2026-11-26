CREATE TABLE players (
    id text COLLATE "C" PRIMARY KEY CHECK (id ~ '^LS-[a-f0-9]{16}$'),
    display_name text NOT NULL CHECK (display_name COLLATE "C" ~ '^[A-Za-z0-9_-]{3,20}$'),
    name_key text COLLATE "C" GENERATED ALWAYS AS (lower(display_name COLLATE "C")) STORED UNIQUE,
    recovery_hash text NOT NULL CHECK (length(recovery_hash) BETWEEN 60 AND 250)
);

CREATE TABLE pilot_sessions (
    digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
    pilot_id text NOT NULL REFERENCES players(id),
    expires_at timestamptz NOT NULL
);
CREATE INDEX pilot_sessions_owner_expiry ON pilot_sessions (pilot_id, expires_at DESC, digest DESC);
CREATE INDEX pilot_sessions_expiry ON pilot_sessions (expires_at);

CREATE TABLE relay_limits (
    bucket text PRIMARY KEY,
    count integer NOT NULL CHECK (count > 0),
    expires_at timestamptz NOT NULL
);
CREATE INDEX relay_limits_expiry ON relay_limits (expires_at);
