package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.BooleanNode;
import com.fasterxml.jackson.databind.node.MissingNode;
import com.wuxiaozhi.dto.experiment.SimulationConfig.Criterion;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.StreamSupport;

/** Rubric v1. Derive credit from recorded actions and measurements, never client checklist or scores. */
@Component
public class PhysicsLabScoring {
    public record Quality(String label, int points, int maxPoints) {}
    public record Item(String label, boolean done, int points, int maxPoints, Quality quality) {}
    public record Grade(boolean passed, int score, int completedSteps, int totalSteps, int durationSeconds,
                        int recordCount, int violationCount, List<Item> rubric) {}

    private static final int MINIMUM_READ_SECONDS = 10;
    private static final List<Double> COPPER = List.of(3.14, 2.90, 3.00, 2.84, 2.90, 2.90, 2.96, 2.80, 2.88, 2.80);
    private static final Set<Double> CALIBRATION = Set.of(.184, .662, 1.170, 1.330);
    private static final Set<String> AFTER_END = Set.of("view-analysis", "stop", "safety-violation",
            "inventory-restored", "rail-position-restored");

    public Grade evaluate(String code, JsonNode result) {
        JsonNode state = result.path("state");
        var events = array(state, "events", 50000);
        var records = array(state, "records", 1000);
        if (state.path("version").asInt() != 1 || ("gamma".equals(code) && !state.path("discussion").isTextual())
                || !spectrum(state.path("counts")) || !finite(state, "sessionSeconds")
                || state.path("sessionSeconds").asDouble() < 0 || state.path("sessionSeconds").asDouble() > Integer.MAX_VALUE)
            throw invalid();
        Map<String, Integer> counts = new HashMap<>();
        boolean admitted = false, sawEnd = false;
        for (var e : events) {
            String action = e.path("action").asText("");
            if (action.isBlank() || action.length() > 100) throw invalid();
            try { Instant.parse(e.path("time").asText("")); }
            catch (DateTimeParseException ex) { throw invalid(); }
            if (sawEnd && !AFTER_END.contains(action)
                    && !(action.equals("set") && "discussion".equals(e.path("key").asText()))) throw invalid();
            if (action.equals("session-ended")) {
                if (!e.path("records").isIntegralNumber() || !e.path("records").canConvertToInt()
                        || e.path("records").intValue() != records.size() || !finite(e, "seconds")
                        || e.path("seconds").doubleValue() != state.path("sessionSeconds").doubleValue()) throw invalid();
                sawEnd = true;
            }
            counts.merge(action, 1, Integer::sum);
            if (action.equals("entry-rules-acknowledged")
                    && e.path("minimumReadSeconds").asInt() >= MINIMUM_READ_SECONDS) admitted = true;
        }
        boolean ended = state.path("sessionEnded").asBoolean();
        if (counts.getOrDefault("session-ended", 0) != (ended ? 1 : 0)
                || counts.getOrDefault("record", 0) != records.size()) throw invalid();
        Set<String> ids = new HashSet<>();
        for (var r : records) {
            if (r.path("id").asText("").isBlank() || !ids.add(r.get("id").asText())
                    || !code.equals(r.at("/config/kind").asText()) || !validMeasurement(r)) throw invalid();
        }
        if (!records.isEmpty() && (!admitted || !counts.containsKey("start"))) throw invalid();
        var rubric = buildRubric(code, state, events, records, counts, result.path("analysis"));
        int completed = (int) rubric.stream().filter(Item::done).count();
        return new Grade(ended && admitted && completed == rubric.size(), rubric.stream().mapToInt(Item::points).sum(),
                completed, rubric.size(), state.get("sessionSeconds").asInt(), records.size(),
                counts.getOrDefault("safety-violation", 0), List.copyOf(rubric));
    }

