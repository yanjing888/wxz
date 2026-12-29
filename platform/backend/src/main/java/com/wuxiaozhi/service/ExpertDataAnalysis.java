package com.wuxiaozhi.service;

import com.wuxiaozhi.dto.experiment.DataFieldConfig;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.*;
import java.util.function.ToDoubleFunction;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/** Pure calculation on the same authorized rows as the current message. No history or data access. */
public final class ExpertDataAnalysis {
    private static final double ELEMENTARY_CHARGE_C = 1.602176634e-19;
    private static final double LIGHT_SPEED_NM_S = 299792458e9;
    private static final Pattern FIT = Pattern.compile("拟合|线性关系|斜率|截距|趋势|残差|回归|激发能|峰谷间距|普朗克常");
    private static final Pattern STATS = Pattern.compile("平均|均值|标准差|不确定度|重复性");
    private static final Pattern CHECK = Pattern.compile("计算|算一|怎么算|算出|帮我算|求|多少|分析|读数|数据|核对|复核|检查|验算|误差|异常|对不对|对吗");
    private static final Pattern AXIS = Pattern.compile(
            "(?i)(?<![a-z0-9_])(x|y|横轴|纵轴)\\s*[=：:]\\s*(.*?)(?=[,，。；;！？\\n]|\\s+(?:x|y|横轴|纵轴)\\s*[=：:]|$)");

    public String analyze(ExperimentConfig exp, int stepId, List<DataFieldConfig> fields,
                          List<Map<String, String>> rows, String question) {
        if (exp == null || exp.simulationOnly() || exp.getCode() == null || stepId < 1
                || fields == null || rows == null || rows.isEmpty() || rows.size() > 10
                || question == null || question.isBlank()) return "";
        var columns = new LinkedHashMap<String, DataFieldConfig>();
        for (var f : fields) {
            if (f == null || f.getKey() == null || f.getKey().isBlank()) continue;
            if ("number".equalsIgnoreCase(f.getType()) && columns.putIfAbsent(f.getKey(), f) != null) return "";
        }
        if (columns.isEmpty()) return "";
        var table = new Table(columns, rows);
        String step = exp.getCode() + "/" + stepId;
        boolean fit = FIT.matcher(question).find();
        try {
            String result;
            if (fit && AXIS.matcher(question).find()) {
                result = table.explicitFit(question);
            } else if (!fit && STATS.matcher(question).find()) {
                result = statistics(step, table, question);
            } else if (fit || CHECK.matcher(question).find()) {
                result = analyzeStep(step, table, fit);
            } else return "";
            if (result.isEmpty()) return "";
            String text = "仅按本轮附带的" + rows.size() + "行及其顺序核算。" + result;
            return text.length() <= 600 ? text : "请指定本步需要核对的一个量。";
        } catch (NeedsInput e) {
            return e.getMessage();
        }
    }

