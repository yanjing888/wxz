-- MySQL 8. New tables inherit the teaching database character set and collation.
-- Existing tables are retained. Keep upgrades additive and compatible with earlier records.

CREATE TABLE IF NOT EXISTS `admin_audit_logs` (
  `actor_id` bigint DEFAULT NULL,
  `created_at` datetime(6) DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `target_user_id` bigint DEFAULT NULL,
  `action` varchar(32) DEFAULT NULL,
  `summary` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `ai_conversations` (
  `archived_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `updated_at` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  `tool_code` varchar(64) NOT NULL,
  `title` varchar(128) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `ai_messages` (
  `conversation_id` bigint NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `role` varchar(16) NOT NULL,
  `text` text NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `chat_messages` (
  `step_id` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint NOT NULL,
  `role` varchar(16) NOT NULL,
  `image_url` varchar(512) DEFAULT NULL,
  `text` longtext,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `correction_logs` (
  `step_id` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint NOT NULL,
  `error_type` varchar(128) DEFAULT NULL,
  `step_title` varchar(128) DEFAULT NULL,
  `image_url` varchar(512) DEFAULT NULL,
  `detail` text,
  `feedback` text,
  `marks_json` text,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `env_check_logs` (
  `captured_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `lesson_id` bigint DEFAULT NULL,
  `level` varchar(8) NOT NULL,
  `session_id` bigint NOT NULL,
  `workstation_id` bigint DEFAULT NULL,
  `workstation_use_id` bigint DEFAULT NULL,
  `camera_code` varchar(64) DEFAULT NULL,
  `snapshot_url` varchar(512) DEFAULT NULL,
  `suggestion` text,
  `summary` text,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `experiment_definitions` (
  `updated_at` datetime(6) DEFAULT NULL,
  `updated_by` bigint DEFAULT NULL,
  `version` bigint DEFAULT NULL,
  `code` varchar(64) NOT NULL,
  `content_json` longtext NOT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `expert_conversation_links` (
  `archived_at` datetime(6) DEFAULT NULL,
  `lab_session_id` bigint DEFAULT NULL,
  `updated_at` datetime(6) DEFAULT NULL,
  `user_id` bigint NOT NULL,
  `id` varchar(36) NOT NULL,
  `expert_id` varchar(128) NOT NULL,
  `study_scope` varchar(180) DEFAULT NULL,
  `mode` varchar(255) DEFAULT NULL,
  `thread_id` varchar(255) DEFAULT NULL,
  `title` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `lab_lessons` (
  `ended_at` datetime(6) DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `room_id` bigint NOT NULL,
  `started_at` datetime(6) DEFAULT NULL,
  `teacher_id` bigint NOT NULL,
  `status` varchar(16) NOT NULL,
  `class_name` varchar(64) NOT NULL,
  `experiment_code` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `lab_rooms` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `experiment_code` varchar(64) DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_experiment_code` (`experiment_code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `lab_sessions` (
  `active_step` int NOT NULL,
  `camera_active` bit(1) NOT NULL,
  `env_check_enabled` tinyint(1) NOT NULL DEFAULT '0',
  `error_point_count` int NOT NULL,
  `help_count` int NOT NULL,
  `history_archived` tinyint(1) NOT NULL DEFAULT '0',
  `labl3count` int NOT NULL,
  `tut_view_count` int NOT NULL,
  `camera_active_at` datetime(6) DEFAULT NULL,
  `end_time` datetime(6) DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `start_time` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  `status` varchar(32) NOT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `student_class` varchar(64) DEFAULT NULL,
  `student_name` varchar(64) NOT NULL,
  `experiment_name` varchar(128) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `lab_workstations` (
  `capacity` int NOT NULL,
  `enabled` bit(1) NOT NULL,
  `inspection_enabled` bit(1) NOT NULL,
  `group_code_expires_at` datetime(6) DEFAULT NULL,
  `group_lesson_id` bigint DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `last_inspection_at` datetime(6) DEFAULT NULL,
  `pair_expires_at` datetime(6) DEFAULT NULL,
  `paired_at` datetime(6) DEFAULT NULL,
  `room_id` bigint NOT NULL,
  `terminal_seen_at` datetime(6) DEFAULT NULL,
  `camera_type` varchar(16) DEFAULT NULL,
  `code` varchar(32) NOT NULL,
  `camera_code` varchar(64) DEFAULT NULL,
  `group_code_hash` varchar(64) DEFAULT NULL,
  `pair_hash` varchar(64) DEFAULT NULL,
  `publisher_hash` varchar(64) DEFAULT NULL,
  `stream_hash` varchar(64) DEFAULT NULL,
  `terminal_hash` varchar(64) DEFAULT NULL,
  `name` varchar(80) NOT NULL,
  `camera_username` varchar(128) DEFAULT NULL,
  `inspection_error` varchar(200) DEFAULT NULL,
  `camera_password` varchar(256) DEFAULT NULL,
  `snapshot_url` varchar(1024) DEFAULT NULL,
  `stream_url` varchar(1024) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_room_id_code` (`room_id`,`code`),
  UNIQUE KEY `uq_camera_code` (`camera_code`),
  UNIQUE KEY `uq_stream_hash` (`stream_hash`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `learning_reflections` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `submitted_at` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `feedback_revision` varchar(64) NOT NULL,
  `content` varchar(2000) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_learning_reflection_user_experiment` (`user_id`,`experiment_code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `message_feedbacks` (
  `processed` bit(1) NOT NULL,
  `step_id` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `message_id` bigint NOT NULL,
  `session_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `rating` varchar(16) NOT NULL,
  `student_rating` varchar(16) DEFAULT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `student_class` varchar(64) DEFAULT NULL,
  `student_name` varchar(64) NOT NULL,
  `experiment_name` varchar(128) NOT NULL,
  `ai_reply` longtext,
  `user_question` longtext,
  PRIMARY KEY (`id`),
  KEY `idx_feedback_teacher_list` (`student_class`,`created_at`),
  KEY `idx_feedback_message` (`message_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `optics_submissions` (
  `passed` bit(1) NOT NULL,
  `total_score` int DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `revision` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `report_json` longtext NOT NULL,
  `student_class` varchar(255) NOT NULL,
  `synced_at` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_id_experiment_code_revision` (`user_id`,`experiment_code`,`revision`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `physics_lab_attempts` (
  `attempt_no` int NOT NULL,
  `assignment_id` bigint NOT NULL,
  `revision` bigint NOT NULL,
  `started_at` datetime(6) NOT NULL,
  `submitted_at` datetime(6) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  `id` varchar(36) NOT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `student_class` varchar(64) NOT NULL,
  `grade_json` text,
  `result_json` longtext,
  `status` enum('ACTIVE','ENDED','SUBMITTED') NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_assignment_id_attempt_no` (`assignment_id`,`attempt_no`),
  KEY `idx_physics_lab_experiment_user` (`experiment_code`,`user_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `session_data_logs` (
  `official_data` bit(1) DEFAULT NULL,
  `step_id` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint NOT NULL,
  `step_title` varchar(128) DEFAULT NULL,
  `feedback` text,
  `validation_json` text,
  `values_json` text NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `step_assessments` (
  `score` double DEFAULT NULL,
  `step_id` int NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `reviewed_at` datetime(6) DEFAULT NULL,
  `session_id` bigint NOT NULL,
  `submitted_at` datetime(6) DEFAULT NULL,
  `teacher_id` bigint DEFAULT NULL,
  `user_id` bigint NOT NULL,
  `version` bigint DEFAULT NULL,
  `status` varchar(24) NOT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `comment` varchar(2000) DEFAULT NULL,
  `student_note` varchar(2000) DEFAULT NULL,
  `checked_criteria_json` text,
  `evidence_json` longtext,
  `history_json` longtext,
  `teacher_name` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_id_experiment_code_step_id` (`user_id`,`experiment_code`,`step_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `stored_uploads` (
  `created_at` datetime(6) NOT NULL,
  `size_bytes` bigint NOT NULL,
  `content_type` varchar(128) NOT NULL,
  `filename` varchar(255) NOT NULL,
  `data` longblob NOT NULL,
  PRIMARY KEY (`filename`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `student_class_memberships` (
  `added_at` datetime(6) NOT NULL,
  `added_by_user_id` bigint DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `class_name` varchar(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_id_class_name` (`user_id`,`class_name`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `student_experiment_assignments` (
  `wait_for_teacher` bit(1) DEFAULT NULL,
  `assigned_at` datetime(6) NOT NULL,
  `assigned_by_user_id` bigint NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `report_due_at` datetime(6) DEFAULT NULL,
  `start_at` datetime(6) DEFAULT NULL,
  `user_id` bigint NOT NULL,
  `class_name` varchar(64) DEFAULT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `instructions` varchar(4000) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_id_experiment_code` (`user_id`,`experiment_code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `student_experiment_progress` (
  `ai_review_score` double DEFAULT NULL,
  `ai_review_score_max` double NOT NULL DEFAULT '10',
  `grading_completed` bit(1) DEFAULT NULL,
  `pre_lab_completed` bit(1) NOT NULL,
  `recap_completed` bit(1) NOT NULL,
  `report_completed` bit(1) NOT NULL,
  `simulation_completed` bit(1) NOT NULL,
  `simulation_score` int DEFAULT NULL,
  `teacher_score` double DEFAULT NULL,
  `teacher_score_max` double NOT NULL DEFAULT '10',
  `grading_at` datetime(6) DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `report_file_size` bigint DEFAULT NULL,
  `report_session_id` bigint DEFAULT NULL,
  `report_submitted_at` datetime(6) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  `experiment_code` varchar(64) NOT NULL,
  `ai_review_comment` text,
  `ai_review_json` text,
  `report_file_name` varchar(255) DEFAULT NULL,
  `report_file_type` varchar(255) DEFAULT NULL,
  `report_file_url` varchar(255) DEFAULT NULL,
  `report_sections_json` text,
  `simulation_result_json` longtext,
  `teacher_comment` text,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_id_experiment_code` (`user_id`,`experiment_code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `student_file` (
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint DEFAULT NULL,
  `size_bytes` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `stage` varchar(16) NOT NULL,
  `category` varchar(32) NOT NULL,
  `experiment_code` varchar(64) DEFAULT NULL,
  `content_type` varchar(128) DEFAULT NULL,
  `experiment_name` varchar(128) DEFAULT NULL,
  `note` varchar(500) DEFAULT NULL,
  `url` varchar(512) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_student_file_user` (`user_id`),
  KEY `idx_student_file_exp` (`user_id`,`experiment_code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `teacher_experiment_contexts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `teacher_id` bigint NOT NULL,
  `class_name` varchar(64) DEFAULT NULL,
  `experiment_code` varchar(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_teacher_id_experiment_code` (`teacher_id`,`experiment_code`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `users` (
  `auth_version` int NOT NULL DEFAULT '0',
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `role` varchar(16) NOT NULL,
  `display_name` varchar(64) NOT NULL,
  `student_class` varchar(64) DEFAULT NULL,
  `username` varchar(64) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_username` (`username`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `workstation_bindings` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `room_id` bigint NOT NULL,
  `station_id` bigint NOT NULL,
  `teacher_id` bigint NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  `class_name` varchar(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_room_id_user_id` (`room_id`,`user_id`),
  KEY `ix_station_id` (`station_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `workstation_uses` (
  `ended_at` datetime(6) DEFAULT NULL,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `joined_at` datetime(6) DEFAULT NULL,
  `lesson_id` bigint NOT NULL,
  `session_id` bigint NOT NULL,
  `station_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `end_reason` varchar(32) DEFAULT NULL,
  `camera_code` varchar(64) DEFAULT NULL,
  `class_name` varchar(64) DEFAULT NULL,
  `student_name` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_station_id_ended_at` (`station_id`,`ended_at`),
  KEY `ix_user_id_ended_at` (`user_id`,`ended_at`)
) ENGINE=InnoDB;
