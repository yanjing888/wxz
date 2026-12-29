package com.wuxiaozhi.dto.experiment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.util.List;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class StepConfig {
    /** Defaults preserve existing experiments: images required, table optional. */
    private Boolean imageRequired = true;
    private Boolean tableRequired = false;
    /** Whether the step contributes a teacher-assessed score. */
    private Boolean assessmentRequired;
    /** Only explicitly configured checkpoints wait for a teacher before advancing. */
    private Boolean assessmentBlocking;
    private Double assessmentMaxScore;
    private List<String> assessmentCriteria;
    private String title;
    private String desc;
    private String guidePath;
    /** data：表单采集纠错；vision：拍照纠错 */
    private String correctionMode;
    /** device 为历史模拟器，真实仪器照片由服务器采集配置决定。 */
    private String dataSource;
    /** dimension_measure | universal_tester | post_measure | reading_microscope | newton_analyzer */
    private String deviceType;
    private List<DataFieldConfig> dataFields;
    /** Derived for the experiment detail response only. Never trust client or stored flags. */
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private StepCollectionCapabilities collection;
    private TutorialConfig tut;
    private AssistMock assistMock;
}
