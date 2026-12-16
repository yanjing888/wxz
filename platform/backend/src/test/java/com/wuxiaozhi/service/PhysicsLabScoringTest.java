package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
    void relativityUsesMonitoringInsteadOfDiscussion() throws Exception {
        var sample = read("relativity-pass");
        sample.withObject("/state").remove("discussion");
        var grade = scoring.evaluate("relativity", sample);
        assertThat(grade.passed()).isTrue();
        assertThat(grade.rubric()).extracting("label", "maxPoints").contains(tuple("防护、取源与剂量登记", 5));
        sample.withObject("/state").put("pump", true);
        assertThat(scoring.evaluate("relativity", sample).passed()).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"gamma", "relativity"})
    void entryRequiresTenSecondsAndAcceptsOlderFifteenSecondAttempts(String code) throws Exception {
        var sample = read(code + "-pass");
        var ack = sample.withObject("/state/entryAcknowledgement");
        var event = (ObjectNode) sample.withArray("/state/events").get(indexOf(sample, "entry-rules-acknowledged"));
        for (int seconds : List.of(10, 15)) {
            ack.put("minimumReadSeconds", seconds);
            event.put("minimumReadSeconds", seconds);
            assertThat(scoring.evaluate(code, sample).passed()).isTrue();
        }
        ack.put("minimumReadSeconds", 10);
        assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        ack.put("minimumReadSeconds", 9);
        event.put("minimumReadSeconds", 9);
        assertThatThrownBy(() -> scoring.evaluate(code, sample)).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void preparationAcceptsBenchWorkAndBackgroundBeforeDressingButRequiresMeterAndPpeBeforeOpening() throws Exception {
        for (var code : List.of("gamma", "relativity")) {
            var sample = read(code + "-pass");
            var events = sample.withArray("/state/events");
            var meter = events.remove(indexOf(sample, "dose-start"));
            events.insert(1, meter);
            var time = meter.get("time").asText();
            events.insertObject(2).put("time", time).put("action", "set").put("key", "source").put("value", "BG");
            events.insertObject(3).put("time", time).put("action", "start").put("source", "BG").put("sourceOpen", false);
            events.insertObject(4).put("time", time).put("action", "set").put("key", "source").put("value", "CS");
            assertThat(scoring.evaluate(code, sample).passed()).isTrue();
            ((ObjectNode) events.get(3)).put("source", "CS");
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            ((ObjectNode) events.get(3)).put("source", "BG");
            events.remove(1);
            events.insert(indexOf(sample, "take-cs"), meter);
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        }
    }

    @Test
    void switchingMeterOffPreservesProgressAndAllowsBackgroundBeforePoweringOnAgain() throws Exception {
        for (String code : List.of("gamma", "relativity")) {
            var sample = read(code + "-pass");
            var dose = sample.withObject("/state/dose");
            var events = sample.withArray("/state/events");
            dose.remove("powered"); // Older snapshots predate the meter power flag.
            assertThat(scoring.evaluate(code, sample).passed()).isTrue();
            insertBefore(sample, "cabinet-open", "dose-off");
            insertBefore(sample, "cabinet-open", "set").put("key", "source").put("value", "BG");
            insertBefore(sample, "cabinet-open", "start").put("source", "BG").put("sourceOpen", false);
            insertBefore(sample, "cabinet-open", "set").put("key", "source").put("value", "CS");
            insertBefore(sample, "cabinet-open", "dose-on");
            insertBefore(sample, "place-source", "dose-off");
            insertBefore(sample, "place-source", "dose-on");
            dose.put("powered", true);
            assertThat(scoring.evaluate(code, sample).passed()).isTrue();
            insertBefore(sample, "session-ended", "dose-off");
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            dose.remove("powered");
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            dose.put("powered", false);
            assertThat(scoring.evaluate(code, sample).score()).isEqualTo(100);
            events.remove(indexOf(sample, "dose-on"));
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        }
    }

    @Test
    void invalidMeterTransitionsCannotBeHiddenBySwitchingBackOn() throws Exception {
        for (String code : List.of("gamma", "relativity")) {
            for (String before : List.of("dose-start", "take-cs", "cabinet-close", "start", "remove-source")) {
                var sample = read(code + "-pass");
                insertBefore(sample, before, "dose-off");
                insertBefore(sample, before, "dose-on");
                assertThat(scoring.evaluate(code, sample).passed()).as("%s before %s", code, before).isFalse();
            }
            var sample = read(code + "-pass");
            insertBefore(sample, "place-source", "dose-off");
            insertBefore(sample, "start", "dose-on");
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            sample = read(code + "-pass");
            insertBefore(sample, "cabinet-open", "dose-off");
            var events = sample.withArray("/state/events");
            events.insert(indexOf(sample, "cabinet-open"), events.get(indexOf(sample, "dose-start")));
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"gamma", "relativity"})
    void meterPowerAndFinalReadingAreIndependent(String code) throws Exception {
        var sample = read(code + "-pass");
        var dose = sample.withObject("/state/dose");
        insertBefore(sample, "dose-record", "dose-off");
        dose.put("powered", false);
        assertThat(scoring.evaluate(code, sample).passed()).isTrue();
        insertBefore(sample, "session-ended", "dose-on");
        dose.put("powered", true);
        assertThat(scoring.evaluate(code, sample).passed()).isTrue();
        var events = sample.withArray("/state/events");
        var off = events.remove(indexOf(sample, "dose-off"));
        events.insert(indexOf(sample, "dose-read"), off);
        assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        events.remove(indexOf(sample, "dose-off"));
        events.insert(indexOf(sample, "dose-on"), off);
        insertBefore(sample, "dose-on", "dose-resume");
        events.insert(indexOf(sample, "session-ended"), events.get(indexOf(sample, "dose-read")));
        events.insert(indexOf(sample, "session-ended"), events.get(indexOf(sample, "dose-record")));
        assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        events.remove(indexOf(sample, "dose-resume"));
        events.insertObject(indexOf(sample, "dose-on") + 1).put("action", "dose-resume").put("time", off.path("time").asText());
        assertThat(scoring.evaluate(code, sample).passed()).isTrue();
    }

    private ObjectNode insertBefore(ObjectNode sample, String before, String action) {
        var events = sample.withArray("/state/events");
        int index = indexOf(sample, before);
        String time = events.get(index).get("time").asText();
        return events.insertObject(index).put("action", action).put("time", time);
    }

    @Test
    void gammaAndRelativityRequireEventEvidenceForAllPreparationItems() throws Exception {
        for (var code : List.of("gamma", "relativity")) checkPreparationEvidence(code);
    }

    private void checkPreparationEvidence(String code) throws Exception {
        var sample = read(code + "-pass");
        for (String item : List.of("suit", "visor", "gloves")) {
            var altered = sample.deepCopy();
            altered.withObject("/state/ppe").put(item, false);
            assertThat(scoring.evaluate(code, altered).passed()).isFalse();
        }
        for (String action : List.of("wear-suit", "wear-visor", "wear-gloves", "dose-start",
                "cabinet-open", "take-cs", "cabinet-close", "place-source", "remove-source")) {
            var missing = sample.deepCopy();
            missing.withArray("/state/events").remove(indexOf(missing, action));
            var grade = scoring.evaluate(code, missing);
            assertThat(grade.passed()).isFalse();
            assertThat(grade.score()).isEqualTo("gamma".equals(code) ? 90 : 95);
        }
        var events = sample.withArray("/state/events");
        var gloves = events.remove(indexOf(sample, "wear-gloves"));
        events.insert(indexOf(sample, "take-cs"), gloves);
        assertThat(scoring.evaluate(code, sample).passed()).isFalse();
    }

    @Test
    void preparationCreditSurvivesChangingAndTakingOffEquipmentButNotMeasuringWithoutIt() throws Exception {
        for (String code : List.of("gamma", "relativity")) {
            for (String item : List.of("suit", "visor", "gloves")) {
                var sample = read(code + "-pass");
                var events = sample.withArray("/state/events");
                var wear = events.get(indexOf(sample, "wear-" + item));
                String time = wear.path("time").asText();
                var removed = events.insertObject(indexOf(sample, "place-source"))
                        .put("time", time).put("action", "remove-" + item);
                assertThat(scoring.evaluate(code, sample).passed()).isFalse();
                events.insert(indexOf(sample, "place-source"), wear);
                assertThat(scoring.evaluate(code, sample).passed()).isTrue();
                events.insert(indexOf(sample, "session-ended"), removed);
                sample.withObject("/state/ppe").put(item, false);
                if ("gloves".equals(item)) sample.withObject("/state").put("gloves", false);
                assertThat(scoring.evaluate(code, sample).passed()).isTrue();
                // Removing and replacing clothing with a source in place is invalid even if the final state matches.
                events.insert(indexOf(sample, "start"), removed);
                events.insert(indexOf(sample, "start"), wear);
                assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            }
        }
    }

    @Test
    void placementMustMatchSourceSelectionAcquisitionAndRemoval() throws Exception {
        for (String code : List.of("gamma", "relativity")) {
            for (String action : List.of("place-source", "start", "remove-source")) {
                var sample = read(code + "-pass");
                var event = (ObjectNode) sample.withArray("/state/events").get(indexOf(sample, action));
                event.put("source", "CO");
                assertThat(scoring.evaluate(code, sample).passed()).isFalse();
                event.put("source", "CS").put("sourceOpen", !event.path("sourceOpen").asBoolean());
                assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            }
            var sample = read(code + "-pass");
            var config = sample.withObject("/state/records/0/config");
            config.put("sourceOpen", false);
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            config.put("sourceOpen", true);
            var events = sample.withArray("/state/events");
            var place = (ObjectNode) events.get(indexOf(sample, "place-source"));
            place.put("action", "source");
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
            place.put("action", "place-source");
            sample.withObject("/state").put("sourceOpen", true);
            assertThat(scoring.evaluate(code, sample).passed()).isFalse();
        }
    }

    @Test
    void olderDraftAcquisitionsRemainValidAndNewAcquisitionsNeedPlacement() throws Exception {
        var sample = read("gamma-pass");
        var events = sample.withArray("/state/events");
        var gloves = events.get(indexOf(sample, "wear-gloves"));
        events.insertObject(indexOf(sample, "place-source")).put("time", gloves.get("time").asText())
                .put("action", "safety-violation").put("code", "GLOVES_REMOVED");
        events.insertObject(indexOf(sample, "place-source")).put("time", gloves.get("time").asText())
                .put("action", "source-workflow-upgraded");
        assertThat(scoring.evaluate("gamma", sample).passed()).isFalse();
        events.insert(indexOf(sample, "place-source"), gloves);
        assertThat(scoring.evaluate("gamma", sample).passed()).isTrue();
        var oldStart = events.insertObject(indexOf(sample, "safety-violation")).put("time", gloves.get("time").asText())
                .put("action", "start").put("source", "CS");
        assertThat(scoring.evaluate("gamma", sample).passed()).isTrue();
        oldStart.put("sourceOpen", true);
        assertThat(scoring.evaluate("gamma", sample).passed()).isFalse();
        oldStart.remove("sourceOpen");
        events.insertObject(1).put("time", gloves.get("time").asText()).put("action", "start");
        assertThat(scoring.evaluate("gamma", sample).passed()).isFalse();
        events.insertObject(2).put("time", gloves.get("time").asText()).put("action", "preparation-upgraded");
        assertThat(scoring.evaluate("gamma", sample).passed()).isTrue();
        ((ObjectNode) events.get(1)).put("source", "CS");
        assertThat(scoring.evaluate("gamma", sample).passed()).isFalse();
    }

    @Test
    void cabinetMustBeClosedWithCsTakenBeforeMeasurementButCanBeRetried() throws Exception {
        var sample = read("relativity-pass");
        var early = sample.deepCopy();
        var earlyEvents = early.withArray("/state/events");
        var source = earlyEvents.remove(indexOf(early, "place-source"));
        earlyEvents.insert(indexOf(early, "cabinet-close"), source);
        assertThat(scoring.evaluate("relativity", early).passed()).isFalse();

        var events = sample.withArray("/state/events");
        var gloves = events.remove(indexOf(sample, "wear-gloves"));
        events.insert(indexOf(sample, "wear-suit"), gloves);
        var open = events.get(indexOf(sample, "cabinet-open"));
        var close = events.get(indexOf(sample, "cabinet-close"));
        events.insert(indexOf(sample, "take-cs"), close);
        events.insert(indexOf(sample, "take-cs"), open);
        assertThat(scoring.evaluate("relativity", sample).passed()).isTrue();
        sample.withObject("/state").put("cabinetOpen", true);
        assertThat(scoring.evaluate("relativity", sample).passed()).isFalse();
        sample.withObject("/state").put("cabinetOpen", false).put("csTaken", false);
        assertThat(scoring.evaluate("relativity", sample).passed()).isFalse();
    }

    @Test
    void onlyLegacyDraftsMayKeepMeasurementsBeforeTheNewAdmission() throws Exception {
        var sample = read("relativity-pass");
        var events = sample.withArray("/state/events");
        var start = events.remove(indexOf(sample, "start"));
        events.insert(0, start);
        assertThat(scoring.evaluate("relativity", sample).passed()).isFalse();
        events.insertObject(0).put("action", "entry-rules-acknowledged").put("minimumReadSeconds", 15)
                .put("revision", "admission-r3-no-door").put("time", start.get("time").asText());
        events.insertObject(2).put("action", "source-workflow-upgraded").put("time", start.get("time").asText());
        assertThat(scoring.evaluate("relativity", sample).passed()).isFalse();
        ((ObjectNode) start).remove(List.of("source", "sourceOpen"));
        assertThat(scoring.evaluate("relativity", sample).passed()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"gamma", "relativity"})
    void registrationMustMatchTheLatestSimulatedReading(String code) throws Exception {
        var sample = read(code + "-pass");
        for (String action : List.of("dose-start", "dose-read", "dose-record")) {
            var altered = sample.deepCopy();
            altered.withArray("/state/events").remove(indexOf(altered, action));
            var grade = scoring.evaluate(code, altered);
            assertThat(grade.passed()).isFalse();
            assertThat(grade.score()).isEqualTo("gamma".equals(code) && "dose-start".equals(action) ? 90 : 95);
        }
        for (String field : List.of("elapsedSeconds", "endUSv", "recordedUSv")) {
            var altered = sample.deepCopy();
            altered.withObject("/state/dose").put(field, 123);
            assertThat(scoring.evaluate(code, altered).passed()).isFalse();
        }
        var events = sample.withArray("/state/events");
        var read = events.get(indexOf(sample, "dose-read"));
        var registration = events.get(indexOf(sample, "dose-record"));
        var end = events.remove(indexOf(sample, "session-ended"));
        sample.withObject("/state").put("sessionEnded", false);
        events.addObject().put("action", "dose-resume").put("time", read.path("time").asText());
        assertThat(scoring.evaluate(code, sample).score()).isEqualTo(95);
        events.add(read);
        assertThat(scoring.evaluate(code, sample).score()).isEqualTo(95);
        events.add(registration).add(end);
        sample.withObject("/state").put("sessionEnded", true);
        assertThat(scoring.evaluate(code, sample).passed()).isTrue();
    }

    @Test
    void gammaFinalReadingMustFollowCleanupAndDoesNotAffectPreparationCredit() throws Exception {
        var sample = read("gamma-pass");
        for (String action : List.of("power", "remove-source", "remove", "start", "set")) {
            var altered = sample.deepCopy();
            var events = altered.withArray("/state/events");
            var reading = events.remove(indexOf(altered, "dose-read"));
            int last = events.size() - 1;
            while (!action.equals(events.get(last).path("action").asText())) last--;
            events.insert(last, reading);
            var grade = scoring.evaluate("gamma", altered);
            assertThat(grade.passed()).as("reading before %s", action).isFalse();
            assertThat(grade.score()).isEqualTo(95);
            assertThat(grade.rubric().get(0).points()).isEqualTo(10);
            assertThat(grade.rubric().get(7)).isEqualTo(new PhysicsLabScoring.Item("整理仪器并登记累计剂量", false, 0, 5, null));
        }
        for (String action : List.of("power", "add", "set")) {
            var altered = sample.deepCopy();
            var event = insertBefore(altered, "dose-read", action);
            if ("set".equals(action)) event.put("key", "hv").put("value", 1);
            assertThat(scoring.evaluate("gamma", altered).score()).as("unchecked %s before reading", action).isEqualTo(95);
        }
        var events = sample.withArray("/state/events");
        events.remove(indexOf(sample, "dose-read"));
        events.remove(indexOf(sample, "dose-record"));
        sample.withObject("/state/dose").putNull("endedAt").putNull("endUSv").putNull("recordedUSv");
        assertThat(scoring.evaluate("gamma", sample).score()).isEqualTo(95);
        events.remove(indexOf(sample, "session-ended"));
        sample.withObject("/state").put("sessionEnded", false);
        assertThat(scoring.evaluate("gamma", sample).completedSteps()).isEqualTo(7);
    }

    private int indexOf(ObjectNode sample, String action) {
        var events = sample.withArray("/state/events");
        for (int i = 0; i < events.size(); i++)
            if (action.equals(events.get(i).path("action").asText())) return i;
        throw new AssertionError("Missing fixture action " + action);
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