    /** Use the same rubric without an attempt. Expose criteria only, never student results. */
    public static List<Criterion> criteria(String code) {
        if (!"gamma".equals(code) && !"relativity".equals(code)) return List.of();
        var empty = MissingNode.getInstance();
        return buildRubric(code, empty, List.of(), List.of(), Map.of(), empty).stream()
                .map(item -> new Criterion(item.label(), item.maxPoints(),
                        item.quality() == null ? null : item.quality().label(),
                        item.quality() == null ? 0 : item.quality().maxPoints())).toList();
    }

    private static List<Item> buildRubric(String code, JsonNode state, List<JsonNode> events,
                                          List<JsonNode> records, Map<String, Integer> counts, JsonNode analysis) {
        var rubric = new ArrayList<Item>();
        switch (code) {
            case "gamma" -> {
                gamma(state, events, records, counts, rubric);
                boolean discussed = !state.path("discussion").asText().isBlank() && events.stream().anyMatch(e ->
                        "set".equals(e.path("action").asText()) && "discussion".equals(e.path("key").asText())
                                && state.path("discussion").equals(e.path("value")));
                rubric.add(item("填写误差分析与讨论", discussed, 5));
            }
            case "relativity" -> {
                relativity(state, records, counts, analysis, rubric);
                rubric.add(item("防护、取源与剂量登记",
                        preparationComplete(state, events, true) && doseRegistered(state, events), 5));
            }
            default -> throw invalid();
        }
        boolean off = !records.isEmpty() && counts.getOrDefault("power", 0) >= 2
                && state.path("power").isBoolean() && !state.path("power").asBoolean()
                && finite(state, "hv") && state.get("hv").asDouble() == 0
                && BooleanNode.FALSE.equals(state.path("sourceOpen"))
                && ("gamma".equals(code) ? state.path("plates").isArray() && state.path("plates").isEmpty()
                        : BooleanNode.FALSE.equals(state.path("pump")));
        if ("gamma".equals(code)) {
            rubric.add(item("整理仪器并登记累计剂量", off && doseRegistered(state, events), 5));
        } else {
            rubric.add(item("整理仪器并关机", off, 5));
        }
        return rubric;
    }

    private enum DoseStage { INITIAL, LEGACY, PREPARING, CABINET_OPEN, CS_TAKEN, READY }
    private enum MeterPower { NOT_STARTED, ON, OFF }

