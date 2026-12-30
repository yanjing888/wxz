package com.wuxiaozhi.service;

import com.wuxiaozhi.dto.experiment.ExperimentConfig;

import java.util.*;
import java.util.regex.Pattern;

/** Selects excerpts from one server-resolved experiment. No student state or conversation lookup. */
public final class ExpertMaterialService {
    private static final Pattern HEADING = Pattern.compile("^(#{1,6})\\s+(.+)$");
    private static final Pattern STEP = Pattern.compile(
            "(?i)^(?:[\\w-]+\\.step\\.|step\\s*|步骤\\s*|第\\s*(?=\\S{1,3}\\s*步))"
                    + "(\\d{1,2}|[一二三四五六七八九]|[一二三四五六七八九]?十[一二三四五六七八九]?)"
                    + "(?:\\.teaching|\\s*步)?(?:[\\s：:、.](.*))?$");
    private static final Pattern INTERNAL = Pattern.compile(
            "(?i)Dify|visual-rules|section_key|\\{\\{|\\[WXZ_|本步正式读数|第\\s*\\d+\\s*步\\s*[：:]");
    private static final Pattern TERM = Pattern.compile("(?=([\\p{IsHan}]{2}))|[a-z0-9_]{2,}");
    private final ExperimentConfigService configs;

    public ExpertMaterialService(ExperimentConfigService configs) {
        this.configs = configs;
    }

    public String select(ExperimentConfig exp, Integer stepId, String question, int maxChars) {
        if (exp == null || maxChars <= 0) return "";
        boolean active = !exp.simulationOnly() && stepId != null && exp.getSteps() != null
                && exp.getSteps().containsKey(stepId.toString());
        var chunks = new ArrayList<Chunk>();
        parse(guide(exp), active ? stepId : null, chunks);
        if (chunks.isEmpty()) {
            add(chunks, "实验简介", exp.getDescription());
            if (active) add(chunks, "操作要点", exp.getSteps().get(stepId.toString()).getDesc());
        }
        return rankedGuide(chunks, question, maxChars);
    }

    String simulationGuide(ExperimentConfig exp, String question, int maxChars) {
        if (exp == null || !exp.hasPhysicsLab() || maxChars <= 0) return "";
        var chunks = new ArrayList<Chunk>();
        // Only a simulation turn can use virtual instructions. Never match on physical step number.
        if (exp.getSimulation().getGuideSteps() != null) {
            for (var item : exp.getSimulation().getGuideSteps()) {
                if (item == null || item.instruction() == null) continue;
                String record = item.record() == null ? "" : " 记录项：" + item.record();
                add(chunks, "仿真操作 · " + Objects.toString(item.title(), ""), item.instruction() + record);
            }
        }
        return rankedGuide(chunks, question, maxChars);
    }

    private String rankedGuide(List<Chunk> chunks, String question, int maxChars) {
        String query = Objects.toString(question, "");
        var terms = terms(query);
        var ranked = chunks.stream()
                .map(chunk -> new Match(chunk, score(chunk, query, terms)))
                .filter(match -> match.score() > 0)
                .sorted(Comparator.comparingInt(Match::score).reversed())
                .toList();
        var output = new StringJoiner("\n");
        for (var match : ranked) {
            var chunk = match.chunk();
            String excerpt = "「" + chunk.title() + "」" + chunk.body();
            if (output.length() == 0) output.add(clip(excerpt, maxChars));
            else if (output.length() + 1 + excerpt.length() <= maxChars) output.add(excerpt);
            if (output.length() >= maxChars) break;
        }
        return output.toString();
    }

    private String guide(ExperimentConfig exp) {
        // A school may explicitly clear or replace the guide. Don't cache an earlier revision.
        if (exp.getTeachingContent() != null) return exp.getTeachingContent();
        if (exp.getCode() == null || !exp.getCode().matches("[a-zA-Z0-9_-]{1,128}")) return "";
        try {
            return Objects.toString(configs.readTeachingKnowledge(exp.getCode()), "");
        } catch (NoSuchElementException missing) {
            return "";
        }
    }

