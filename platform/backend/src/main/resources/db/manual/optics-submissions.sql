-- For spring.sql.init.mode=never. Back up and verify on a copy before upgrading.
-- Existing scores stay on student_experiment_progress.
CREATE TABLE IF NOT EXISTS optics_submissions (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    experiment_code VARCHAR(64) NOT NULL,
    revision BIGINT NOT NULL,
    student_class VARCHAR(255) NOT NULL,
    total_score INT,
    passed BIT NOT NULL,
    synced_at VARCHAR(255),
    report_json LONGTEXT NOT NULL,
    UNIQUE KEY uq_optics_submission (user_id, experiment_code, revision)
);