    // Gamma earns preparation credit before the student takes a final reading.
    private static boolean preparationComplete(JsonNode state, List<JsonNode> events, boolean relativity) {
        var dose = state.path("dose");
        if (state.path("doseWorkflow").asInt() != 2 || state.path("sourceWorkflow").asInt() != 1
                || !finite(dose, "startUSv", "elapsedSeconds")
                || dose.get("startUSv").asDouble() != 0 || dose.get("elapsedSeconds").asDouble() < 0) return false;
        try {
            Instant.parse(dose.path("startedAt").asText());
        } catch (DateTimeParseException ex) { return false; }

        var admission = state.path("entryAcknowledgement");
        String revision = relativity ? "admission-r5-scene" : "admission-r3-no-door";
        if (!revision.equals(admission.path("revision").asText())
                || !state.path("attemptId").equals(admission.path("attemptId"))
                || !BooleanNode.TRUE.equals(state.path("csTaken")) || !BooleanNode.FALSE.equals(state.path("cabinetOpen")))
            return false;
        var stage = DoseStage.INITIAL;
        var missing = new HashSet<>(Set.of("suit", "visor", "gloves"));
        var meter = MeterPower.NOT_STARTED;
        boolean installed = false, power = false;
        String source = "CS", acquisitionSource = null;
        int recordIndex = 0;
        // Pre-monitor drafts retain earlier measurements. The upgrade marker precedes the new actions.
        int upgrade = -1, sourceUpgrade = -1;
        for (int i = 0; i < events.size(); i++) {
            String action = events.get(i).path("action").asText();
            if ("preparation-upgraded".equals(action)) {
                if (upgrade != -1) return false;
                upgrade = i;
            } else if ("source-workflow-upgraded".equals(action)) {
                if (sourceUpgrade != -1) return false;
                sourceUpgrade = i;
            }
        }
        for (int i = 0; i < events.size(); i++) {
            var event = events.get(i);
            String action = event.path("action").asText();
            boolean legacy = i < sourceUpgrade;
            if ("power".equals(action)) {
                power = !power;
                if (!power && installed) return false;
            }
            if ("start".equals(action)) acquisitionSource = source;
            if ("record".equals(action)) {
                var config = state.path("records").path(recordIndex++).path("config");
                if (!legacy && (acquisitionSource == null || "BG".equals(acquisitionSource)
                        || !acquisitionSource.equals(config.path("source").asText())
                        || !BooleanNode.TRUE.equals(config.path("sourceOpen")))) return false;
            }
            if ("set".equals(action) && "source".equals(event.path("key").asText())) {
                if (installed) return false;
                source = event.path("value").asText();
            }
            if (legacy && (("start".equals(action) && event.has("sourceOpen"))
                    || "dose-off".equals(action) || "dose-on".equals(action)
                    || "place-source".equals(action) || "remove-source".equals(action))) return false;
            if (i < upgrade) {
                // Only the old log format may precede a migration. New acquisitions already
                // identify their source and must never be skipped by a later marker.
                if (("start".equals(action) && event.has("source")) || ("source".equals(action) && event.has("sourceOpen"))
                        || action.startsWith("cabinet-") || "take-cs".equals(action)) return false;
                if (!"entry-rules-acknowledged".equals(action) || !revision.equals(event.path("revision").asText()))
                    continue;
            }
            switch (action) {
                case "entry-rules-acknowledged" -> {
                    if ((stage != DoseStage.INITIAL && stage != DoseStage.LEGACY)
                            || event.path("minimumReadSeconds").asInt() < MINIMUM_READ_SECONDS) return false;
                    // Pre-monitor drafts keep their original measurements before the new admission.
                    if (relativity && "admission-r3-no-door".equals(event.path("revision").asText())) {
                        stage = DoseStage.LEGACY;
                    } else {
                        if (!admission.path("revision").equals(event.path("revision"))
                                || !admission.path("minimumReadSeconds").equals(event.path("minimumReadSeconds"))) return false;
                        stage = DoseStage.PREPARING;
                    }
                }
                case "wear-suit", "wear-visor", "wear-gloves" -> {
                    String item = action.substring("wear-".length());
                    if (stage == DoseStage.INITIAL || stage == DoseStage.LEGACY || !missing.remove(item)) return false;
                }
                case "remove-suit", "remove-visor", "remove-gloves" -> {
                    if (legacy || installed || stage == DoseStage.CABINET_OPEN || stage == DoseStage.CS_TAKEN
                            || !missing.add(action.substring("remove-".length()))) return false;
                }
                case "safety-violation" -> {
                    if (legacy && !relativity && "GLOVES_REMOVED".equals(event.path("code").asText())) missing.add("gloves");
                }
                case "dose-start" -> {
                    if (stage != DoseStage.PREPARING || meter != MeterPower.NOT_STARTED
                            || !dose.path("startedAt").equals(event.path("startedAt"))
                            || !dose.path("startUSv").equals(event.path("startUSv"))) return false;
                    meter = MeterPower.ON;
                }
                case "dose-off" -> {
                    if (meter != MeterPower.ON || installed
                            || stage == DoseStage.CABINET_OPEN || stage == DoseStage.CS_TAKEN) return false;
                    meter = MeterPower.OFF;
                }
                case "dose-on" -> {
                    if (meter != MeterPower.OFF) return false;
                    meter = MeterPower.ON;
                }
                case "cabinet-open" -> {
                    if (stage != DoseStage.PREPARING || meter != MeterPower.ON || !missing.isEmpty()) return false;
                    stage = DoseStage.CABINET_OPEN;
                }
                case "take-cs" -> {
                    if (stage != DoseStage.CABINET_OPEN || meter != MeterPower.ON || !missing.isEmpty()) return false;
                    stage = DoseStage.CS_TAKEN;
                }
                case "cabinet-close" -> {
                    if (stage == DoseStage.CABINET_OPEN) stage = DoseStage.PREPARING;
                    else if (stage == DoseStage.CS_TAKEN) stage = DoseStage.READY;
                    else return false;
                }
                case "place-source", "remove-source" -> {
                    boolean place = "place-source".equals(action);
                    if (stage != DoseStage.READY || meter != MeterPower.ON || !missing.isEmpty() || installed == place
                            || "BG".equals(source) || !source.equals(event.path("source").asText())
                            || !BooleanNode.valueOf(place).equals(event.path("sourceOpen"))) return false;
                    installed = place;
                }
                case "source", "start", "record" -> {
                    // Earlier drafts used a switch and gamma did not log a separate placement.
                    if (legacy) {
                        if (stage == DoseStage.LEGACY && !event.has("source") && !event.has("sourceOpen")) continue;
                        if ("source".equals(action) && BooleanNode.FALSE.equals(event.path("sourceOpen"))) continue;
                        if ("start".equals(action) && "BG".equals(source) && "BG".equals(event.path("source").asText())) continue;
                        if (stage != DoseStage.READY || !missing.isEmpty()) return false;
                        continue;
                    }
                    if ("source".equals(action)) return false;
                    // A previously acquired spectrum can be saved after removing the source and PPE.
                    if ("record".equals(action)) continue;
                    if (!source.equals(event.path("source").asText())
                            || !BooleanNode.valueOf(installed).equals(event.path("sourceOpen"))) return false;
                    if ("BG".equals(source) ? installed
                            : (!installed || meter != MeterPower.ON || stage != DoseStage.READY || !missing.isEmpty()))
                        return false;
                }
            }
        }
        for (String item : List.of("suit", "visor", "gloves")) {
            if (!BooleanNode.valueOf(!missing.contains(item)).equals(state.path("ppe").path(item))) return false;
        }
        // Older attempts had no power switch and stayed on after dose-start.
        var savedPower = dose.has("powered") ? dose.get("powered") : BooleanNode.TRUE;
        if (!BooleanNode.valueOf(meter == MeterPower.ON).equals(savedPower)
                || !state.path("gloves").equals(state.at("/ppe/gloves"))
                || !BooleanNode.valueOf(installed).equals(state.path("sourceOpen"))
                || (installed && state.path("sessionEnded").asBoolean())) return false;
        return stage == DoseStage.READY;
    }

