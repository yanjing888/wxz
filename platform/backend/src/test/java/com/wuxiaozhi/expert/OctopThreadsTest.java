package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class OctopThreadsTest {
    private final ObjectMapper json = new ObjectMapper();

    private final ExpertThreads.Scope scope = new ExpertThreads.Scope(java.util.UUID.randomUUID().toString(), 7L, 27L);

    @Test void createsAndRestoresOneExpertsThreadsNewestPageFirst() throws IOException {
        var paths = new ArrayList<String>();
        var threads = new OctopThreads(json, (path, owner, thread) -> {
            paths.add(path);
            assertEquals(scope, owner);
            if (path.equals("threads")) {
                assertNull(thread);
                return json.createObjectNode().put("thread_id", "thr_123");
            }
            assertEquals("thr_123", thread);
            if (path.endsWith("offset=0")) return json.readTree("""
                    {"messages":[{},{"role":"assistant","content":"回答"}],"has_more":true,"legacy_read_only":true}
                    """);
            return json.readTree("""
                    {"messages":[{"role":"user","content":"原问题"}],"has_more":false}
                    """);
        });
        assertEquals("thr_123", threads.writableThread(scope, null));
        var history = threads.messages(scope, "thr_123");
        assertTrue(history.legacyReadOnly());
        var result = history.messages();
        assertEquals(2, result.size());
        assertEquals("原问题", result.get(0).get("text").asText());
        assertEquals("回答", result.get(1).get("text").asText());
        assertEquals(List.of("threads", "history?limit=200&offset=0", "history?limit=200&offset=2"), paths);
    }

    @Test void loadingIsRetryableAndBadThreadIdsNeverReachGateway() {
        var paths = new ArrayList<String>();
        var threads = new OctopThreads(json, (path, owner, thread) -> {
            paths.add(path);
            return json.createObjectNode().put("history_loading", true);
        });
        assertThrows(IOException.class, () -> threads.messages(scope, "thr_1/../2"));
        assertThrows(IOException.class, () -> threads.contextUsage(scope, "thr_2/../1"));
        assertThrows(IOException.class, () -> threads.writableThread(scope, "thr_1/../2"));
        assertTrue(paths.isEmpty());
        assertEquals(503, assertThrows(ResponseStatusException.class,
                () -> threads.messages(scope, "thr_1")).getStatusCode().value());
        assertEquals(1, paths.size());
    }

    @Test void readsOnlyContextTotalsAndKnownNonNegativeTokenCounts() throws IOException {
        var threads = new OctopThreads(json, (path, owner, thread) -> {
            assertEquals("context-usage", path);
            assertEquals(scope, owner);
            assertEquals("thr_123", thread);
            return json.readTree("""
                    {"max_tokens":1000000,"used_tokens":26600,"decision_saved":0,"segments":[
                        {"key":"system_prompt","tokens":444,"prompt":"private"},
                        {"key":"tool_definitions","tokens":"12000"},{"key":"rules","tokens":-1},
                        {"key":"skills","tokens":2.7},{"key":"mcp","tokens":0},
                        {"key":"subagent_definitions","tokens":809},{"key":"conversation","tokens":10000},
                        {"key":"conversation","tokens":1},{"key":"unknown","tokens":23}]}
                    """);
        });
        var usage = threads.contextUsage(scope, "thr_123").orElseThrow();
        assertEquals(1000000, usage.maxTokens());
        assertEquals(26600, usage.usedTokens());
        assertEquals(List.of("system_prompt", "mcp", "subagent_definitions", "conversation"),
                usage.segments().stream().map(ExpertThreads.ContextUsage.Segment::key).toList());
        assertEquals(444, usage.segments().get(0).tokens());
        assertFalse(json.writeValueAsString(usage).contains("private"));
    }

    @Test void malformedWindowIsUnavailableButZeroUsageIsValid() throws IOException {
        var data = json.createObjectNode();
        var threads = new OctopThreads(json, (p, t, b) -> data);
        assertTrue(threads.contextUsage(scope, "thr_123").isEmpty());
        data.put("max_tokens", 0).put("used_tokens", 0);
        assertTrue(threads.contextUsage(scope, "thr_123").isEmpty());
        data.put("max_tokens", 1000).put("used_tokens", -1);
        assertTrue(threads.contextUsage(scope, "thr_123").isEmpty());
        data.put("used_tokens", 0);
        assertEquals(0, threads.contextUsage(scope, "thr_123").orElseThrow().usedTokens());
    }

    @Test void refusesMissingSwappedAndLegacyBindings() throws IOException {
        var data = json.createObjectNode();
        var threads = new OctopThreads(json, (path, owner, thread) -> {
            assertEquals("threads", path);
            assertEquals(scope, owner);
            assertEquals("thr_original", thread);
            return data;
        });
        assertThrows(IOException.class, () -> threads.writableThread(scope, "thr_original"));
        data.put("thread_id", "thr_other");
        assertThrows(IOException.class, () -> threads.writableThread(scope, "thr_original"));
        data.put("thread_id", "thr_original").put("legacy_read_only", true);
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> threads.writableThread(scope, "thr_original")).getStatusCode().value());
        data.put("legacy_read_only", false);
        assertEquals("thr_original", threads.writableThread(scope, "thr_original"));
    }
}
