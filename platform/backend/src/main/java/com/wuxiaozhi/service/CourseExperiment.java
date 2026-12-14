package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.wuxiaozhi.dto.experiment.*;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.stream.Collectors;

/** Compact authoring format. Downstream services use the same model as manifest experiments. */
record CourseExperiment(String code, String name, String goal, String apparatus, String principle,
                        List<Stage> stages, List<String> discussion, SimulationConfig simulation) {
    record Stage(String title, List<String> actions, String warning, List<JsonNode> fields) {}

    ExperimentConfig toConfig(String category) {
        if (code == null || !code.matches("[a-z][a-z0-9_]{1,29}") || stages == null || stages.size() != 5
                || List.of(name, goal, apparatus, principle).stream().anyMatch(String::isBlank)
                || discussion == null || discussion.isEmpty()) {
            throw new IllegalArgumentException("实验内容不完整: " + code);
        }
        var config = new ExperimentConfig();
        config.setCode(code);
        config.setName(name);
        config.setDescription(goal);
        config.setCategory(category);
        config.setSimulation(simulation);
        config.setReportKnowledge(List.of(goal, principle));
        config.setReportPath(discussion);
        config.setTeachingContent("## 实验目的\n\n" + goal + "\n\n## 仪器与材料\n\n" + apparatus
                + "\n\n## 实验原理\n\n" + principle + "\n\n## 数据处理\n\n"
                + String.join("\n\n", stages.get(3).actions()) + "\n\n## 思考与讨论\n\n- "
                + String.join("\n- ", discussion));
        var collection = new DataCollectionConfig();
        collection.setEnabled(true);
        config.setDataCollection(collection);
        config.setMenuLabels(stages.stream().map(Stage::title).toList());
        var steps = new LinkedHashMap<String, StepConfig>();
        var keys = new HashSet<String>();
        for (int i = 0; i < stages.size(); i++) {
            Stage stage = stages.get(i);
            var fields = stage.fields() == null ? List.<DataFieldConfig>of()
                    : stage.fields().stream().map(this::field).toList();
            if (stage.title().isBlank() || stage.actions().size() < 2 || stage.warning().isBlank()
                    || (!fields.isEmpty()) != (i >= 1 && i <= 3)
                    || fields.stream().anyMatch(field -> !keys.add(field.getKey()))) {
                throw new IllegalArgumentException("步骤或采集字段配置有误: " + code + " / " + stage.title());
            }
            var step = new StepConfig();
            step.setTitle(stage.title());
            step.setDataSource("manual");
            step.setDataFields(fields);
            step.setCorrectionMode(fields.isEmpty() ? "vision" : "data");
            step.setDesc(switch (i) {
                case 0 -> goal + "\n仪器与材料：" + apparatus;
                case 4 -> String.join(" ", discussion);
                default -> "逐组保存" + fields.stream().map(DataFieldConfig::getLabel)
                        .collect(Collectors.joining("、")) + "，保留原始精度。";
            });
            var tutorial = new TutorialConfig();
            tutorial.setSteps(stage.actions());
            tutorial.setWarnings(List.of(stage.warning()));
            step.setTut(tutorial);
            step.setImageRequired(false);
            step.setAssessmentRequired(true);
            step.setAssessmentBlocking(false);
            step.setAssessmentMaxScore(20.0);
            step.setAssessmentCriteria(stage.actions());
            steps.put(String.valueOf(i + 1), step);
        }
        config.setSteps(steps);
        return config;
    }

    // [stable key, display label, unit, optional minimum]
    private DataFieldConfig field(JsonNode tuple) {
        if (!tuple.isArray() || tuple.size() < 3 || tuple.size() > 4
                || !tuple.get(0).asText().matches("[a-zA-Z][a-zA-Z0-9_]*")
                || !tuple.get(1).isTextual() || tuple.get(1).asText().isBlank() || !tuple.get(2).isTextual()
                || (tuple.size() == 4 && !tuple.get(3).isNumber())) {
            throw new IllegalArgumentException("采集字段格式错误: " + code + " / " + tuple);
        }
        var field = new DataFieldConfig();
        field.setKey(tuple.get(0).asText());
        field.setLabel(tuple.get(1).asText());
        field.setUnit(tuple.get(2).asText());
        field.setPhotoAssist(false);
        if (tuple.size() == 4) field.setMin(tuple.get(3).asDouble());
        return field;
    }
}