    private static boolean doseRegistered(JsonNode state, List<JsonNode> events) {
        var dose = state.path("dose");
        if (!finite(dose, "elapsedSeconds", "endUSv", "recordedUSv") || dose.get("elapsedSeconds").asDouble() < 0
                || !BooleanNode.FALSE.equals(state.path("running"))) return false;
        try {
            var start = Instant.parse(dose.path("startedAt").asText());
            if (Instant.parse(dose.path("endedAt").asText()).isBefore(start)) return false;
        } catch (DateTimeParseException ex) { return false; }

        // The meter may be switched off after reading. Only resuming monitoring
        // invalidates that reading and permits another round of measurements.
        JsonNode reading = null, registration = null;
        boolean meterOff = false, instrumentOn = false, voltageOn = false, running = false;
        int plates = 0;
        for (var event : events) {
            String action = event.path("action").asText();
            switch (action) {
                case "preparation-upgraded" -> {
                    reading = registration = null;
                    meterOff = false;
                }
                case "dose-off" -> meterOff = true;
                case "dose-on" -> meterOff = false;
                case "dose-read" -> {
                    if (reading != null || meterOff || instrumentOn || voltageOn || running || plates != 0) return false;
                    reading = event;
                }
                case "dose-record" -> {
                    if (reading == null || registration != null) return false;
                    registration = event;
                }
                case "dose-resume" -> {
                    if (reading == null || meterOff) return false;
                    reading = registration = null;
                }
                case "set" -> {
                    if ("hv".equals(event.path("key").asText())) {
                        if (reading != null) return false;
                        voltageOn = !finite(event, "value") || event.get("value").asDouble() != 0;
                    }
                }
                case "power" -> {
                    if (reading != null) return false;
                    instrumentOn = !instrumentOn;
                    running = false; // Restoring an interrupted draft also stops acquisition.
                }
                case "start" -> {
                    if (reading != null) return false;
                    running = true;
                }
                case "stop", "clear", "safety-violation", "acquisition-completed" -> running = false;
                case "add", "remove" -> {
                    if (reading != null) return false;
                    plates += "add".equals(action) ? 1 : -1;
                }
                case "inventory-restored" -> plates = 0;
                case "dose-start", "pump", "cabinet-open", "take-cs", "cabinet-close",
                     "place-source", "remove-source", "record" -> {
                    if (reading != null) return false;
                }
            }
        }
        if (reading == null || registration == null) return false;
        // Match toFixed(2) on the binary value, with the simulator's constant rate of 0.25 μSv/h.
        double expected = new BigDecimal(dose.get("elapsedSeconds").asDouble() * .25 / 3600)
                .setScale(2, RoundingMode.HALF_UP).doubleValue();
        return dose.get("endUSv").asDouble() == expected && dose.get("recordedUSv").asDouble() == expected
                && dose.path("endedAt").equals(reading.path("endedAt"))
                && dose.path("endUSv").equals(reading.path("endUSv"))
                && dose.path("recordedUSv").equals(registration.path("recordedUSv"));
    }