    // Each rule names its own columns and units. Never infer roles from order or from another step.
    private String analyzeStep(String step, Table t, boolean fit) {
        switch (step) {
            case "newton_rings/3" -> {
                var diameter = t.series(r -> r.distance("reading_right_mm", "reading_left_mm"));
                if (!fit) return values("D=|右−左|", "mm", diameter) + "请与各行所填直径对照，确认左右对应同一级暗环。";
                var m = t.series(r -> r.count("ring_m"));
                var squared = Arrays.stream(diameter).map(d -> d * d).toArray();
                return regression("m", "D²(mm²，取左右读数差的平方)", m, squared).text()
                        + "核对同一光源、同一镜片下的级数，不能用直径代替直径平方。";
            }
            case "hall_effect/3" -> {
                var u = t.series(r -> (r.get("u_pp_mV", "mV") - r.get("u_np_mV", "mV")
                        + r.get("u_nn_mV", "mV") - r.get("u_pn_mV", "mV")) / 4);
                String check = values("U_H=(Upp−Unp+Unn−Upn)/4", "mV", u);
                if (!fit) return check + "仅凭电压符号无法判断载流子类型。";
                return check + "仅在同一样品且磁场大小固定时适用。"
                        + regression("I(mA)", "U_H(mV)", t.series(r -> r.positive("sample_current_mA", "mA")), u).text();
            }
            case "franck_hertz/3" -> {
                return franckHertz(t);
            }
            case "photoelectric_effect/3" -> {
                if (!t.fields.containsKey("cutoff_wavelength_nm")) {
                    return "本步表格未配置截止电压对应的波长。请提供同一组频率和截止电压配对，不能按行号拼接其他步骤。";
                }
                var frequency = t.series(r -> LIGHT_SPEED_NM_S / r.positive("cutoff_wavelength_nm", "nm"));
                if (!fit) return values("ν=c/λ", "Hz", frequency) + "请核对每行波长与截止电压的对应关系。";
                var line = regression("ν=c/λ(Hz)", "U_stop(V)", frequency, t.column("stopping_voltage_V", "V"));
                if (line.slope() <= 0) return line.text() + "斜率非正，请核对波长配对、截止电压大小和截止判据，暂不估算 h。";
                return line.text() + "若各点截止判据一致且已处理暗电流，按斜率 k(V·s) 估算 h=ek≈"
                        + fmt(ELEMENTARY_CHARGE_C * line.slope()) + " J·s。";
            }
            case "photoelectric_effect/4" -> {
                return values("按所填 U_stop–ν 斜率 k 复算 h=ek", "J·s",
                        t.series(r -> ELEMENTARY_CHARGE_C * r.positive("fit_slope_V_s", "V·s"))) + "未重新拟合原始点。";
            }
        }
        if (fit) return switch (step) {
            case "pn_thermometer/3" -> "请确认正向电流保持一致。"
                    + regression("t(℃)", "U(mV)", t.column("temperature", "℃"), t.column("voltage", "mV")).text();
            case "ntc_thermistor/3" -> regression("1/T−1/T₀(K⁻¹)", "ln(R/R₀)",
                    t.column("delta_inv", "K⁻¹"), t.column("log_r", "")).text();
            case "voltmeter_ammeter/2", "voltmeter_ammeter/3" -> {
                String suffix = step.endsWith("/2") ? "o" : "i";
                var current = t.series(r -> r.get("i" + suffix, "mA") / 1000);
                yield regression("I(A)", "U(V)", current, t.column("u" + suffix, "V")).text()
                        + "斜率单位为 Ω，尚未修正电表内阻。";
            }
            case "photoelectric_effect/2" -> "外加电压与电流的曲线不能直接用来求 h，需要多组频率与截止电压配对。";
            default -> "本步没有预设拟合关系。请先确认适用的模型，做直线拟合时指定“横轴=字段名，纵轴=字段名”。";
        };
        return switch (step) {
            case "newton_rings/4" -> values("R=Δ(D²)/(4Δmλ)，λ 从 nm 换算至 mm", "mm",
                    t.series(Reading::radius)) + "核对环序差是否至少为5。";
            case "air_wedge_thickness/3" -> values("L′=|x₂−x₁|", "mm", t.series(r -> r.distance("x2_mm", "x1_mm")))
                    + "核对所填区间长度和同类条纹计数。";
            case "air_wedge_thickness/4" -> values("d=Ln′λ/(2L′)，λ 从 nm 换算至 μm", "μm", t.series(Reading::thickness));
            case "microscope_length_measurement/3" -> values("长度=|终点−起点|", "mm",
                    t.series(r -> r.distance("end_reading_mm", "start_reading_mm")));
            case "thin_lens_focal_length/3" -> values("实物实像 f=uv/(u+v)", "cm", t.series(Reading::focus));
            case "oscilloscope_usage/3" -> values("f=1000/T(ms)", "Hz", t.series(r -> 1000 / r.positive("period_ms", "ms")));
            case "millikan_oil_drop/3" -> values("下落速度=距离/时间", "mm/s",
                    t.series(r -> r.positive("fall_distance_mm", "mm") / r.positive("fall_time_s", "s")))
                    + "确认同一油滴且已进入匀速区，不能仅凭速度推断电荷。";
            case "photoelectric_effect/2" -> values("同条件下净光电流=测得电流−暗电流", "nA",
                    t.series(r -> r.get("photocurrent_nA", "nA") - r.get("dark_current_nA", "nA")));
            case "solar_cell_iv/3" -> values("输出功率 P=UI", "mW",
                    t.series(r -> r.get("voltage", "V") * r.get("current", "mA")));
            default -> "";
        };
    }

