package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.controller.ExperimentController;
import com.wuxiaozhi.dto.experiment.DataFieldConfig;
import com.wuxiaozhi.dto.experiment.StepConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class ExperimentCollectionPolicyTest {
    private final AppProperties properties = new AppProperties();
    private final ObjectMapper json = new ObjectMapper();
    private final ExperimentConfigService catalog = new ExperimentConfigService(json, properties);

    @BeforeEach void load() throws IOException {
        properties.getAcquisition().getExperiments().put("newton_rings", "microscope");
        catalog.loadAll();
    }

    @Test void matchesPublishedStepFormsWithoutPromisingAnyAutomaticReadings() {
        var startAtThree = Set.of("air_wedge_thickness", "microscope_length_measurement",
                "equal_thickness_laser_wavelength", "spectrometer", "oscilloscope_usage");
        var photos = new ArrayList<String>();
        var scales = new ArrayList<String>();
        var simulations = new ArrayList<String>();
        var published = catalog.listAll();
        assertThat(published).hasSize(47);
        for (var experiment : published) {
            String code = experiment.getCode();
            var manual = new ArrayList<String>();
            experiment.getSteps().forEach((id, step) -> {
                var capability = catalog.collectionFor(experiment, step);
                if (capability.manualEntry()) manual.add(id);
                if (capability.ccdCapture()) photos.add(code + "/" + id);
                if (capability.scaleReading()) scales.add(code + "/" + id);
                if (capability.simulationOnly()) simulations.add(code);
                assertThat(capability.simulatedDevice()).as(code + "/" + id).isFalse();
                if (!experiment.simulationOnly()) assertThat(capability.guidance()).contains("无法自动读取");
            });
            if (experiment.simulationOnly()) assertThat(manual).as(code).isEmpty();
            else assertThat(manual).as(code).containsExactlyElementsOf(
                    startAtThree.contains(code) ? List.of("3", "4") : List.of("2", "3", "4"));
        }
        assertThat(photos).containsExactly("newton_rings/2", "newton_rings/3", "newton_rings/4");
        assertThat(scales).containsExactly("newton_rings/2");
        assertThat(simulations).isEmpty();
    }

    @Test void routesByExplicitConfigurationAndRejectsDisabledOrInvalidDevices() {
        var exp = catalog.getByCode("air_wedge_thickness");
        var step = exp.getSteps().get("3");
        var cfg = properties.getAcquisition();
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        cfg.getExperiments().put(exp.getCode(), "another-camera");
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        var camera = new AppProperties.AcquisitionDevice();
        cfg.getDevices().put("another-camera", camera);
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isTrue();
        assertThat(catalog.collectionFor(exp, step).guidance()).contains("确认发送", "明确授权", "连接状态未知");
        cfg.setEnabled(false);
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        cfg.setEnabled(true);
        camera.setEnabled(false);
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        camera.setEnabled(true);
        camera.setDeviceId("wrong/id");
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        camera.setDeviceId("new-camera-01");
        camera.setCapturePath("//wrong-path");
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        camera.setCapturePath("/valid");
        camera.setBaseUrl("not a URL");
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        assertThat(catalog.collectionFor(exp, step).manualEntry()).isTrue();
    }

    @Test void newConfigurationsUseEditableFieldsAndNeverTreatSimulationAsHardware() {
        var exp = catalog.getByCode("newton_rings");
        var step = new StepConfig();
        step.setCorrectionMode("data");
        assertThat(catalog.collectionFor(exp, step).manualEntry()).isFalse();
        var field = new DataFieldConfig();
        field.setKey("raw");
        field.setScaleReading(true);
        var duplicate = new DataFieldConfig();
        duplicate.setKey("raw");
        var blank = new DataFieldConfig();
        blank.setKey("  ");
        exp.setCommonDataFields(Arrays.asList(null, blank, field, duplicate));
        assertThat(ExperimentCollectionPolicy.fields(exp, step)).containsExactly(field);
        assertThat(catalog.collectionFor(exp, step).scaleReading()).isTrue();
        field.setReadOnly(true);
        assertThat(catalog.collectionFor(exp, step).manualEntry()).isFalse();
        assertThat(catalog.collectionFor(exp, step).scaleReading()).isFalse();
        step.setDataFields(List.of(duplicate));
        assertThat(ExperimentCollectionPolicy.fields(exp, step)).containsExactly(duplicate);
        duplicate.setComputed("abs(right - left)");
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        duplicate.setComputed(null);
        step.setDataSource("device");
        var demo = catalog.collectionFor(exp, step);
        assertThat(demo.simulatedDevice()).isTrue();
        assertThat(demo.ccdCapture() || demo.manualEntry()).isFalse();
        assertThat(demo.guidance()).contains("模拟值");
        step.setDataSource("image");
        exp.getDataCollection().setEnabled(false);
        assertThat(catalog.collectionFor(exp, step).ccdCapture()).isFalse();
        assertThat(catalog.collectionFor(exp, step).manualEntry()).isFalse();
        assertThat(catalog.collectionFor(exp, null).ccdCapture()).isFalse();
        exp.getDataCollection().setEnabled(true);
        exp.setSimulation(catalog.getByCode("gamma").getSimulation());
        assertThat(catalog.collectionFor(exp, step).simulationOnly()).isFalse();
        // Legacy flag retained solely for configurations outside the bundled catalog.
        exp.getSimulation().setStandalone(true);
        var standalone = catalog.collectionFor(exp, step);
        assertThat(standalone.simulationOnly()).isTrue();
        assertThat(standalone.manualEntry() || standalone.ccdCapture()).isFalse();
    }

    @Test void detailOnlyExposesDerivedFlagsAndNeverAcceptsThemFromConfigurationJson() throws IOException {
        properties.getAcquisition().getDevices().get("microscope").setApiToken("test-secret-value");
        var detail = new ExperimentController(catalog, null).get("newton_rings", null);
        var step = detail.getSteps().get("3");
        var encoded = json.writeValueAsString(step);
        assertThat(encoded).contains("\"ccdCapture\":true", "\"manualEntry\":true")
                .doesNotContain("test-secret-value", "127.0.0.1", "microscope-01");
        assertThat(json.readValue(encoded, StepConfig.class).getCollection()).isNull();
        assertThat(catalog.getByCode("newton_rings").getSteps().get("3").getCollection()).isNull();
    }
}
