package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.MissingNode;
import com.wuxiaozhi.dto.experiment.SimulationConfig.Criterion;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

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

    private static final List<Double> COPPER = List.of(3.14, 2.90, 3.00, 2.84, 2.90, 2.90, 2.96, 2.80, 2.88, 2.80);
    private static final Set<Double> CALIBRATION = Set.of(.184, .662, 1.170, 1.330);
    private static final Set<String> AFTER_END = Set.of("view-analysis", "stop", "safety-violation",
            "inventory-restored", "rail-position-restored");

    public Grade evaluate(String code, JsonNode result) {
        JsonNode state = result.path("state");
        var events = array(state, "events", 50000);
        var records = array(state, "records", 1000);
        if (state.path("version").asInt() != 1 || !state.path("discussion").isTextual()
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
            if (action.equals("entry-rules-acknowledged") && e.path("minimumReadSeconds").asInt() >= 15) admitted = true;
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
            case "gamma" -> gamma(state, events, records, counts, rubric);
            case "relativity" -> relativity(state, records, counts, analysis, rubric);
            default -> throw invalid();
        }
        boolean discussed = !state.path("discussion").asText().isBlank() && events.stream().anyMatch(e ->
                "set".equals(e.path("action").asText()) && "discussion".equals(e.path("key").asText())
                        && state.path("discussion").equals(e.path("value")));
        rubric.add(item("填写误差分析与讨论", discussed, 5));
        boolean off = !records.isEmpty() && counts.getOrDefault("power", 0) >= 2
                && state.path("power").isBoolean() && !state.path("power").asBoolean()
                && finite(state, "hv") && state.get("hv").asDouble() == 0
                && ("gamma".equals(code) ? state.path("plates").isEmpty() : !state.path("sourceOpen").asBoolean(true));
        rubric.add(item("整理仪器并关机", off, 5));
        return rubric;
    }

    private static void gamma(JsonNode s, List<JsonNode> events, List<JsonNode> records,
                              Map<String, Integer> actions, List<Item> out) {
        boolean warmed = actions.containsKey("gloves-worn") && actions.containsKey("power")
                && (s.path("warm").asDouble() >= 1200 || !records.isEmpty());
        out.add(item("防护与预热", warmed, 10));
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