    private String statistics(String step, Table table, String question) {
        // Recalculate the per-row estimates. Never take a mean of running means.
        if ("newton_rings/4".equals(step) && question.contains("曲率半径")) {
            return summarize("逐行复算的曲率半径(mm)", table.series(Reading::radius));
        }
        if ("air_wedge_thickness/4".equals(step) && question.contains("厚度")) {
            return summarize("逐行复算的薄片厚度(μm)", table.series(Reading::thickness));
        }
        if ("thin_lens_focal_length/3".equals(step) && question.contains("焦距")) {
            return summarize("逐行复算的实物实像焦距(cm)", table.series(Reading::focus));
        }
        if ("newton_rings/3".equals(step) && Arrays.stream(table.series(r -> r.count("ring_m"))).distinct().count() > 1) {
            return "本轮有不同级次的暗环，请按级次分别统计同一暗环的重复读数。";
        }
        var matches = table.fields.values().stream().filter(f -> Pattern.compile("(?<![A-Za-z0-9_])"
                        + Pattern.quote(f.getKey()) + "(?![A-Za-z0-9_])").matcher(question).find()
                || f.getLabel() != null && !f.getLabel().isBlank() && question.contains(f.getLabel())).toList();
        if (matches.size() != 1) return "请指定本步要统计的一列，并确认这些行是同一对象、相同条件的独立重复测量。";
        var f = matches.get(0);
        return summarize(label(f), table.column(f.getKey(), f.getUnit()));
    }

    private String summarize(String name, double[] data) {
        if (data.length < 2) return "仅有一次测量，无法估计样本标准差和均值的 A 类标准不确定度。";
        double mean = mean(data);
        double sd = Math.sqrt(sumSquares(data, mean) / (data.length - 1));
        return name + "，均值=" + fmt(mean) + "，样本标准差=" + fmt(sd)
                + "。仅在对同一对象、同条件独立重复测量时，均值的 A 类标准不确定度 s/√n="
                + fmt(sd / Math.sqrt(data.length)) + "。未计入仪器等 B 类分量。";
    }

    private String franckHertz(Table t) {
        var ordinal = t.series(r -> r.count("extremum_number"));
        var peak = t.column("peak_voltage", "V");
        var valley = t.column("valley_voltage", "V");
        for (int i = 0; i < ordinal.length; i++) {
            if (peak[i] >= valley[i] || i > 0 && (ordinal[i] != ordinal[i - 1] + 1 || valley[i - 1] >= peak[i])) {
                return "请核对连续编号和峰、峰后谷、下一峰的电压顺序，排查漏峰后再拟合。";
            }
        }
        var p = regression("序号", "峰位(V)", ordinal, peak);
        var v = regression("序号", "谷位(V)", ordinal, valley);
        return p.text() + v.text() + "两斜率均值对应的激发能约为" + fmt((p.slope() + v.slope()) / 2)
                + " eV。需确认来自同一扫描且无漏峰。";
    }

    private record Table(Map<String, DataFieldConfig> fields, List<Map<String, String>> rows) {
        double[] series(ToDoubleFunction<Reading> formula) {
            var output = new double[rows.size()];
            for (int i = 0; i < output.length; i++) {
                output[i] = formula.applyAsDouble(new Reading(fields, rows.get(i), i + 1));
            }
            return output;
        }

        double[] column(String key, String unit) {
            return series(r -> r.get(key, unit));
        }

        String explicitFit(String question) {
            var matcher = AXIS.matcher(question);
            DataFieldConfig x = null, y = null;
            while (matcher.find()) {
                String name = matcher.group(2).strip();
                var matches = fields.values().stream().filter(f -> name.equals(f.getKey()) || name.equals(f.getLabel())).toList();
                if (matches.size() != 1) throw new NeedsInput("请用本步完整的数值列名称指定横、纵轴。");
                boolean horizontal = "x".equalsIgnoreCase(matcher.group(1)) || "横轴".equals(matcher.group(1));
                if ((horizontal ? x : y) != null) throw new NeedsInput("每个坐标轴只能指定一列。");
                if (horizontal) x = matches.get(0);
                else y = matches.get(0);
            }
            if (x == null || y == null || x == y) return "请指定两个不同的数值列，横轴=字段名，纵轴=字段名。";
            return regression(label(x), label(y), column(x.getKey(), x.getUnit()), column(y.getKey(), y.getUnit())).text()
                    + "仅为所选两列的描述性直线，请确认控制条件和物理模型。";
        }

    }

    private record Reading(Map<String, DataFieldConfig> fields, Map<String, String> row, int index) {
        double get(String key, String unit) {
            var f = fields.get(key);
            if (f == null || !Objects.toString(f.getUnit(), "").equals(Objects.toString(unit, ""))) {
                throw new NeedsInput("本步字段或单位与计算条件不符，暂不套用公式。");
            }
            String raw = row == null ? null : row.get(key);
            if (raw == null || raw.isBlank()) throw new NeedsInput("本轮第" + index + "行缺少" + label(f) + "，请补充后再核算。");
            if (raw.length() <= 120) {
                try {
                    var decimal = new BigDecimal(raw.strip());
                    double value = decimal.doubleValue();
                    if (Double.isFinite(value) && (value != 0 || decimal.signum() == 0)
                            && (f.getMin() == null || value >= f.getMin()) && (f.getMax() == null || value <= f.getMax())) {
                        return value;
                    }
                } catch (NumberFormatException ignored) {
                    // Never echo malformed input into the model's context.
                }
            }
            throw new NeedsInput("本轮第" + index + "行的" + label(f) + "数值无效或超出范围，请核对原记录。");
        }

