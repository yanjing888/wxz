package com.wuxiaozhi.service;

import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.dto.experiment.DataFieldConfig;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import com.wuxiaozhi.dto.experiment.StepCollectionCapabilities;
import com.wuxiaozhi.dto.experiment.StepConfig;

import java.util.LinkedHashMap;
import java.util.List;

/** Shared by the workbench, tutor context and capture endpoint. No I/O, including device probes. */
public final class ExperimentCollectionPolicy {
    private ExperimentCollectionPolicy() {}

    /** Step fields replace the common set. Keep the first definition of each key in display order. */
    public static List<DataFieldConfig> fields(ExperimentConfig exp, StepConfig step) {
        if (exp == null || step == null) return List.of();
        var source = step.getDataFields();
        if (source == null || source.isEmpty()) source = exp.getCommonDataFields();
        if (source == null || source.isEmpty()) return List.of();
        var byKey = new LinkedHashMap<String, DataFieldConfig>();
        for (var field : source) {
            if (field == null || field.getKey() == null || field.getKey().isBlank()) continue;
            byKey.putIfAbsent(field.getKey(), field);
        }
        return List.copyOf(byKey.values());
    }

    public static StepCollectionCapabilities describe(ExperimentConfig exp, StepConfig step,
                                                      AppProperties.Acquisition config) {
        boolean standalone = exp != null && exp.simulationOnly();
        if (standalone || step == null || exp == null || exp.getDataCollection() == null
                || !exp.getDataCollection().isEnabled()) {
            return new StepCollectionCapabilities(false, false, false, false, standalone);
        }
        if ("device".equalsIgnoreCase(step.getDataSource())) {
            return new StepCollectionCapabilities(false, false, false, true, false);
        }
        var writable = fields(exp, step).stream()
                .filter(field -> !field.isReadOnly() && (field.getComputed() == null || field.getComputed().isBlank()))
                .toList();
        boolean manual = !writable.isEmpty();
        boolean scale = writable.stream().anyMatch(DataFieldConfig::isScaleReading);
        boolean ccd = manual && !Boolean.FALSE.equals(exp.getEnabled())
                && AcquisitionClient.configuredFor(config, exp.getCode());
        return new StepCollectionCapabilities(manual, scale, ccd, false, false);
    }
}
