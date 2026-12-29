package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.util.List;
import java.util.Optional;

/** Called after the backend has verified user, expert and lab ownership. */
public interface ExpertThreads {
    record Scope(String conversationId, long userId, Long labSessionId) {
        public String owner() {
            return labSessionId == null ? Long.toString(userId) : userId + ".lab." + labSessionId;
        }
    }

    record History(JsonNode messages, boolean legacyReadOnly) {}

    /** Without an existing id the gateway creates the binding idempotently. Otherwise it must match. */
    String writableThread(Scope scope, String existingId) throws IOException;
    History messages(Scope scope, String threadId) throws IOException;

    record ContextUsage(int maxTokens, int usedTokens, List<Segment> segments) {
        public record Segment(String key, int tokens) {}
    }

    Optional<ContextUsage> contextUsage(Scope scope, String threadId) throws IOException;
}
