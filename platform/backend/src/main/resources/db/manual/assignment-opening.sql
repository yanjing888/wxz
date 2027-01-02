-- 物小智实验开放时间。仅供关闭自动初始化（spring.sql.init.mode=never）的 MySQL 环境手动执行。
-- 先备份并在副本验证，再核对目标库。可重复执行，不更新已有分配、实操、仿真或报告。
-- 旧分配两个字段均为 NULL。新分配由平台写入 wait_for_teacher=1 或指定 start_at。
SET @wxz_table_exists = EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = 'student_experiment_assignments'
);
SET @wxz_add_start = IF(@wxz_table_exists AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'student_experiment_assignments'
      AND column_name = 'start_at'
), 'ALTER TABLE student_experiment_assignments ADD COLUMN start_at DATETIME(6) NULL', 'SELECT 1');
PREPARE wxz_ddl FROM @wxz_add_start;
EXECUTE wxz_ddl;
DEALLOCATE PREPARE wxz_ddl;

SET @wxz_add_wait = IF(@wxz_table_exists AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'student_experiment_assignments'
      AND column_name = 'wait_for_teacher'
), 'ALTER TABLE student_experiment_assignments ADD COLUMN wait_for_teacher BIT(1) NULL', 'SELECT 1');
PREPARE wxz_ddl FROM @wxz_add_wait;
EXECUTE wxz_ddl;
DEALLOCATE PREPARE wxz_ddl;

SELECT DATABASE() AS database_name,
       CASE WHEN NOT @wxz_table_exists THEN 'SKIPPED_NO_ASSIGNMENT_TABLE'
            WHEN COUNT(*) = 2 THEN 'OK' ELSE 'CHECK_COLUMNS' END AS assignment_opening
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'student_experiment_assignments'
  AND is_nullable = 'YES'
  AND ((column_name = 'start_at' AND data_type = 'datetime' AND datetime_precision = 6)
    OR (column_name = 'wait_for_teacher' AND column_type = 'bit(1)'));