    private static void gamma(JsonNode s, List<JsonNode> events, List<JsonNode> records,
                              Map<String, Integer> actions, List<Item> out) {
        boolean warmed = actions.containsKey("power") && preparationComplete(s, events, false)
                && (s.path("warm").asDouble() >= 1200 || !records.isEmpty());
        out.add(item("防护、取源与预热", warmed, 10));
        int identified = 0;
        for (String name : List.of("photopeak", "compton", "xray", "backscatter")) {
            var f = s.path("features").path(name);
            if (finite(f, "channel") && f.path("time").asDouble() > 0 && spectrum(f.path("counts"))
                    && f.path("range").isArray() && f.path("range").size() == 2
                    && f.at("/range/0").asDouble() <= f.get("channel").asDouble()
                    && f.get("channel").asDouble() <= f.at("/range/1").asDouble()
                    && events.stream().anyMatch(e -> "feature".equals(e.path("action").asText())
                        && name.equals(e.path("arg").asText()))) identified++;
        }
        out.add(part("标定四个谱特征", identified, 4, 20));
        boolean curves = true, attenuating = true;
        for (String material : List.of("Al", "Cu", "Pb")) {
            List<Double> plates = switch (material) {
                case "Al" -> Collections.nCopies(7, 9.54);
                case "Cu" -> COPPER;
                default -> Collections.nCopies(7, 1.68);
            };
            // Average repeat readings at each thickness. A complete but noisy dataset
            // still counts towards progress even when it misses the trend credit.
            var measured = new TreeMap<Integer, DoubleSummaryStatistics>();
            for (var row : records) {
                if (!material.equals(row.path("material").asText())) continue;
                JsonNode config = row.path("config");
                int n = row.path("plateCount").asInt(-1);
                if (!material.equals(config.path("material").asText()) || !"CS".equals(config.path("source").asText())
                        || n < 0 || n > plates.size() || n != config.path("plateCount").asInt(-1)
                        || row.path("thicknessReadings").size() != n || !finite(row, "thickness")
                        || !finite(row, "rate") || !near(row.get("rate").asDouble(), row.at("/analysis/rate").asDouble())
                        || !near(row.get("thickness").asDouble(), plates.subList(0, n).stream().mapToDouble(Double::doubleValue).sum()))
                    throw invalid();
                for (int i = 0; i < n; i++) {
                    JsonNode reading = row.path("thicknessReadings").path(i);
                    if (!finite(reading, "value") || Math.abs(reading.get("value").asDouble() - plates.get(i)) > .0051)
                        throw invalid();
                }
                if (n == 0 || measured.containsKey(0))
                    measured.computeIfAbsent(n, ignored -> new DoubleSummaryStatistics()).accept(row.get("rate").asDouble());
            }
            out.add(part(material + " 基准与逐片测量", measured.size(), plates.size() + 1, 15));
            curves &= measured.size() >= 2;
            attenuating &= measured.size() == plates.size() + 1;
            double previousRate = Double.POSITIVE_INFINITY;
            for (var stats : measured.values()) {
                attenuating &= stats.getAverage() < previousRate;
                previousRate = stats.getAverage();
            }
        }
        boolean analyzed = curves && s.path("analysisViewed").asBoolean() && actions.containsKey("view-analysis");
        out.add(analysisItem("吸收曲线分析", analyzed, 10, "三组平均计数率逐级递减", analyzed && attenuating));
    }