        double positive(String key, String unit) {
            double value = get(key, unit);
            if (value <= 0) throw new NeedsInput("本轮第" + index + "行的" + label(fields.get(key)) + "应大于零。");
            return value;
        }

        double count(String key) {
            double value = positive(key, "");
            if (Math.rint(value) != value) throw new NeedsInput("本轮第" + index + "行的计数应为正整数。");
            return value;
        }

        double distance(String end, String start) {
            double value = Math.abs(get(end, "mm") - get(start, "mm"));
            if (value == 0) throw new NeedsInput("本轮第" + index + "行两次位置读数重合，请先核对。");
            return value;
        }

        double radius() {
            return positive("delta_D2_mm2", "mm²") * 1e6 / (4 * count("delta_m") * positive("lambda_nm", "nm"));
        }

        double thickness() {
            return positive("L_mm", "mm") * count("fringe_count") * positive("lambda_nm", "nm")
                    / (2000 * positive("L_prime_mm", "mm"));
        }

        double focus() {
            return 1 / (1 / positive("object_distance_cm", "cm") + 1 / positive("image_distance_cm", "cm"));
        }
    }

    private record Fit(double slope, String text) {}

    /** Unweighted, with intercept. Only same-row pairs are admitted and none are silently discarded. */
    private static Fit regression(String xName, String yName, double[] x, double[] y) {
        if (Arrays.stream(x).distinct().count() < 3) {
            throw new NeedsInput("本轮不足三个不同的横坐标，需补充配对读数后再做直线趋势和残差分析。");
        }
        double mx = mean(x), my = mean(y);
        double xx = sumSquares(x, mx), yy = sumSquares(y, my);
        if (Arrays.stream(y).distinct().count() == 1) return new Fit(0, yName + "恒定，斜率为0，R²无定义。");
        if (!(xx > 0 && yy > 0 && Double.isFinite(xx) && Double.isFinite(yy))) throw new NeedsInput("请核对数值量级和单位。");
        double xy = IntStream.range(0, x.length).mapToDouble(i -> (x[i] - mx) * (y[i] - my)).sum();
        double k = xy / xx, b = my - k * mx, sse = 0, maxResidual = 0;
        for (int i = 0; i < x.length; i++) {
            double residual = (y[i] - my) - k * (x[i] - mx);
            sse += residual * residual;
            maxResidual = Math.max(maxResidual, Math.abs(residual));
        }
        return new Fit(k, "带截距最小二乘 x=" + xName + "，y=" + yName + "，斜率=" + fmt(k)
                + "，截距=" + fmt(b) + "，R²=" + fmt(Math.max(0, 1 - sse / yy)) + "，最大绝对残差=" + fmt(maxResidual) + "。");
    }

    private static double mean(double[] values) {
        if (Arrays.stream(values).allMatch(v -> v == values[0])) return values[0];
        return Arrays.stream(values).average().orElseThrow();
    }

    private static double sumSquares(double[] values, double mean) {
        return Arrays.stream(values).map(v -> (v - mean) * (v - mean)).sum();
    }

    private static String label(DataFieldConfig f) {
        String name = Objects.toString(f.getLabel(), f.getKey());
        if (f.getUnit() != null && !f.getUnit().isBlank()) name += "(" + f.getUnit() + ")";
        return name.length() > 80 || name.chars().anyMatch(Character::isISOControl) ? "该列" : name;
    }

    private static String values(String formula, String unit, double[] data) {
        return formula + "（" + unit + "）为 " + Arrays.stream(data).mapToObj(ExpertDataAnalysis::fmt).collect(Collectors.joining("、")) + "。";
    }

    private static String fmt(double value) {
        if (!Double.isFinite(value)) throw new NeedsInput("计算超出数值范围，请核对单位和数量级。");
        if (value == 0) return "0";
        var rounded = BigDecimal.valueOf(value).round(new MathContext(7)).stripTrailingZeros();
        return Math.abs(value) >= 1e-5 && Math.abs(value) < 1e8 ? rounded.toPlainString() : rounded.toString();
    }

    private static final class NeedsInput extends RuntimeException {
        NeedsInput(String message) { super(message); }
    }
}
