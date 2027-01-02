-- 旧版 MySQL 升级前备份并在副本验证，只执行所需语句。新库默认由后端按 db/schema.sql 建表。
-- 解除旧版“一个实验项目对应一个实验室”的 NOT NULL 限制；保留旧映射和记录。
ALTER TABLE lab_rooms MODIFY COLUMN experiment_code VARCHAR(64) NULL;
-- 后端默认补齐已知可空或有默认值的缺失列，不自动修改旧列类型或约束。
-- 设置 spring.sql.init.mode=never 时，需另行对照 db/schema.sql 核对其余表和列。
-- 当前学生座位标记：与旧课次/实验记录独立，不修改历史数据。
CREATE TABLE IF NOT EXISTS workstation_bindings (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    room_id BIGINT NOT NULL,
    station_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    class_name VARCHAR(64) NOT NULL,
    teacher_id BIGINT NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    UNIQUE KEY uk_workstation_binding_room_user (room_id,user_id),
    KEY ix_workstation_binding_station (station_id)
);

-- 学生反馈订正：不覆盖已提交报告及教师批阅记录。
-- 实验教学内容覆盖配置；未配置时继续读取内置实验。
CREATE TABLE IF NOT EXISTS experiment_definitions (
    code VARCHAR(64) NOT NULL PRIMARY KEY,
    version BIGINT,
    content_json LONGTEXT NOT NULL,
    updated_at DATETIME(6),
    updated_by BIGINT
);

CREATE TABLE IF NOT EXISTS learning_reflections (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    experiment_code VARCHAR(64) NOT NULL,
    content VARCHAR(2000) NOT NULL,
    feedback_revision VARCHAR(64) NOT NULL,
    submitted_at DATETIME(6) NOT NULL,
    UNIQUE KEY uk_learning_reflection_user_experiment (user_id,experiment_code)
);
