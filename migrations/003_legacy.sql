CREATE TABLE relay_imports (
    snapshot_sha256 text PRIMARY KEY CHECK (snapshot_sha256 ~ '^[a-f0-9]{64}$'),
    include_sessions boolean NOT NULL,
    source_players integer NOT NULL,
    source_best integer NOT NULL,
    source_recent integer NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now()
);