    private static void parse(String text, Integer stepId, List<Chunk> chunks) {
        String title = "教学资料";
        int skipDepth = Integer.MAX_VALUE;
        var body = new StringBuilder();
        for (String raw : text.lines().toList()) {
            String line = raw.strip();
            var heading = HEADING.matcher(line);
            boolean markdown = heading.matches();
            if (markdown || STEP.matcher(line).matches()) {
                add(chunks, title, body.toString());
                body.setLength(0);
                int depth = markdown ? heading.group(1).length() : 6;
                if (depth > skipDepth) continue;
                skipDepth = Integer.MAX_VALUE;
                title = markdown ? heading.group(2).replaceFirst("^[一二三四五六七八九十]+、", "") : line;
                var step = STEP.matcher(title);
                if (step.matches()) {
                    if (stepId == null || stepId != stepNumber(step.group(1))) skipDepth = depth;
                    else if (!markdown && step.group(2) != null) body.append(step.group(2)).append(' ');
                    title = "操作要点";
                } else if (INTERNAL.matcher(title).find() || title.contains("检索") || title.contains("报告建议结构")) {
                    skipDepth = depth;
                }
            } else if (skipDepth == Integer.MAX_VALUE && !line.isBlank()
                    && !line.startsWith("```") && !INTERNAL.matcher(line).find()) {
                body.append(line.replace("`", "")).append(' ');
            }
        }
        add(chunks, title, body.toString());
    }

    // Teacher-authored guides may use 第一步 or 步骤十二, with or without Markdown.
    private static int stepNumber(String text) {
        if (Character.isDigit(text.charAt(0))) return Integer.parseInt(text);
        String digits = "一二三四五六七八九";
        int split = text.indexOf('十');
        if (split < 0) return digits.indexOf(text) + 1;
        int tens = split == 0 ? 1 : digits.indexOf(text.charAt(0)) + 1;
        int ones = split + 1 == text.length() ? 0 : digits.indexOf(text.charAt(split + 1)) + 1;
        return 10 * tens + ones;
    }

    private static void add(List<Chunk> chunks, String title, String text) {
        if (text == null || text.isBlank() || INTERNAL.matcher(title).find() || INTERNAL.matcher(text).find()) return;
        // Keep formulas together, but allow a relevant paragraph late in a long school guide to match.
        String body = text.strip();
        for (int start = 0; start < body.length();) {
            int end = Math.min(start + 500, body.length());
            if (end < body.length()) {
                int stop = body.lastIndexOf('。', end - 1);
                if (stop >= start) end = stop + 1;
                else if (Character.isHighSurrogate(body.charAt(end - 1))) end--;
            }
            chunks.add(new Chunk(clip(title, 60), body.substring(start, end).strip()));
            start = end;
        }
    }

    private static int score(Chunk chunk, String query, Set<String> queryTerms) {
        String title = chunk.title();
        int base = 1;
        if (title.startsWith("仿真操作 · ")) {
            title = title.substring("仿真操作 · ".length());
            if (overlap(title + " " + chunk.body(), queryTerms) == 0) return 0;
            base = 5;
        } else if (title.contains("原理")) base = any(query, "原理", "为何", "为什么", "公式", "推导") ? 30 : 9;
        else if (title.contains("数据处理") || title.contains("计算"))
            base = any(query, "数据", "计算", "怎么算", "拟合", "读数", "斜率", "换向", "单位") ? 24 : 6;
        else if (title.contains("仪器") || title.contains("器材"))
            base = any(query, "仪器", "器材", "工具", "材料") ? 24 : 4;
        else if (title.contains("误差") || title.contains("注意"))
            base = any(query, "误差", "偏差", "不确定", "异常", "注意", "安全") ? 24 : 5;
        else if (title.equals("操作要点"))
            base = any(query, "操作", "怎么做", "怎么办", "下一步", "接下来", "调节") ? 24 : 8;
        else if (title.contains("讨论") || title.contains("报告")) base = 0;
        else if (title.contains("目的")) base = query.contains("目的") ? 24 : 3;
        return base + overlap(title, queryTerms) * 6 + overlap(chunk.body(), queryTerms) * 3;
    }

    private static boolean any(String text, String... choices) {
        for (String choice : choices) if (text.contains(choice)) return true;
        return false;
    }

    private static int overlap(String text, Set<String> queryTerms) {
        if (queryTerms.isEmpty()) return 0;
        var words = terms(text);
        words.retainAll(queryTerms);
        return words.size();
    }

    private static Set<String> terms(String text) {
        var words = new HashSet<String>();
        var matcher = TERM.matcher(text.toLowerCase(Locale.ROOT));
        while (matcher.find()) words.add(matcher.group(1) == null ? matcher.group() : matcher.group(1));
        return words;
    }

    private static String clip(String text, int limit) {
        if (text.length() <= limit) return text;
        int end = limit - 1;
        if (end > 0 && Character.isHighSurrogate(text.charAt(end - 1))) end--;
        return text.substring(0, end) + "…";
    }

    private record Chunk(String title, String body) {}
    private record Match(Chunk chunk, int score) {}
}
