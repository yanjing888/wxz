package com.wuxiaozhi.dto.experiment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class ExperimentConfig {
    private String code;
    private String name;
    private String category;
    private String description;
    /** Editable experiment guide. Null retains the bundled teaching guide. */
    private String teachingContent;
    private Boolean enabled = true;
    private List<String> menuLabels;
    private List<DataFieldConfig> commonDataFields;
    private List<String> reportKnowledge;
    private List<String> reportPath;
    private String reportGuidePath;
    private Map<String, StepConfig> steps;
    /** Percentage of the final grade from classroom process assessment. */
    private Double processScoreWeight = 40.0;
    private DataCollectionConfig dataCollection;
    /** Dify 侧配置：知识库 ID 等 */
    private ExperimentDifyConfig dify;
    /** 虚拟仿真预习（可独立于实物实验开展） */
    private SimulationConfig simulation;

    public boolean hasPhysicsLab() {
        return simulation != null && "physics-lab".equals(simulation.getEngine());
    }

    public boolean simulationOnly() {
        return simulation != null && simulation.isStandalone();
    }
}
