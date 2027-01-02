package com.wuxiaozhi.config;

import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.StringJoiner;

/** Run before any mapper, including calls from service initialization. Never rewrite existing columns. */
@Component
public class TeachingSchema implements InitializingBean {
    private final DataSource dataSource;
    private final boolean enabled;

    public TeachingSchema(DataSource dataSource, @Value("${spring.sql.init.mode:always}") String mode) {
        this.dataSource = dataSource;
        this.enabled = "always".equalsIgnoreCase(mode);
    }

    @Override
    public void afterPropertiesSet() {
        if (!enabled) return;

        new ResourceDatabasePopulator(new ClassPathResource("db/schema.sql")).execute(dataSource);
        var jdbc = new JdbcTemplate(dataSource);
        Set<String> columns = new HashSet<>();
        jdbc.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = DATABASE()",
                (RowCallbackHandler) rs -> columns.add((rs.getString(1) + "." + rs.getString(2)).toLowerCase(Locale.ROOT)));

        // Compatibility with earlier deployments. Add only nullable columns or columns with safe defaults.
        addMissing(jdbc, columns, "users", "enabled BOOLEAN NOT NULL DEFAULT TRUE", "auth_version INT NOT NULL DEFAULT 0");
        addMissing(jdbc, columns, "student_experiment_assignments",
                "class_name VARCHAR(64)", "instructions VARCHAR(4000)", "report_due_at DATETIME(6)",
                "start_at DATETIME(6)", "wait_for_teacher BIT(1)");
        addMissing(jdbc, columns, "student_experiment_progress",
                "simulation_result_json LONGTEXT", "simulation_score INT", "report_sections_json TEXT",
                "report_session_id BIGINT", "report_submitted_at DATETIME(6)", "report_file_size BIGINT",
                "report_file_name VARCHAR(255)", "report_file_type VARCHAR(255)", "report_file_url VARCHAR(255)",
                "ai_review_score DOUBLE", "ai_review_score_max DOUBLE NOT NULL DEFAULT 10",
                "ai_review_comment TEXT", "ai_review_json TEXT", "teacher_score DOUBLE",
                "teacher_score_max DOUBLE NOT NULL DEFAULT 10", "teacher_comment TEXT",
                "grading_completed BIT(1)", "grading_at DATETIME(6)");
        addMissing(jdbc, columns, "expert_conversation_links",
                "study_scope VARCHAR(180)", "lab_session_id BIGINT", "archived_at DATETIME(6)");
        addMissing(jdbc, columns, "ai_conversations", "archived_at DATETIME(6)");
        addMissing(jdbc, columns, "lab_sessions",
                "history_archived BOOLEAN NOT NULL DEFAULT FALSE", "env_check_enabled BOOLEAN NOT NULL DEFAULT FALSE",
                "camera_active BIT(1) NOT NULL DEFAULT 0", "camera_active_at DATETIME(6)");
        addMissing(jdbc, columns, "step_assessments", "checked_criteria_json TEXT", "history_json LONGTEXT");
        addMissing(jdbc, columns, "message_feedbacks", "student_rating VARCHAR(16)");
        addMissing(jdbc, columns, "session_data_logs", "official_data BIT(1)", "validation_json TEXT");
        addMissing(jdbc, columns, "env_check_logs", "camera_code VARCHAR(64)", "captured_at DATETIME(6)",
                "lesson_id BIGINT", "workstation_id BIGINT", "workstation_use_id BIGINT");
        addMissing(jdbc, columns, "lab_workstations", "inspection_error VARCHAR(200)", "last_inspection_at DATETIME(6)",
                "publisher_hash VARCHAR(64)", "stream_hash VARCHAR(64)", "stream_url VARCHAR(1024)",
                "camera_username VARCHAR(128)", "camera_password VARCHAR(256)");
    }

    private static void addMissing(JdbcTemplate jdbc, Set<String> columns, String table, String... definitions) {
        // Identifiers and DDL come exclusively from the constants above.
        var clauses = new StringJoiner(", ");
        for (String definition : definitions) {
            String name = definition.substring(0, definition.indexOf(' '));
            if (!columns.contains(table + "." + name)) clauses.add("ADD COLUMN " + definition);
        }
        if (clauses.length() > 0) jdbc.execute("ALTER TABLE " + table + " " + clauses);
    }
}
