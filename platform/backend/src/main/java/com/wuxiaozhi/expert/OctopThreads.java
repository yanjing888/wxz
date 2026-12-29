package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

final class OctopThreads implements ExpertThreads {
    private static final Set<String> CONTEXT_KEYS = Set.of("system_prompt", "tool_definitions",
            "rules", "skills", "mcp", "subagent_definitions", "conversation");

    @FunctionalInterface
    interface Request {
        JsonNode send(String operation, Scope scope, String threadId) throws IOException;
    }

    private final ObjectMapper json;
    private final Request request;
    private final OctopHistoryMapper mapper;

    OctopThreads(ObjectMapper json, Request request) {
        this.json = json;
        this.request = request;
        this.mapper = new OctopHistoryMapper(json);
    }

    private static void checkThread(String threadId) throws IOException {
        if (threadId == null || !threadId.matches("thr_[a-zA-Z0-9]+")) throw new IOException("Invalid thread");
    }

    @Override public String writableThread(Scope scope, String existingId) throws IOException {
        if (existingId != null) checkThread(existingId);
        var result = request.send("threads", scope, existingId);
        String threadId = result.path("thread_id").asText("");
        checkThread(threadId);
        if (existingId != null && !existingId.equals(threadId)) throw new IOException("Mismatched thread");
        if (result.path("legacy_read_only").asBoolean())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "旧对话仅供查看，请新建对话继续提问");
        return threadId;
    }

    private static int tokenCount(JsonNode value) {
        return value.isIntegralNumber() && value.canConvertToInt() ? value.intValue() : -1;
    }

    @Override public Optional<ContextUsage> contextUsage(Scope scope, String threadId) throws IOException {
        checkThread(threadId);
        JsonNode data = request.send("context-usage", scope, threadId);
        int max = tokenCount(data.path("max_tokens"));
        int used = tokenCount(data.path("used_tokens"));
        if (max <= 0 || used < 0) return Optional.empty();
        var segments = new ArrayList<ContextUsage.Segment>();
        var remaining = new HashSet<>(CONTEXT_KEYS);
        if (data.path("segments").isArray()) {
            for (var item : data.path("segments")) {
                String key = item.path("key").asText("");
                int tokens = tokenCount(item.path("tokens"));
                if (tokens >= 0 && remaining.remove(key)) segments.add(new ContextUsage.Segment(key, tokens));
            }
        }
        return Optional.of(new ContextUsage(max, used, segments));
    }

    @Override public History messages(Scope scope, String threadId) throws IOException {
        checkThread(threadId);
        boolean legacyReadOnly = false;
        long start = System.nanoTime();
        var pages = new ArrayDeque<ArrayNode>();
        int offset = 0;
        while (true) {
            if (System.nanoTime() - start > Duration.ofSeconds(60).toNanos() || offset >= 100_000)
                throw new IOException("History request exceeds limits");
            JsonNode page = request.send("history?limit=200&offset=" + offset, scope, threadId);
            legacyReadOnly |= page.path("legacy_read_only").asBoolean();
            if (page.path("history_loading").asBoolean())
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "专家历史对话加载中，请稍后重试");
            var batch = page.path("messages");
            if (!batch.isArray()) throw new IOException("Malformed history");
            ArrayNode visible = json.createArrayNode();
            for (var message : batch) {
                var row = mapper.message(message);
                if (row != null) visible.add(row);
            }
            // Octop sends the newest page first, with chronological order within each page.
            pages.addFirst(visible);
            if (!page.path("has_more").asBoolean() || batch.isEmpty()) break;
            offset += batch.size();
        }
        var messages = json.createArrayNode();
        pages.forEach(messages::addAll);
        return new History(messages, legacyReadOnly);
    }
}
