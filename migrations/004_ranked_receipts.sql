ALTER TABLE ranked_runs
    ADD COLUMN submission_digest text,
    ADD COLUMN submission_personal_best boolean,
    ADD CONSTRAINT ranked_runs_submission_receipt CHECK (
        (submission_digest IS NULL AND submission_personal_best IS NULL)
        OR (submitted_ms IS NOT NULL AND submission_digest IS NOT NULL
            AND submission_digest ~ '^[a-f0-9]{64}$' AND submission_personal_best IS NOT NULL)
    );
