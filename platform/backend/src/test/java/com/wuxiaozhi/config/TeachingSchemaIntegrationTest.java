package com.wuxiaozhi.config;

import com.wuxiaozhi.repository.StudentExperimentAssignmentRepository;
import com.wuxiaozhi.repository.StudentExperimentProgressRepository;
import com.wuxiaozhi.support.MySqlIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.ContextConfiguration;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "wuxiaozhi.test.database-id=schema-upgrade",
        "wuxiaozhi.jwt.secret=schema-upgrade-test-secret-long-enough-for-hs256",
        "wuxiaozhi.auth.demo-users-enabled=false"
})
@ContextConfiguration(inheritInitializers = false, initializers = TeachingSchemaIntegrationTest.LegacyDatabase.class)
class TeachingSchemaIntegrationTest extends MySqlIntegrationTestSupport {
    public static class LegacyDatabase extends DatabaseInitializer {
        @Override
        public void initialize(ConfigurableApplicationContext context) {
            super.initialize(context);
            var env = context.getEnvironment();
            var jdbc = new JdbcTemplate(new DriverManagerDataSource(
                    env.getRequiredProperty("spring.datasource.url"),
                    env.getRequiredProperty("spring.datasource.username"),
                    env.getRequiredProperty("spring.datasource.password")));
            assertThat(jdbc.queryForObject("SELECT DATABASE()", String.class)).startsWith("wxz_test_schema_upgrade_");
            jdbc.execute("""
                    CREATE TABLE student_experiment_assignments (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL,
                        experiment_code VARCHAR(64) NOT NULL, assigned_by_user_id BIGINT NOT NULL,
                        assigned_at DATETIME(6) NOT NULL, UNIQUE KEY (user_id, experiment_code))
                    """);
            jdbc.update("""
                    INSERT INTO student_experiment_assignments
                    (user_id, experiment_code, assigned_by_user_id, assigned_at)
                    VALUES (701, 'newton_rings', 702, NOW())
                    """);
            jdbc.execute("""
                    CREATE TABLE student_experiment_progress (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL,
                        experiment_code VARCHAR(64) NOT NULL, updated_at DATETIME(6) NOT NULL,
                        pre_lab_completed BIT NOT NULL, simulation_completed BIT NOT NULL,
                        report_completed BIT NOT NULL, recap_completed BIT NOT NULL,
                        teacher_score DOUBLE, teacher_comment TEXT, grading_completed BIT,
                        UNIQUE KEY (user_id, experiment_code))
                    """);
            jdbc.update("""
                    INSERT INTO student_experiment_progress
                    (user_id, experiment_code, updated_at, pre_lab_completed, simulation_completed,
                     report_completed, recap_completed, teacher_score, teacher_comment, grading_completed)
                    VALUES (701, 'newton_rings', NOW(), 1, 1, 1, 0, 8.5, '保留原评语', 1)
                    """);
        }
    }

    @Autowired TeachingSchema schema;
    @Autowired StudentExperimentAssignmentRepository assignments;
    @Autowired StudentExperimentProgressRepository progress;

    @Test
    void repeatUpgradeKeepsExistingAssignmentAndOriginalTenPointGrade() {
        var task = assignments.findByUserIdAndExperimentCode(701L, "newton_rings").orElseThrow();
        assertThat(task.getWaitForTeacher()).isNull();
        assertThat(task.isOpenAt(LocalDateTime.now())).isTrue();
        var record = progress.findByUserIdAndExperimentCode(701L, "newton_rings").orElseThrow();
        assertThat(record.getSimulationScore()).isNull();
        record.setSimulationScore(93);
        progress.savePhysicsResult(record);

        schema.afterPropertiesSet();
        var saved = progress.findById(record.getId()).orElseThrow();
        assertThat(saved.getSimulationScore()).isEqualTo(93);
        assertThat(saved.getTeacherScore()).isEqualTo(8.5);
        assertThat(saved.teacherScoreAsPercent()).isEqualTo(85.0);
        assertThat(saved.getTeacherComment()).isEqualTo("保留原评语");
        assertThat(saved.getGradingCompleted()).isTrue();
        assertThat(saved.getUpdatedAt()).isEqualTo(record.getUpdatedAt());
        assertThat(assignments.findById(task.getId()).orElseThrow().getWaitForTeacher()).isNull();
    }
}
