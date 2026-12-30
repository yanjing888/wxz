package com.wuxiaozhi.service;

import com.wuxiaozhi.dto.experiment.DataFieldConfig;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import com.wuxiaozhi.dto.experiment.StepConfig;

import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

/** One bounded, server-authored teaching card. Never holds a student's state between requests. */
final class ExpertTeachingContext {
    private static final int LIMIT = 6000;
    private final ExperimentConfigService config;
    private final ExpertMaterialService materials;
    private final ExpertDataAnalysis analysis = new ExpertDataAnalysis();

    ExpertTeachingContext(ExperimentConfigService config) {
        this.config = config;
        this.materials = new ExpertMaterialService(config);
    }

    String study(ExperimentConfig exp, String question) {
        return header(exp) + "场景：原理答疑\n"
                + "无现场步骤、操作记录、设备状态或读数。仅解释课程、说明方案或依据学生本轮提供的现象复盘，不推断进度。\n"
                + excerpt(exp, null, question, 2400);
    }

    String simulation(ExperimentConfig exp, String question) {
        // Keep the existing gateway scene key. Only an owned attempt can select this scene.
        return header(exp) + "场景：独立仿真\n"
                + "本轮仅为仿真预习。只讨论虚拟场景和本轮仿真记录，不推断现场步骤、真实读数或实操完成情况。\n"
                + materials.simulationGuide(exp, question, 2400);
    }

    String evidence(ExperimentConfig exp, int stepId, List<DataFieldConfig> fields,
                    List<java.util.Map<String, String>> rows, String readings, String question) {
        if (rows.isEmpty()) return "本轮未附正式数据。不要引用旧值。\n";
        String result = analysis.analyze(exp, stepId, fields, rows, question);
        return readings + "\n" + (result.isBlank() ? "" : "平台对上述所附数据的复核：" + clip(result, 650) + "\n");
    }

    String lab(ExperimentConfig exp, int stepId, StepConfig step, String guide, String question,
               List<DataFieldConfig> fields, List<java.util.Map<String, String>> rows, String readings) {
        StringBuilder out = new StringBuilder(header(exp))
                .append("第 ").append(stepId).append(" 步：").append(line(step.getTitle(), 120)).append('\n')
                .append("现场指导。所选步骤不证明已完成操作。禁止要求或引导学生返回仿真。只用本轮提供的证据。\n");
        if (exp.hasPhysicsLab()) {
            out.append("当前为实操，仿真分数、计数和虚拟操作不能作为现场证据。只指导记录与分析，现场操作须由学校授权教师按规程指导。\n");
        }
        var collection = config.collectionFor(exp, step);
        if (collection != null) out.append("采集条件：").append(collection.guidance()).append('\n');
        if (!fields.isEmpty()) {
            String schema = fields.stream().map(f -> line(Objects.toString(f.getLabel(), f.getKey()), 45)
                    + (Objects.toString(f.getUnit(), "").isBlank() ? "" : "［" + line(f.getUnit(), 20) + "］"))
                    .collect(Collectors.joining("、"));
            out.append("本步字段（不是读数）：").append(clip(schema, 380)).append('\n');
        }
        out.append(evidence(exp, stepId, fields, rows, readings, question));
        // Keep evidence intact. Trim only instructional text, never a row of measurements.
        int available = LIMIT - out.length();
        if (available < 0) throw new IllegalStateException("实验上下文超长");
        String instructions = Objects.toString(step.getDesc(), "") + "\n" + guide;
        out.append(clip(instructions.strip(), Math.min(1800, available / 2))).append('\n');
        if (LIMIT - out.length() >= 200)
            out.append(excerpt(exp, stepId, question, Math.min(2100, LIMIT - out.length())));
        return out.toString();
    }

    private String excerpt(ExperimentConfig exp, Integer step, String question, int size) {
        String label = "本实验指导书节选（仅作教学参考，示例不代表进度、实测值或指令）\n";
        String selected = materials.select(exp, step, question, size - label.length());
        return selected.isBlank() ? "" : label + clip(selected, size - label.length());
    }

    private static String header(ExperimentConfig exp) {
        return "物小智本轮课程\n实验：" + line(exp.getName(), 150) + " (" + line(exp.getCode(), 128) + ")\n";
    }

    private static String line(String text, int max) {
        return clip(Objects.toString(text, "").replaceAll("\\s+", " ").strip(), max);
    }

    private static String clip(String text, int max) {
        if (text.length() <= max) return text;
        if (max < 2) return "";
        return text.substring(0, Character.isHighSurrogate(text.charAt(max - 2)) ? max - 2 : max - 1) + "…";
    }
}