    private static void relativity(JsonNode s, List<JsonNode> records, Map<String, Integer> actions,
                                   JsonNode analysis, List<Item> out) {
        boolean calibrated = calibrated(s.path("calibration"));
        Set<Double> average = new HashSet<>(), equivalent = new HashSet<>(), plotted = new HashSet<>();
        Set<Double> strongAverage = new HashSet<>(), strongEquivalent = new HashSet<>();
        var momenta = new ArrayList<Double>();
        for (var row : records) {
            var config = row.path("config");
            if (!calibrated(config.path("calibration")) || !"BETA".equals(config.path("source").asText())
                    || !finite(row, "x", "pc", "ek", "em", "e0", "es", "dEk", "dEm", "dE0", "dEs")
                    || !row.path("x").equals(config.path("x")) || row.path("pc").asDouble() <= 0
                    || !RelativityAnalysis.consistent(row)
                    || !near(row.path("ek").asDouble(), config.at("/calibration/a").asDouble()
                        + config.at("/calibration/b").asDouble() * row.at("/analysis/centroid").asDouble())) throw invalid();
            calibrated = true;
            double x = row.get("x").asDouble();
            boolean strong = row.at("/analysis/peakCount").asLong() >= 2000;
            switch (row.path("method").asText()) {
                case "average" -> {
                    average.add(x);
                    if (strong) strongAverage.add(x);
                }
                case "equivalent" -> {
                    equivalent.add(x);
                    if (strong) strongEquivalent.add(x);
                }
                case "trajectory" -> { /* optional; can be used for plotting */ }
                default -> throw invalid();
            }
            if (row.path("method").equals(s.path("method")) && row.path("correction").equals(s.path("correction"))) {
                plotted.add(x);
                momenta.add(row.get("pc").doubleValue());
            }
        }
        out.add(item("四点能量定标", calibrated && actions.getOrDefault("calpoint", 0) >= 4
                && actions.containsKey("calfit") && actions.containsKey("check-safety"), 20));
        out.add(part("平均场测量", average.size(), 7, 25));
        out.add(part("等效场测量", equivalent.size(), 7, 25));
        boolean fit = plotted.size() >= 7 && actions.containsKey("view-analysis")
                && s.path("analysisViewed").asBoolean() && s.path("independentPlotConfirmed").asBoolean()
                && RelativityAnalysis.canFit(momenta, analysis);
        boolean strong = strongAverage.size() >= 7 && strongEquivalent.size() >= 7;
        out.add(analysisItem("拟合比较与独立绘图确认", fit, 15, "两种方法各 7 个位置峰顶单道计数 ≥ 2000", strong));
    }

