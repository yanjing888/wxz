package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.*;

class PhysicsLabScoringTest {
    private final PhysicsLabScoring scoring = new PhysicsLabScoring();

    private ObjectNode read(String sample) throws Exception {
        try (var stream = getClass().getResourceAsStream("/physics-lab/" + sample + ".json")) {
            return (ObjectNode) new ObjectMapper().readTree(stream);
        }
    }

    @Test
    void engineSamplesEarnFullCreditWithoutClientChecklist() throws Exception {
        for (String code : new String[]{"gamma", "relativity"}) {
            var sample = read(code + "-pass");
            sample.remove("checklist");
            sample.put("score", 0);
            var grade = scoring.evaluate(code, sample);
            assertThat(grade.score()).isEqualTo(100);
            assertThat(grade.passed()).isTrue();
            assertThat(grade.completedSteps()).isEqualTo(code.equals("gamma") ? 8 : 6);
            assertThat(PhysicsLabScoring.criteria(code)).extracting("label", "maxPoints")
                    .containsExactlyElementsOf(grade.rubric().stream()
                            .map(item -> tuple(item.label(), item.maxPoints())).toList());
        }
    }

    @Test
    void clientCannotSelfCertify() throws Exception {
        var draft = read("gamma-start");
        draft.set("checklist", read("gamma-pass").path("checklist"));
        draft.put("score", 100).put("passed", true);
        draft.withObject("/state").put("finished", true);
        var grade = scoring.evaluate("gamma", draft);
        assertThat(grade.score()).isZero();
        assertThat(grade.passed()).isFalse();
    }

