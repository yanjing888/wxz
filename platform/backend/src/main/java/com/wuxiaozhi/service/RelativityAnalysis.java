package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;

/** Matches the reference data in relativity/src/lecture-tables.js and the calculations in physics.js. */
final class RelativityAnalysis {
    private RelativityAnalysis() {}

    // Ek -> E0 in MeV. Keep the explicit abscissas to select the same derivative at table knots.
    private static final double[][] AL = {
            {.2,.317},{.25,.360},{.3,.404},{.35,.451},{.4,.497},{.45,.545},{.5,.595},{.55,.640},
            {.6,.690},{.65,.740},{.7,.790},{.75,.840},{.8,.887},{.85,.937},{.9,.988},{.95,1.039},
            {1,1.090},{1.05,1.137},{1.1,1.184},{1.15,1.239},{1.2,1.286},{1.25,1.333},{1.3,1.388},
            {1.35,1.435},{1.4,1.489},{1.45,1.536},{1.5,1.583},{1.55,1.638},{1.6,1.685},
            {1.65,1.740},{1.7,1.787},{1.75,1.834},{1.8,1.889},{1.85,1.936},{1.9,1.991},{1.95,2.035}
    };
    private static final double[][] PLASTIC = {
            {.365,.382},{.571,.581},{.770,.777},{.966,.973},{1.166,1.173},{1.360,1.367},{1.557,1.567},{1.747,1.752}
    };

    static boolean consistent(JsonNode row) {
        JsonNode c = row.path("config");
        double x = number(c.path("x")), x0 = number(c.path("x0")), b = number(c.path("B"));
        if (!(x >= 16 && x <= 35.5 && x0 >= 0 && x0 <= 13 && b >= .078 && b <= .080)
                || !close(row.path("x0"), x0) || !close(row.path("R"), Math.abs(x - x0) / 2)) return false;
        // The method may be switched after acquisition. The field data are frozen in the snapshot.
        double pc = switch (row.path("method").asText()) {
            case "average" -> momentum(b, x, x0);
            case "equivalent" -> momentum(equivalentField(c, b, x), x, x0);
            case "trajectory" -> interpolate(points(c.path("trajectory")), x);
            default -> Double.NaN;
        };
        if (!close(row.path("pc"), pc)) return false;
        if ("average".equals(row.path("method").asText())
                && !close(row.path("dPc"), pc * (.005 + .1 / Math.abs(x - x0)))) return false;
        String correction = row.path("correction").asText();
        if (!correction.equals(c.path("correction").asText("formula"))
                || !("table".equals(correction) || "formula".equals(correction))) return false;
        double ek = number(row.path("ek")), dEk = Math.abs(number(c.at("/calibration/b"))) * .5;
        if (!(ek >= .2 && ek <= 1.95) || !close(row.path("dEk"), dEk)) return false;
        boolean table = correction.equals("table");
        var e0 = correct(ek, dEk, true, table);
        var em = correct(e0.energy, e0.error, false, table);
        var es = correct(em.energy, em.error, false, table);
        return close(row.path("e0"), e0.energy) && close(row.path("dE0"), e0.error)
                && close(row.path("em"), em.energy) && close(row.path("dEm"), em.error)
                && close(row.path("es"), es.energy) && close(row.path("dEs"), es.error);
    }

    private record Estimate(double energy, double error) {}

    private static Estimate correct(double e, double error, boolean aluminum, boolean table) {
        if (!table) {
            double a = aluminum ? .1165 : .0229, b = aluminum ? .9519 : .9746, c = aluminum ? .018 : .0096;
            return new Estimate(a + b * e + c * e * e, (b + 2 * c * e) * error);
        }
        double[][] t = aluminum ? AL : PLASTIC;
        // At an interior knot correctionSlope uses the segment on the right.
        int i = 1;
        while (i < t.length - 1 && t[i][0] <= e) i++;
        double slope = (t[i][1] - t[i-1][1]) / (t[i][0] - t[i-1][0]);
        return new Estimate(interpolate(t, e), slope * error);
    }

    private static double interpolate(double[][] t, double x) {
        if (t.length < 2 || !(x >= t[0][0] && x <= t[t.length - 1][0])) return Double.NaN;
        int i = 1;
        while (t[i][0] < x) i++;
        double[] a = t[i-1], b = t[i];
        return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }

    private static double momentum(double b, double x, double x0) {
        return 299.792458 * b * Math.abs(x - x0) * .005;
    }

    private static double equivalentField(JsonNode c, double b, double x) {
        boolean uniform = "lecture-uniform".equals(c.path("fieldModel").asText());
        if (!uniform && number(c.path("fieldX")) != x) return Double.NaN;
        double[][] data = points(c.path("fieldSamples"));
        if (data.length < 3 || Math.abs(data[0][0]) > 1e-6
                || Math.abs(data[data.length - 1][0] - Math.PI) > 1e-5) return Double.NaN;
        double numerator = 0, denominator = 0;
        for (int i = 0; i < data.length; i++) {
            var p = data[i];
            if (uniform && Math.abs(p[1] - b) > 1e-10) return Double.NaN;
            if (i == 0) continue;
            var prev = data[i - 1];
            double dt = p[0] - prev[0], sin = Math.sin(p[0]), prior = Math.sin(prev[0]);
            numerator += dt * (sin + prior) / 2;
            denominator += dt * (sin / p[1] + prior / prev[1]) / 2;
        }
        return denominator > 0 ? numerator / denominator : Double.NaN;
    }

    private static double[][] points(JsonNode raw) {
        if (!raw.isArray()) return new double[0][];
        double[][] points = new double[raw.size()][2];
        for (int i = 0; i < points.length; i++) {
            points[i][0] = number(raw.get(i).path(0));
            points[i][1] = number(raw.get(i).path(1));
            if (!Double.isFinite(points[i][0]) || !Double.isFinite(points[i][1]) || points[i][1] <= 0)
                return new double[0][];
        }
        Arrays.sort(points, Comparator.comparingDouble(p -> p[0]));
        for (int i = 1; i < points.length; i++) if (points[i][0] <= points[i-1][0]) return new double[0][];
        return points;
    }

    // Check the same pivots as cubicFit without trusting a client-reported success flag.
    static boolean canFit(List<Double> momenta, JsonNode coefficients) {
        if (new HashSet<>(momenta).size() < 4 || !coefficients.isArray() || coefficients.size() != 4) return false;
        for (var coefficient : coefficients) if (!Double.isFinite(number(coefficient))) return false;
        double[][] matrix = new double[4][4];
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++)
            for (double pc : momenta) matrix[i][j] += Math.pow(pc, i + j);
        for (int i = 0; i < 4; i++) {
            int pivot = i;
            for (int j = i + 1; j < 4; j++)
                if (Math.abs(matrix[j][i]) > Math.abs(matrix[pivot][i])) pivot = j;
            var swap = matrix[i];
            matrix[i] = matrix[pivot];
            matrix[pivot] = swap;
            double d = matrix[i][i];
            if (!Double.isFinite(d) || Math.abs(d) < 1e-14) return false;
            for (int j = 0; j < 4; j++) matrix[i][j] /= d;
            for (int r = i + 1; r < 4; r++) {
                double f = matrix[r][i];
                for (int j = 0; j < 4; j++) matrix[r][j] -= f * matrix[i][j];
            }
        }
        return true;
    }

    private static double number(JsonNode node) { return node.isNumber() ? node.doubleValue() : Double.NaN; }
    private static boolean close(JsonNode actual, double expected) { return Math.abs(number(actual) - expected) < 1e-6; }
}
