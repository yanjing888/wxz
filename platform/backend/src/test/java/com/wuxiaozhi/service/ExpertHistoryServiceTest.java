package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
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
    @Test void archiveIsReversibleScopedAndNeverRemovesOrReplacesTheThread() {
        var repo = mock(ExpertConversationRepository.class);
        var service = new ExpertHistoryService(repo, new ObjectMapper(), "", "");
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
        var service = new ExpertHistoryService(repository, new ObjectMapper(), "", "");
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
        server.createContext("/history/thr_test", exchange -> {
            assertEquals("Bearer test-key", exchange.getRequestHeaders().getFirst("Authorization"));
            byte[] body = "{\"messages\":[{\"role\":\"ai\",\"text\":\"from Octop\"}]}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        try {
            var service = new ExpertHistoryService(repository, new ObjectMapper(), "http://127.0.0.1:" + server.getAddress().getPort(), "test-key");
            var messages = (com.fasterxml.jackson.databind.JsonNode) service.get(id, 1L, "expert").get("messages");
            assertEquals("from Octop", messages.get(0).path("text").asText());
            assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.get(id, 2L, "expert")).getStatusCode().value());
            assertThrows(ResponseStatusException.class, () -> service.get(id, 1L, "other"));
            assertThrows(ResponseStatusException.class, () -> service.begin(id, 2L, "expert", "overwrite", "ask"));
        } finally { server.stop(0); }
    }

    @Test void storesRoutingMetadataAndPreservesTitleAcrossFollowUps() {
        ExpertConversationRepository repository = mock(ExpertConversationRepository.class);
        Map<String, ExpertConversation> records = new HashMap<>();
        when(repository.findById(anyString())).thenAnswer(c -> Optional.ofNullable(records.get(c.getArgument(0))));
        when(repository.saveAndFlush(any())).thenAnswer(c -> {
            ExpertConversation link = c.getArgument(0); records.put(link.getId(), link); return link;
        });
        var service = new ExpertHistoryService(repository, new ObjectMapper(), "", "");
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
