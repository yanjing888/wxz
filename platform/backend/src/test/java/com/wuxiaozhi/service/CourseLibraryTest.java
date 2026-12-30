package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import com.wuxiaozhi.dto.experiment.StepConfig;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

class CourseLibraryTest {
    @Test
    void allPublishedExperimentsHaveGuidanceAndSubjectSpecificData() throws Exception {
        var catalog = new ExperimentConfigService(new ObjectMapper());
        catalog.loadAll();
        var published = catalog.listAll();
        assertThat(catalog.listAssigned(Set.of("sound_velocity", "linear_expansion", "general")))
                .extracting(ExperimentConfig::getCode).containsExactlyInAnyOrder("sound_velocity", "linear_expansion");
        assertThat(published.stream().filter(ExperimentConfig::hasPhysicsLab))
                .extracting(ExperimentConfig::getCode).containsExactlyInAnyOrder("gamma", "relativity");
        var all = published.stream().filter(exp -> !exp.simulationOnly()).toList();
        assertThat(all).hasSize(47);
        assertThat(all).extracting(ExperimentConfig::getCode).doesNotHaveDuplicates()
                .doesNotContain("general", "sound_velocity", "tensile_steel");
        assertThat(all).extracting(ExperimentConfig::getName).doesNotHaveDuplicates();
        assertThat(all.stream().collect(Collectors.groupingBy(ExperimentConfig::getCategory, Collectors.counting())))
                .containsExactlyInAnyOrderEntriesOf(Map.of("optics", 14L, "electromagnetism", 14L,
                        "thermal", 6L, "modern_physics", 9L, "electronics", 4L));
        var validator = new DataValidationService();
        for (var exp : all) {
            String code = exp.getCode();
            assertThat(catalog.readTeachingKnowledge(code)).as(code)
                    .contains("实验目的", "实验原理", "仪器与材料", "数据处理");
            assertThat(catalog.buildReportFillSections(exp)).as(code).hasSize(5)
                    .allSatisfy((heading, content) -> assertThat(content).as(code + "/" + heading).isNotBlank());
            assertThat(exp.getReportKnowledge()).as(code).isNotEmpty();
            assertThat(exp.getMenuLabels()).as(code).hasSize(exp.getSteps().size());
            var dataSteps = exp.getSteps().values().stream().filter(step -> LabSessionService.isDataStep(exp, step)).toList();
            assertThat(dataSteps).as(code).hasSizeGreaterThanOrEqualTo(2);
            if (exp.getReportGuidePath() != null) continue; // legacy markdown workflows
            assertThat(exp.getSteps().keySet()).as(code).containsExactly("1", "2", "3", "4", "5");
            assertThat(exp.getSteps().values().stream().mapToDouble(StepConfig::getAssessmentMaxScore).sum()).isEqualTo(100);
            if (exp.hasPhysicsLab()) {
                assertThat(exp.getSimulation().getUrl()).isEqualTo("/physics-lab/" + code + "/index.html");
                assertThat(exp.getSimulation().isStandalone()).isFalse();
            } else assertThat(exp.getSimulation()).as(code).isNull();
            assertThat(exp.getReportPath()).as(code).hasSizeGreaterThanOrEqualTo(2);
            assertThat(dataSteps).as(code).hasSize(3);
            for (var step : exp.getSteps().values()) {
                assertThat(step.getDataSource()).as(code).isEqualTo("manual");
                assertThat(step.getDeviceType()).isNull();
                assertThat(step.getTut().getSteps()).as(code).hasSizeGreaterThanOrEqualTo(2);
                assertThat(step.getTut().getWarnings()).as(code).isNotEmpty();
                assertThat(step.getAssessmentCriteria()).isNotEmpty();
            }
            for (var step : dataSteps) {
                var values = new HashMap<String, Object>();
                for (var field : step.getDataFields()) {
                    assertThat(field.isPhotoAssist()).isFalse();
                    assertThat(field.isRequired()).isTrue();
                    values.put(field.getKey(), field.getMin() == null ? 1 : Math.max(1, field.getMin()));
                }
                assertThat(validator.validate(exp, step, values).isOk()).as(code).isTrue();
                for (var invalid : List.of("", "NaN", "Infinity", "错误单位")) {
                    values.put(step.getDataFields().get(0).getKey(), invalid);
                    assertThat(validator.validate(exp, step, values).isOk()).as(code).isFalse();
                }
            }
        }
    }
}