    @Test
    void modifiedSpectrumAndMissingActionAreRejected() throws Exception {
        var sample = read("gamma-pass");
        sample.withArray("/state/records/0/counts").set(158, sample.numberNode(0));
        assertThatThrownBy(() -> scoring.evaluate("gamma", sample)).isInstanceOf(ResponseStatusException.class);
        var rel = read("relativity-pass");
        rel.withArray("/state/events").removeAll();
        assertThatThrownBy(() -> scoring.evaluate("relativity", rel)).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void reviewAndDiscussionRemainAvailableButEndLocksMeasurementCountAndDuration() throws Exception {
        for (String code : List.of("gamma", "relativity")) {
            var result = read(code + "-pass");
            var events = result.withArray("/state/events");
            var end = (ObjectNode) events.get(events.size() - 1);
            events.addObject().put("action", "view-analysis").put("time", "2026-12-14T08:00:10Z");
            events.addObject().put("action", "set").put("key", "discussion").put("value", "追加讨论")
                    .put("time", "2026-12-14T08:00:11Z");
            result.withObject("/state").put("discussion", "追加讨论");
            assertThat(scoring.evaluate(code, result).passed()).isTrue();
            end.put("seconds", 600);
            assertThatThrownBy(() -> scoring.evaluate(code, result)).isInstanceOf(ResponseStatusException.class);
            end.put("seconds", 500).put("records", 0);
            assertThatThrownBy(() -> scoring.evaluate(code, result)).isInstanceOf(ResponseStatusException.class);
            // Even a matching total cannot hide a measurement made after the end event.
            end.put("records", result.at("/state/records").size());
            for (int i = 0; i < events.size(); i++) {
                if ("record".equals(events.get(i).path("action").asText())) {
                    events.add(events.remove(i));
                    break;
                }
            }
            assertThatThrownBy(() -> scoring.evaluate(code, result)).isInstanceOf(ResponseStatusException.class);
        }
    }

    @Test
    void momentumCorrectionsAndEquivalentFieldAreVerifiedIndependently() throws Exception {
        var result = read("relativity-pass");
        for (String key : List.of("pc", "e0", "em", "es", "dEm")) {
            var altered = result.deepCopy();
            ((ObjectNode) altered.at("/state/records/1")).put(key, 1.0);
            assertThatThrownBy(() -> scoring.evaluate("relativity", altered)).isInstanceOf(ResponseStatusException.class);
        }
        var samples = result.withArray("/state/records/1/config/fieldSamples");
        samples.removeAll();
        samples.addArray().add(Math.PI).add(.079);
        samples.addArray().add(0).add(.079);
        assertThatThrownBy(() -> scoring.evaluate("relativity", result)).isInstanceOf(ResponseStatusException.class);
        samples.addArray().add(Math.PI / 2).add(.079);
        assertThat(scoring.evaluate("relativity", result).passed()).isTrue();
        samples.addArray().add(Math.PI / 2).add(.079);
        assertThatThrownBy(() -> scoring.evaluate("relativity", result)).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void formulaAllowsItsEndpointsButTablesMustNeverExtrapolate() throws Exception {
        var row = (ObjectNode) read("relativity-pass").at("/state/records/0");
        row.put("correction", "formula");
        row.withObject("/config").put("correction", "formula");
        for (double ek : List.of(.2, 1.95)) {
            double e0 = .1165 + .9519 * ek + .018 * ek * ek;
            double em = .0229 + .9746 * e0 + .0096 * e0 * e0;
            double es = .0229 + .9746 * em + .0096 * em * em;
            double dE0 = (.9519 + .036 * ek) * row.get("dEk").asDouble();
            double dEm = (.9746 + .0192 * e0) * dE0;
            double dEs = (.9746 + .0192 * em) * dEm;
            row.put("ek", ek).put("e0", e0).put("em", em).put("es", es)
                    .put("dE0", dE0).put("dEm", dEm).put("dEs", dEs);
            assertThat(RelativityAnalysis.consistent(row)).isTrue();
        }
        row.put("correction", "table");
        row.withObject("/config").put("correction", "table");
        assertThat(RelativityAnalysis.consistent(row)).isFalse();
    }

    @Test
    void fitRequiresDistinctMomentaAndSuccessfulAnalysis() throws Exception {
        var result = read("relativity-pass");
        assertThat(RelativityAnalysis.canFit(List.of(1., 2., 3., 1., 2., 3., 1.), result.get("analysis"))).isFalse();
        result.putNull("analysis");
        var grade = scoring.evaluate("relativity", result);
        assertThat(grade.passed()).isFalse();
        assertThat(grade.completedSteps()).isEqualTo(5);
    }

    @Test
    void aLowSingleChannelPeakCostsFivePointsWithoutBlockingCompletion() throws Exception {
        var result = read("relativity-pass");
        var row = (ObjectNode) result.at("/state/records/0");
        // Symmetric spectrum and values calculated by Lab.record() for the fixture calibration.
        row.put("time", 100).put("ch", 112).put("ek", .4590071548203205).put("e0", .5540071548203205)
                .put("em", .5645845815982707).put("es", .5748025812526985)
                .put("dE0", .002199827535772855).put("dEm", .00212507611465436).put("dEs", .0020528647903699884);
        row.putArray("roi").add(95).add(129);
        for (int peak : List.of(1999, 2000)) {
            var counts = row.putArray("counts");
            for (int i = 0; i < 512; i++) counts.add(switch (Math.abs(i - 112)) {
                case 0 -> peak;
                case 1 -> 1000;
                case 2 -> 500;
                default -> 0;
            });
            row.putObject("analysis").put("peak", 112).put("centroid", 112).put("fwhm", 5).put("peakCount", peak)
                    .put("gross", 3000 + peak).put("net", 3000 + peak).put("rate", (3000 + peak) / 100.);
            var grade = scoring.evaluate("relativity", result);
            assertThat(grade.passed()).isTrue();
            assertThat(grade.score()).isEqualTo(peak < 2000 ? 95 : 100);
            row.withObject("/analysis").put("peakCount", 4000);
            assertThatThrownBy(() -> scoring.evaluate("relativity", result)).isInstanceOf(ResponseStatusException.class);
        }
    }
}
