-- 仅供已建库且关闭自动初始化（spring.sql.init.mode=never）的 MySQL 环境手动执行。
-- 先备份并在副本验证，再核对目标库。保留已有预习成绩及全部实操记录。
CREATE TABLE IF NOT EXISTS physics_lab_attempts (
    id              VARCHAR(36) NOT NULL,
    assignment_id   BIGINT NOT NULL,
    user_id         BIGINT NOT NULL,
    student_class   VARCHAR(64) NOT NULL,
    experiment_code VARCHAR(64) NOT NULL,
    attempt_no      INT NOT NULL,
    revision        BIGINT NOT NULL,
    status          VARCHAR(16) NOT NULL,
    started_at      DATETIME(6) NOT NULL,
    updated_at      DATETIME(6) NOT NULL,
    submitted_at    DATETIME(6) NULL,
    grade_json      TEXT NULL,
    result_json     LONGTEXT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_physics_lab_attempt (assignment_id, attempt_no),
    KEY idx_physics_lab_experiment_user (experiment_code, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @add_simulation_score = IF(
    EXISTS(SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE()
             AND TABLE_NAME = 'student_experiment_progress'
             AND COLUMN_NAME = 'simulation_score'),
    'SELECT 1',
    'ALTER TABLE student_experiment_progress ADD COLUMN simulation_score INT NULL'
);
PREPARE add_simulation_score FROM @add_simulation_score;
EXECUTE add_simulation_score;
DEALLOCATE PREPARE add_simulation_score;