    private static boolean calibrated(JsonNode c) {
        if (!finite(c, "a", "b") || c.get("b").asDouble() <= 0 || !c.path("points").isArray()) return false;
        Set<Double> energies = new HashSet<>();
        for (var point : c.get("points")) if (finite(point, "energy", "ch")) energies.add(point.get("energy").asDouble());
        return energies.containsAll(CALIBRATION);
    }

    // Recompute gross and background-corrected area using the same raw channels as physics.js.
    private static boolean validMeasurement(JsonNode row) {
        var raw = row.path("counts");
        var summary = row.path("analysis");
        int lo = row.at("/roi/0").asInt(-1), hi = row.at("/roi/1").asInt(-1);
        if (lo < 0 || hi >= 512 || hi - lo < 6 || !spectrum(raw) || !finite(row, "time")
                || row.get("time").asDouble() <= 0 || !finite(summary, "centroid", "gross", "net", "rate", "fwhm")
                || summary.get("centroid").asDouble() < lo || summary.get("centroid").asDouble() > hi) return false;
        int k = Math.min(4, Math.max(1, (hi - lo) / 8));
        double gross = 0, left = 0, right = 0;
        for (int i = lo; i <= hi; i++) {
            gross += raw.get(i).asDouble();
            if (i < lo + k) left += raw.get(i).asDouble();
            if (i > hi - k) right += raw.get(i).asDouble();
        }
        left /= k;
        right /= k;
        double net = 0, weighted = 0, weights = 0, maxHeight = Double.NEGATIVE_INFINITY;
        int peak = lo;
        // Match analyseROI(..., true): raw area, but use a five-channel moving mean for peak and centroid.
        for (int i = lo; i <= hi; i++) {
            double base = left + (right - left) * (i - lo) / (hi - lo);
            net += raw.get(i).asDouble() - base;
            int first = Math.max(0, i - 2), last = Math.min(511, i + 2);
            double sum = 0;
            for (int j = first; j <= last; j++) sum += raw.get(j).asDouble();
            double height = sum / (last - first + 1) - base;
            if (height > maxHeight) { maxHeight = height; peak = i; }
            weights += Math.max(0, height);
            weighted += i * Math.max(0, height);
        }
        return net > 0 && weights > 0 && near(weighted / weights, summary.get("centroid").asDouble())
                && summary.path("peak").asInt(-1) == peak && raw.get(peak).equals(summary.path("peakCount"))
                && near(gross, summary.get("gross").asDouble()) && near(net, summary.get("net").asDouble())
                && near(net / row.get("time").asDouble(), summary.get("rate").asDouble());
    }

    private static boolean spectrum(JsonNode data) {
        if (!data.isArray() || data.size() != 512) return false;
        for (var n : data) if (!n.isIntegralNumber() || !n.canConvertToLong() || n.longValue() < 0) return false;
        return true;
    }

    private static boolean finite(JsonNode node, String... keys) {
        for (String key : keys) if (!node.path(key).isNumber() || !Double.isFinite(node.get(key).doubleValue())) return false;
        return true;
    }

    private static List<JsonNode> array(JsonNode node, String name, int limit) {
        var value = node.path(name);
        if (!value.isArray() || value.size() > limit) throw invalid();
        return StreamSupport.stream(value.spliterator(), false).toList();
    }

    private static boolean near(double a, double b) { return Math.abs(a - b) < 1e-6; }
    private static Item part(String label, int n, int total, int max) {
        return new Item(label, n >= total, max * Math.min(n, total) / total, max, null);
    }
    // Quality contributes to the score but is not a separate mandatory step.
    private static Item analysisItem(String label, boolean done, int max, String criterion, boolean met) {
        var quality = new Quality(criterion, met ? 5 : 0, 5);
        return new Item(label, done, (done ? max : 0) + quality.points(), max + quality.maxPoints(), quality);
    }
    private static Item item(String label, boolean done, int max) { return part(label, done ? 1 : 0, 1, max); }
    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "仿真实验记录不完整或与测量数据不一致");
    }
}
