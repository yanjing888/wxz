package com.wuxiaozhi.expert;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.regex.Pattern;

/** Only the fields displayed by the student chat may leave the backend. */
final class OctopHistoryMapper {
    private static final String CONTEXT = "[WXZ_LAB_CONTEXT]";
    private static final Pattern STEP = Pattern.compile("\n第 ([0-9]{1,9}) 步：");
    private static final Pattern INVALID_PATH = Pattern.compile("[\\p{Cntrl}\\\\:]|(?:^|/)\\.{0,2}(?:/|$)");
    private final ObjectMapper mapper;

    OctopHistoryMapper(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    ObjectNode message(JsonNode raw) {
        if (raw == null || !raw.isObject()) return null;
        String role = raw.path("role").asText();
        boolean user = role.equals("user");
        if (!user && !role.equals("assistant")) return null;

        ObjectNode row = mapper.createObjectNode();
        row.put("role", user ? "user" : "ai");
        row.put("streaming", false);
        ArrayNode attachments = row.putArray("attachments");
        ArrayNode statuses = row.putArray("statuses");
        JsonNode inbound = raw.path("inbound_attachments");
        boolean hasInbound = inbound.isArray() && !inbound.isEmpty();
        JsonNode content = raw.path("content");
        StringBuilder text = new StringBuilder(content.isTextual() ? content.textValue() : "");
        if (content.isArray()) {
            for (JsonNode block : content) {
                switch (block.path("type").asText()) {
                    case "text" -> text.append(block.path("text").asText(""));
                    case "image", "file", "image_url" -> {
                        if (user && !hasInbound) addAttachment(attachments, block);
                    }
                    case "thinking", "reasoning" -> {
                        if (!user) {
                            int number = statuses.size() + 1;
                            statuses.addObject().put("kind", "thinking").put("number", number)
                                    .put("text", block.path("thinking").asText(block.path("text").asText("")));
                        }
                    }
                }
            }
        }
        if (user && hasInbound) inbound.forEach(item -> addAttachment(attachments, item));
        String body = user ? removeContext(row, text.toString()) : text.toString();
        if (body.isEmpty() && statuses.isEmpty() && attachments.isEmpty()) return null;
        return row.put("text", body);
    }

    private String removeContext(ObjectNode row, String text) {
        if (!text.startsWith(CONTEXT)) return text;
        int end = text.indexOf('\n');
        if (end == -1) return "";
        try {
            JsonNode context = mapper.readTree(text.substring(CONTEXT.length(), end));
            if (context != null && context.isTextual()) {
                if (context.asText().contains("\n本轮仿真摘要（")) row.put("includeSimulationProgress", true);
                var step = STEP.matcher(context.asText());
                if (step.find()) {
                    row.put("stepId", Integer.parseInt(step.group(1)));
                    if (context.asText().contains("\n本步正式读数（")) row.put("includeReadings", true);
                }
            }
        } catch (JsonProcessingException ignored) {
            // Discard even a malformed context line so that raw readings stay private.
        }
        return text.substring(end + 1);
    }

    private void addAttachment(ArrayNode attachments, JsonNode item) {
        String name = item.path("filename").textValue();
        if (name == null || name.isBlank()) name = item.path("name").textValue();
        if (name == null || name.isBlank() || name.startsWith("inbound/")
                || name.equals(item.path("workspace_path").textValue()) || INVALID_PATH.matcher(name).find()) return;
        if (name.codePointCount(0, name.length()) > 4096) name = name.substring(0, name.offsetByCodePoints(0, 4096));
        attachments.addObject().put("name", name);
    }
}
