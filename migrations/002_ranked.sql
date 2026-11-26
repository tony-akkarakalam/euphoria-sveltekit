CREATE TABLE ranked_runs (
    id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{32}$'),
    pilot_id text NOT NULL REFERENCES players(id),
    seed integer NOT NULL CHECK (seed BETWEEN 1 AND 2147483646),
    rules integer NOT NULL CHECK (rules = 1),
    issued_ms bigint NOT NULL CHECK (issued_ms > 0),
    expires_ms bigint NOT NULL CHECK (expires_ms > issued_ms),
    submitted_ms bigint CHECK (submitted_ms >= issued_ms),
    UNIQUE (pilot_id, id)
);
CREATE INDEX ranked_runs_expiry ON ranked_runs (expires_ms);

CREATE TABLE flight_records (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pilot_id text NOT NULL REFERENCES players(id),
    run_id text UNIQUE,
    import_key text UNIQUE,
    recent boolean NOT NULL DEFAULT true,
    score integer NOT NULL CHECK (score >= 0),
    ticks integer NOT NULL CHECK (ticks BETWEEN 90 AND 18000),
    energy integer NOT NULL CHECK (energy >= 0),
    hull integer NOT NULL CHECK (hull BETWEEN 0 AND 3),
    wave integer NOT NULL CHECK (wave >= 0),
    achieved_ms bigint NOT NULL CHECK (achieved_ms BETWEEN 1 AND 253402300799999),
    CHECK ((run_id IS NOT NULL) <> (import_key IS NOT NULL)),
    FOREIGN KEY (pilot_id, run_id) REFERENCES ranked_runs (pilot_id, id),
    UNIQUE (pilot_id, id)
);
CREATE INDEX flight_records_recent ON flight_records (pilot_id, id DESC) WHERE recent;

CREATE TABLE pilot_best (
    pilot_id text COLLATE "C" PRIMARY KEY REFERENCES players(id),
    record_id bigint NOT NULL,
    score integer NOT NULL,
    ticks integer NOT NULL,
    achieved_ms bigint NOT NULL,
    FOREIGN KEY (pilot_id, record_id) REFERENCES flight_records (pilot_id, id)
);
CREATE INDEX pilot_best_board ON pilot_best (score DESC, ticks DESC, achieved_ms ASC, pilot_id ASC);
