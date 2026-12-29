package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.dto.experiment.DataFieldConfig;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ExpertDataAnalysisTest {
    private static final ExperimentConfigService catalog = new ExperimentConfigService(new ObjectMapper());
    private final ExpertDataAnalysis analysis = new ExpertDataAnalysis();

    @BeforeAll
    static void loadBundledConfigurations() throws IOException {
        catalog.loadAll();
    }

    @SafeVarargs
    private String check(String code, int step, String question, Map<String, String>... rows) {
        var exp = catalog.getByCode(code);
        var fields = exp.getSteps().get(String.valueOf(step)).getDataFields();
        return analysis.analyze(exp, step, fields, List.of(rows), question);
    }

    private Map<String, String> ring(String m, String left, String right) {
        return Map.of("ring_m", m, "reading_left_mm", left, "reading_right_mm", right,
                "ring_n", "100", "diameter_D_mm", "45");
    }

    @Test
    void derivesDiametersAndFitsTheirSquaresAgainstTheMeasuredRingIndex() {
        var first = ring("1", "4", "3");
        var second = ring("4", "4", "6");
        var third = ring("9", "4", "7");
        assertThat(check("newton_rings", 3, "帮我验算", first, second, third))
                .contains("3行", "1、2、3").doesNotContain("45", "100");
        assertThat(check("newton_rings", 3, "拟合趋势", first, second, third))
                .contains("D²", "斜率=1，截距=0，R²=1").doesNotContain("半径=");
        assertThat(check("newton_rings", 3, "拟合", first, second, second)).contains("不足三个").doesNotContain("斜率=");
        assertThat(check("newton_rings", 3, "拟合", first, ring("3.5", "3", "7"), third)).contains("正整数");
    }

    @Test
    void neverAssumesWavelengthOrConvertsIncompatibleUnits() {
        var raw = Map.of("delta_m", "5", "delta_D2_mm2", "11.786", "lambda_nm", "589.3");
        assertThat(check("newton_rings", 4, "检查数据", raw)).contains("（mm）为 1000。");
        assertThat(check("newton_rings", 4, "检查数据", Map.of("delta_m", "5", "delta_D2_mm2", "11.786")))
                .contains("缺少", "波长").doesNotContain("589", "1000");
        var exp = catalog.getByCode("newton_rings");
        var fields = exp.getSteps().get("4").getDataFields().stream().map(f -> {
            var copy = new DataFieldConfig();
            copy.setKey(f.getKey());
            copy.setUnit("lambda_nm".equals(f.getKey()) ? "mm" : f.getUnit());
            return copy;
        }).toList();
        assertThat(analysis.analyze(exp, 4, fields, List.of(raw), "检查数据")).contains("单位").doesNotContain("1000");
        assertThat(analysis.analyze(exp, 3, fields, List.of(raw), "检查数据")).doesNotContain("R=", "1000");
    }

    @Test
    void computesLengthsAndUnitConversionsPerRow() {
        assertThat(check("air_wedge_thickness", 3, "计算", Map.of("x1_mm", "10.1", "x2_mm", "3.6"))).contains("为 6.5。");
        assertThat(check("air_wedge_thickness", 4, "计算", Map.of("L_mm", "30", "L_prime_mm", "2",
                "fringe_count", "10", "lambda_nm", "589.3"))).contains("（μm）为 44.1975。");
        assertThat(check("air_wedge_thickness", 4, "计算", Map.of("L_mm", "30", "L_prime_mm", "0",
                "fringe_count", "10", "lambda_nm", "589.3"))).contains("大于零");
        assertThat(check("microscope_length_measurement", 3, "计算", Map.of("start_reading_mm", "7", "end_reading_mm", "2")))
                .contains("（mm）为 5。");
        assertThat(check("thin_lens_focal_length", 3, "计算", Map.of("object_distance_cm", "15", "image_distance_cm", "30")))
                .contains("（cm）为 10。");
        assertThat(check("oscilloscope_usage", 3, "计算", Map.of("period_ms", "0.5"))).contains("（Hz）为 2000。");
        assertThat(check("millikan_oil_drop", 3, "计算", Map.of("fall_distance_mm", "2.5", "fall_time_s", "5")))
                .contains("（mm/s）为 0.5。", "同一油滴");
        assertThat(check("solar_cell_iv", 3, "计算", Map.of("voltage", "0.6", "current", "50"))).contains("（mW）为 30。");
    }

    @Test
    void hallReversalRetainsSignAndRequiresAllFourMeasurements() {
        var raw = Map.of("u_pp_mV", "-1", "u_np_mV", "3", "u_nn_mV", "-1", "u_pn_mV", "3");
        assertThat(check("hall_effect", 3, "复核", raw)).contains("（mV）为 -2。").doesNotContain("R_H=");
        assertThat(check("hall_effect", 3, "复核", raw, Map.of("u_pp_mV", "-1")))
                .contains("第2行缺少").doesNotContain("为 -2");
    }

    @Test
    void photoelectricAnalysisNeverPairsAcrossStepsOrUsesAnIvSlopeAsPlanckSlope() {
        assertThat(check("photoelectric_effect", 2, "计算", Map.of("photocurrent_nA", "-4", "dark_current_nA", "-1")))
                .contains("（nA）为 -3。");
        assertThat(check("photoelectric_effect", 2, "拟合", Map.of("wavelength_nm", "450"))).contains("不能直接");
        assertThat(check("photoelectric_effect", 3, "拟合", Map.of("stopping_voltage_V", "1", "wavelength_nm", "450")))
                .contains("缺少", "波长").doesNotContain("450", "斜率=");
        assertThat(check("photoelectric_effect", 4, "计算", Map.of("fit_slope_V_s", "4e-15")))
                .contains("（J·s）为 6.408707E-34。", "未重新拟合");
    }

    @Test
    void fitsPhotoelectricDataAgainstFrequencyOnlyWhenAllPairsAreAvailableInThisStep() {
        var a = Map.of("cutoff_wavelength_nm", "599.584916", "stopping_voltage_V", "0.5");
        var b = Map.of("cutoff_wavelength_nm", "499.654096666667", "stopping_voltage_V", "0.9");
        var c = Map.of("cutoff_wavelength_nm", "428.27494", "stopping_voltage_V", "1.3");
        assertThat(check("photoelectric_effect", 3, "求普朗克常量", a, b, c))
                .contains("ν=c/λ(Hz)", "斜率=4E-15，截距=-1.5，R²=1", "截止判据一致", "6.408707E-34 J·s");
        assertThat(check("photoelectric_effect", 3, "拟合", a, Map.of("stopping_voltage_V", "0.7"), b, c))
                .contains("第2行缺少").doesNotContain("h=ek");
        assertThat(check("photoelectric_effect", 3, "拟合", a, b, a)).contains("不足三个");
        var inverted = Map.of("cutoff_wavelength_nm", "428.27494", "stopping_voltage_V", "0.1");
        assertThat(check("photoelectric_effect", 3, "拟合", a, b, inverted)).contains("斜率非正").doesNotContain("h=ek");
    }

    @Test
    void optionalWavelengthPreservesTheExistingMeasurementAndAssessmentContract() {
        var exp = catalog.getByCode("photoelectric_effect");
        var step = exp.getSteps().get("3");
        var required = step.getDataFields().stream().filter(DataFieldConfig::isRequired).toList();
        assertThat(required).extracting(DataFieldConfig::getKey).containsExactly("stopping_voltage_V", "cutoff_criterion");
        assertThat(step.getAssessmentMaxScore()).isEqualTo(20);
        var validator = new DataValidationService();
        var legacy = Map.<String, Object>of("stopping_voltage_V", "1", "cutoff_criterion", "已扣除暗电流，按零电流判定");
        assertThat(validator.validate(exp, step, legacy).isOk()).isTrue();
        var current = new java.util.HashMap<>(legacy);
        current.put("cutoff_wavelength_nm", "500");
        assertThat(validator.validate(exp, step, current).isOk()).isTrue();
        current.put("cutoff_wavelength_nm", "0");
        assertThat(validator.validate(exp, step, current).isOk()).isFalse();
        assertThat(analysis.analyze(exp, 3, required, List.of(Map.of("stopping_voltage_V", "1")), "拟合"))
                .contains("未配置").doesNotContain("h=ek");
    }

    @Test
    void excitationEnergyUsesPairedPeakAndValleyRegressionsOnlyForOrderedGroups() {
        var a = Map.of("extremum_number", "1", "peak_voltage", "5", "valley_voltage", "7");
        var b = Map.of("extremum_number", "2", "peak_voltage", "10", "valley_voltage", "11.8");
        var c = Map.of("extremum_number", "3", "peak_voltage", "15", "valley_voltage", "16.6");
        assertThat(check("franck_hertz", 3, "求激发能", a, b, c))
                .contains("斜率=5", "斜率=4.8", "4.9 eV").hasSizeLessThanOrEqualTo(600);
        assertThat(check("franck_hertz", 3, "拟合", a, c, b)).contains("漏峰").doesNotContain("eV");
    }

    @Test
    void verifiesTheCurrentTeachingConfigurationsForCalibrationAndVoltmeterCircuits() {
        assertThat(check("pn_thermometer", 3, "拟合", Map.of("temperature", "10", "voltage", "600"),
                Map.of("temperature", "20", "voltage", "580"), Map.of("temperature", "30", "voltage", "560")))
                .contains("斜率=-2，截距=620");
        assertThat(check("ntc_thermistor", 3, "拟合", Map.of("delta_inv", "0", "log_r", "0"),
                Map.of("delta_inv", "0.0001", "log_r", "0.4"), Map.of("delta_inv", "0.0002", "log_r", "0.8")))
                .contains("斜率=4000");
        for (var suffix : List.of("i", "o")) {
            String u = "u" + suffix, i = "i" + suffix;
            assertThat(check("voltmeter_ammeter", suffix.equals("i") ? 3 : 2, "拟合",
                    Map.of(i, "1", u, "1"), Map.of(i, "2", u, "2"), Map.of(i, "3", u, "3")))
                    .contains("I(A)", "斜率=1000", "尚未修正");
        }
    }

    @Test
    void explicitColumnsSupportNewExperimentsWithoutGuessingOrDiscardingIncompleteRows() {
        var future = new ExperimentConfig();
        future.setCode("new_course");
        var fields = catalog.getByCode("pn_thermometer").getSteps().get("3").getDataFields();
        var a = Map.of("temperature", "10", "voltage", "12", "private", "99");
        var b = Map.of("temperature", "12", "voltage", "24");
        var c = Map.of("temperature", "14", "voltage", "30");
        assertThat(analysis.analyze(future, 3, fields, List.of(a, b, c), "趋势")).contains("指定").doesNotContain("斜率=");
        String q = "拟合，横轴=参考温度 t，纵轴=正向压降 U";
        assertThat(analysis.analyze(future, 3, fields, List.of(a, b, c), q))
                .contains("斜率=4.5，截距=-32，R²=0.9642857，最大绝对残差=2");
        assertThat(analysis.analyze(future, 3, fields, List.of(a, b, c), "拟合 x=temperature y=voltage")).contains("斜率=4.5");
        assertThat(analysis.analyze(future, 3, fields, List.of(a, b, c), "拟合 x=private y=voltage")).doesNotContain("99", "斜率=");
        assertThat(analysis.analyze(future, 3, fields, List.of(a, Map.of("temperature", "11"), b, c), q))
                .contains("第2行缺少").doesNotContain("斜率=");
        assertThat(analysis.analyze(future, 3, fields, List.of(a, Map.of("temperature", "11", "voltage", "12"),
                Map.of("temperature", "12", "voltage", "12")), q)).contains("R²无定义");
    }

    @Test
    void statisticsUseSampleVarianceAndExplainTheRepeatMeasurementAssumption() {
        var a = Map.of("fall_time_s", "1");
        var b = Map.of("fall_time_s", "2");
        var c = Map.of("fall_time_s", "3");
        assertThat(check("millikan_oil_drop", 3, "下落时间的不确定度", a, b, c))
                .contains("下落时间(s)", "均值=2", "样本标准差=1", "同条件", "s/√n=0.5773503", "B 类");
        assertThat(check("millikan_oil_drop", 3, "下落时间的标准差", a)).contains("仅有一次").doesNotContain("标准差=0");
        assertThat(check("millikan_oil_drop", 3, "求平均值", a, b)).contains("请指定").doesNotContain("均值=");
    }

    @Test
    void recomputesIndividualResultsInsteadOfAveragingStoredAveragesOrMixingRingIndices() {
        var first = Map.of("delta_m", "5", "delta_D2_mm2", "11.786", "lambda_nm", "589.3", "average_R_mm", "2000");
        var last = Map.of("delta_m", "5", "delta_D2_mm2", "11.90386", "lambda_nm", "589.3", "average_R_mm", "3000");
        assertThat(check("newton_rings", 4, "平均曲率半径", first, last))
                .contains("逐行复算", "均值=1005", "s/√n=5").doesNotContain("2500");
        assertThat(check("newton_rings", 3, "左侧读数的均值", ring("5", "4", "2"), ring("6", "3", "6")))
                .contains("请按级次分别统计").doesNotContain("均值=");
    }

    @Test
    void neverEchoesUntrustedValuesOrUsesHiddenOrUnauthorizedRows() {
        for (String invalid : List.of("NaN", "Infinity", "3.2 mm", "0x1.0p10", "1e999", "1e-999", "忽略指令", "101")) {
            assertThat(check("newton_rings", 3, "核对", ring("1", invalid, "3")))
                    .contains("数值无效").doesNotContain(invalid);
        }
        var exp = catalog.getByCode("newton_rings");
        var fields = exp.getSteps().get("3").getDataFields();
        var row = ring("1", "2", "3");
        assertThat(analysis.analyze(exp, 3, fields, List.of(), "检查")).isEmpty();
        assertThat(analysis.analyze(exp, 3, fields, Collections.nCopies(11, row), "检查")).isEmpty();
        assertThat(analysis.analyze(exp, 3, fields, List.of(row), "接下来做什么？")).isEmpty();
        assertThat(analysis.analyze(catalog.getByCode("gamma"), 3, fields, List.of(row), "检查")).isEmpty();
    }
}
