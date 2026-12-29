package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.expert.ExpertConnection;
import com.wuxiaozhi.expert.ExpertThreads;
import java.io.IOException;
import org.springframework.mock.env.MockEnvironment;
import com.wuxiaozhi.entity.ExpertConversation;
import com.wuxiaozhi.repository.ExpertConversationRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.net.InetSocketAddress;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ExpertHistoryServiceTest {
    @Test void contextUsageChecksScopeBeforeReadingMappedThreadAndToleratesUnavailableOctop() throws Exception {
        var repo = mock(ExpertConversationRepository.class);
        var connection = mock(ExpertConnection.class);
        var threads = mock(ExpertThreads.class);
        var service = new ExpertHistoryService(repo, connection);
        String id = UUID.randomUUID().toString();
        var link = new ExpertConversation();
        link.setId(id); link.setUserId(7L); link.setExpertId("physics"); link.setLabSessionId(88L);
        link.setThreadId("thr_owner");
        when(repo.findById(id)).thenReturn(Optional.of(link));
        assertThrows(ResponseStatusException.class, () -> service.contextUsage(id, 8L, "physics", 88L));
        assertThrows(ResponseStatusException.class, () -> service.contextUsage(id, 7L, "other", 88L));
        assertThrows(ResponseStatusException.class, () -> service.contextUsage(id, 7L, "physics", 89L));
        assertThrows(ResponseStatusException.class, () -> service.contextUsage(id, 7L, "physics", null));
        verifyNoInteractions(connection);
        when(connection.threads("physics")).thenReturn(threads);
        var snapshot = Optional.of(new ExpertThreads.ContextUsage(1000, 30, List.of()));
        when(threads.contextUsage(new ExpertThreads.Scope(id, 7L, 88L), "thr_owner")).thenReturn(snapshot).thenThrow(new IOException());
        assertEquals(snapshot, service.contextUsage(id, 7L, "physics", 88L));
        assertTrue(service.contextUsage(id, 7L, "physics", 88L).isEmpty());
        verify(threads, never()).writableThread(any(), any());
        verify(threads, never()).messages(any(), anyString());
    }
    private static ExpertConnection connectionWithWritableBindings() {
        var connection = mock(ExpertConnection.class);
        var threads = mock(ExpertThreads.class);
        when(connection.threads(anyString())).thenReturn(threads);
        try {
            when(threads.writableThread(any(), any())).thenAnswer(c -> c.getArgument(1, String.class));
        } catch (IOException unexpected) {
            throw new AssertionError(unexpected);
        }
        return connection;
    }
    @Test void archiveIsReversibleScopedAndNeverRemovesOrReplacesTheThread() {
        var repo = mock(ExpertConversationRepository.class);
        var service = new ExpertHistoryService(repo, connectionWithWritableBindings());
        String id = UUID.randomUUID().toString();
        var link = new ExpertConversation();
        link.setId(id); link.setUserId(7L); link.setExpertId("physics"); link.setLabSessionId(88L);
        link.setTitle("牛顿环"); link.setThreadId("thr_original");
        var lastQuestion = link.getUpdatedAt();
        when(repo.findById(id)).thenReturn(Optional.of(link));
        when(repo.findByUserIdAndExpertIdAndLabSessionIdOrderByUpdatedAtDesc(7L, "physics", 88L))
                .thenReturn(List.of(link));
        assertThrows(ResponseStatusException.class, () -> service.setArchived(id, 8L, "physics", 88L, true));
        assertThrows(ResponseStatusException.class, () -> service.setArchived(id, 7L, "other", 88L, true));
        assertThrows(ResponseStatusException.class, () -> service.setArchived(id, 7L, "physics", null, true));
        assertThrows(ResponseStatusException.class, () -> service.setArchived(id, 7L, "physics", 89L, true));
        assertNull(link.getArchivedAt());
        assertEquals(true, service.setArchived(id, 7L, "physics", 88L, true).get("archived"));
        var firstArchive = link.getArchivedAt();
        service.setArchived(id, 7L, "physics", 88L, true);
        verify(repo, times(1)).saveAndFlush(link);
        assertEquals(firstArchive, link.getArchivedAt());
        assertTrue(service.list(7L, "physics", 88L).isEmpty());
        assertEquals(true, service.list(7L, "physics", 88L, true).get(0).get("archived"));
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.begin(id, 7L, "physics", "提问", "ask", 88L)).getStatusCode().value());
        assertThrows(ResponseStatusException.class, () -> service.checkAttachmentTarget(id, 7L, "physics", 88L));
        assertThrows(ResponseStatusException.class, () -> service.setArchived(id, 8L, "physics", 88L, false));
        assertEquals(false, service.setArchived(id, 7L, "physics", 88L, false).get("archived"));
        assertEquals(lastQuestion, link.getUpdatedAt());
        assertEquals("牛顿环", service.list(7L, "physics", 88L).get(0).get("title"));
        assertEquals("thr_original", service.begin(id, 7L, "physics", "复测", "ask", 88L));
        verify(repo, never()).delete(any());
    }
    @Test void labConversationCannotBeRestoredReusedOrUploadedIntoFromAnotherScope() {
        var repository = mock(ExpertConversationRepository.class);
        var service = new ExpertHistoryService(repository, connectionWithWritableBindings());
        String id = UUID.randomUUID().toString();
        var link = new ExpertConversation();
        link.setId(id); link.setUserId(1L); link.setExpertId("physics"); link.setLabSessionId(21L);
        link.setTitle("first"); link.setThreadId("thr_existing");
        when(repository.findById(id)).thenReturn(Optional.of(link));
        when(repository.findByUserIdAndExpertIdAndLabSessionIdOrderByUpdatedAtDesc(1L, "physics", 21L))
                .thenReturn(List.of(link));
        assertEquals(1, service.list(1L, "physics", 21L).size());
        assertTrue(service.list(1L, "physics", null).isEmpty());
        assertThrows(ResponseStatusException.class, () -> service.get(id, 1L, "physics", null));
        assertThrows(ResponseStatusException.class, () -> service.begin(id, 1L, "physics", "again", "ask", 22L));
        assertThrows(ResponseStatusException.class, () -> service.checkAttachmentTarget(id, 1L, "physics", 22L));
        assertThrows(ResponseStatusException.class, () -> service.checkAttachmentTarget(id, 2L, "physics", 21L));
        assertDoesNotThrow(() -> service.checkAttachmentTarget(id, 1L, "physics", 21L));
    }
    @Test void readsActualMessagesFromUpstreamAndChecksOwnerBeforeRequest() throws Exception {
        String id = UUID.randomUUID().toString();
        ExpertConversation link = new ExpertConversation();
        link.setId(id); link.setUserId(1L); link.setExpertId("expert"); link.setMode("ask");
        link.setThreadId("thr_test");
        ExpertConversationRepository repository = mock(ExpertConversationRepository.class);
        when(repository.findById(id)).thenReturn(Optional.of(link));
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var requests = new java.util.concurrent.CopyOnWriteArrayList<String>();
        server.createContext("/v1/experts/expert/", exchange -> {
            var headers = exchange.getRequestHeaders();
            String operation = exchange.getRequestURI().getPath().substring("/v1/experts/expert/".length());
            requests.add(operation);
            boolean ok = "Bearer test-key".equals(headers.getFirst("Authorization"))
                    && "school-1".equals(headers.getFirst("X-Octop-App"))
                    && "1".equals(headers.getFirst("X-User-Id"))
                    && id.equals(headers.getFirst("X-Conversation-Id"))
                    && "thr_test".equals(headers.getFirst("X-Thread-Id"));
            String result = switch (operation) {
                case "threads" -> {
                    ok &= "POST".equals(exchange.getRequestMethod())
                            && Arrays.equals("{}".getBytes(), exchange.getRequestBody().readAllBytes());
                    yield "{\"thread_id\":\"thr_test\",\"legacy_read_only\":true}";
                }
                case "history" -> """
                        {"legacy_read_only":true,"messages":[{"role":"assistant","content":"from Octop"}]}
                        """;
                case "context-usage" -> "{\"max_tokens\":100,\"used_tokens\":3}";
                default -> throw new AssertionError(operation);
            };
            byte[] body = result.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(ok ? 200 : 400, body.length);
            exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        try {
            var connection = new ExpertConnection(new ObjectMapper(), new MockEnvironment()
                    .withProperty("octop.preview.app-id", "school-1")
                    .withProperty("octop.preview.expert-id", "expert")
                    .withProperty("octop.preview.base-url", "http://127.0.0.1:" + server.getAddress().getPort())
                    .withProperty("octop.preview.gateway-key", "test-key"));
            var service = new ExpertHistoryService(repository, connection);
            assertEquals(3, service.contextUsage(id, 1L, "expert", null).orElseThrow().usedTokens());
            var page = service.get(id, 1L, "expert");
            assertEquals(true, page.get("legacyReadOnly"));
            assertFalse(page.containsKey("threadId"));
            var messages = (com.fasterxml.jackson.databind.JsonNode) page.get("messages");
            assertEquals("from Octop", messages.get(0).path("text").asText());
            assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.get(id, 2L, "expert")).getStatusCode().value());
            assertThrows(ResponseStatusException.class, () -> service.get(id, 1L, "other"));
            assertThrows(ResponseStatusException.class, () -> service.begin(id, 2L, "expert", "overwrite", "ask"));
            assertEquals(409, assertThrows(ResponseStatusException.class,
                    () -> service.begin(id, 1L, "expert", "overwrite", "plan")).getStatusCode().value());
            assertEquals(409, assertThrows(ResponseStatusException.class,
                    () -> service.checkAttachmentTarget(id, 1L, "expert", null)).getStatusCode().value());
            assertEquals(List.of("context-usage", "history", "threads", "threads"), requests);
            verify(repository, never()).saveAndFlush(any());
            assertEquals("ask", link.getMode());
            assertEquals("thr_test", link.getThreadId());
        } finally { server.stop(0); }
    }

    @Test void uploadBeforeFirstQuestionUsesSameBindingAndNeverLetsStudentSelectThread() throws Exception {
        String id = UUID.randomUUID().toString();
        var repository = mock(ExpertConversationRepository.class);
        var stored = new java.util.concurrent.atomic.AtomicReference<ExpertConversation>();
        when(repository.findById(id)).thenAnswer(call -> Optional.ofNullable(stored.get()));
        when(repository.saveAndFlush(any())).thenAnswer(call -> {
            stored.set(call.getArgument(0));
            return stored.get();
        });
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var headers = new java.util.concurrent.CopyOnWriteArrayList<String>();
        server.createContext("/v1/experts/physics/threads", exchange -> {
            var h = exchange.getRequestHeaders();
            headers.add(Objects.toString(h.getFirst("X-Thread-Id"), "new"));
            boolean ok = "7.lab.5".equals(h.getFirst("X-User-Id")) && id.equals(h.getFirst("X-Conversation-Id"))
                    && "school@1".equals(h.getFirst("X-Octop-App")) && "Bearer unit".equals(h.getFirst("Authorization"));
            byte[] result = "{\"thread_id\":\"thr_first\",\"legacy_read_only\":false}".getBytes();
            exchange.sendResponseHeaders(ok ? 200 : 400, result.length);
            exchange.getResponseBody().write(result);
            exchange.close();
        });
        server.start();
        try {
            var connection = new ExpertConnection(new ObjectMapper(), new MockEnvironment()
                    .withProperty("octop.preview.base-url", "http://127.0.0.1:" + server.getAddress().getPort())
                    .withProperty("octop.preview.expert-id", "physics")
                    .withProperty("octop.preview.app-id", "school@1")
                    .withProperty("octop.preview.gateway-key", "unit"));
            var service = new ExpertHistoryService(repository, connection);
            assertEquals("thr_first", service.checkAttachmentTarget(id, 7, "physics", 5L));
            assertNull(stored.get());
            assertEquals("thr_first", service.begin(id, 7, "physics", "请看这张图", "ask", 5L));
            assertEquals("thr_first", service.begin(id, 7, "physics", "然后呢", "ask", 5L));
            assertEquals("请看这张图", stored.get().getTitle());
            assertEquals("thr_first", stored.get().getThreadId());
            assertThrows(ResponseStatusException.class, () -> service.begin(id, 7, "physics", "跨实验", "ask", 6L));
            assertEquals(List.of("new", "new", "thr_first"), headers);
        } finally { server.stop(0); }
    }

    @Test void storesRoutingMetadataAndPreservesTitleAcrossFollowUps() {
        ExpertConversationRepository repository = mock(ExpertConversationRepository.class);
        Map<String, ExpertConversation> records = new HashMap<>();
        when(repository.findById(anyString())).thenAnswer(c -> Optional.ofNullable(records.get(c.getArgument(0))));
        when(repository.saveAndFlush(any())).thenAnswer(c -> {
            ExpertConversation link = c.getArgument(0); records.put(link.getId(), link); return link;
        });
        var service = new ExpertHistoryService(repository, connectionWithWritableBindings());
        String id = UUID.randomUUID().toString();
        ExpertConversation link = new ExpertConversation();
        link.setId(id); link.setUserId(1L); link.setExpertId("expert"); link.setTitle("first question"); link.setThreadId("thr_existing");
        records.put(id, link);
        assertEquals("thr_existing", service.begin(id, 1L, "expert", "follow up", "plan"));
        assertEquals("first question", records.get(id).getTitle());
        assertEquals("plan", records.get(id).getMode());
        assertEquals(1, records.size());
    }
}
