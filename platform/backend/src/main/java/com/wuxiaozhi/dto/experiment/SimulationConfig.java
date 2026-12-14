package com.wuxiaozhi.dto.experiment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Data;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class SimulationConfig {
    /** 静态仿真页面路径，如 /newton-rings-simulation/index.html */
    private String url;
    /** 是否配置仿真任务，不限制进入实物实验台 */
    private Boolean required = false;
    /** 独立仿真通过后结束任务，不进入实物实验台和报告流程。 */
    private boolean standalone;
    private String title;
    /** Teaching stages are independent of the one simulation task and its scored criteria. */
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    private java.util.List<GuideStep> guideSteps;
    public record GuideStep(String title, String instruction, String record) {}

    /** Read-only breakdown for the teacher catalog, derived from the scoring rules. */
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    private java.util.List<Criterion> rubric;

    public record Criterion(String label, int maxPoints, String qualityLabel, int qualityPoints) {}
}
