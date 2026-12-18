package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.wuxiaozhi.service.ExpertHistoryService;
import com.wuxiaozhi.service.LabSessionService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class OctopPreviewControllerTest {
    private final ObjectMapper json = new ObjectMapper();
    private final ExpertHistoryService history = mock(ExpertHistoryService.class);
    private final LabSessionService labs = mock(LabSessionService.class);
    private final UUID id = UUID.randomUUID();
    private final UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(6L, null);
    private static final String api = "/api/ai/octop-preview";

    private OctopPreviewController controller(String base) {
        return new OctopPreviewController(json, history, labs, new MultipartProperties(), base, "", "", "physics", "local-test");
    }

    @Test void multipartContractsAndCapabilityLimits() throws Exception {
        HttpServer gateway = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        Map<String, String> received = new ConcurrentHashMap<>();
        gateway.createContext("/v1/experts/physics/", request -> {
            String result;
            if ("POST".equals(request.getRequestMethod())) {
                var h = request.getRequestHeaders();
                received.put("name", URLDecoder.decode(h.getFirst("X-Filename"), StandardCharsets.UTF_8));
                received.put("owner", h.getFirst("X-User-Id"));
                received.put("session", h.getFirst("X-Conversation-Id"));
                received.put("application", h.getFirst("X-Octop-App"));
                received.put("auth", h.getFirst("Authorization"));
                received.put("bytes", new String(request.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                result = "{\"id\":\"ticket\",\"workspace_path\":\"private\"}";
            } else {
                result = "{\"defaultMode\":\"plan\",\"maxFileBytes\":104857600,\"maxFiles\":500,\"secret\":\"private\"}";
            }
            byte[] body = result.getBytes(StandardCharsets.UTF_8);
            request.sendResponseHeaders(200, body.length);
            request.getResponseBody().write(body);
            request.close();
        });
        gateway.start();
        try {
            var mvc = MockMvcBuilders.standaloneSetup(controller("http://127.0.0.1:" + gateway.getAddress().getPort()))
                    .setControllerAdvice(new GlobalExceptionHandler()).build();
            mvc.perform(get(api + "/capabilities").principal(auth)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.maxFileBytes").value(1048576)).andExpect(jsonPath("$.secret").doesNotExist());
            var file = new MockMultipartFile("file", "a.csv", "text/csv", "1,2".getBytes(StandardCharsets.UTF_8));
            mvc.perform(multipart(api + "/upload").file(file).param("relativePath", "曲线/测量 1+2.csv")
                    .param("labSessionId", "12").param("conversationId", id.toString()).principal(auth))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.id").value("ticket"))
                    .andExpect(jsonPath("$.workspace_path").doesNotExist());
            assertEquals(Map.of("owner", "6.lab.12", "session", id.toString(), "name", "曲线/测量 1+2.csv",
                    "application", "wuxiaozhi", "auth", "Bearer local-test", "bytes", "1,2"), received);
            verify(labs).requireExpertSession(12L, 6L);
            verify(history).checkAttachmentTarget(id.toString(), 6L, "physics", 12L);
            mvc.perform(multipart(api + "/upload").file(file).param("relativePath", "曲线/../a.csv")
                    .param("conversationId", id.toString()).principal(auth)).andExpect(status().isBadRequest());
        } finally {
            gateway.stop(0);
        }
    }

    @Test void archiveUsesTheAuthenticatedStudentAndExplicitLabScope() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(controller("http://localhost"))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        when(history.setArchived(id.toString(), 6L, "physics", 38L, true))
                .thenReturn(Map.of("id", id.toString(), "archived", true));
        var endpoint = api + "/conversations/" + id + "/archive";
        mvc.perform(patch(endpoint).principal(auth).param("labSessionId", "38")
                .contentType("application/json").content("{\"archived\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.archived").value(true));
        mvc.perform(patch(endpoint).principal(auth).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(api + "/conversations").principal(auth)).andExpect(status().isOk());
        verify(history).list(6L, "physics", null, false);
        verifyNoInteractions(labs);
    }

    @Test void onlyServerMaySetContextIdentityAndUpstreamThread() throws Exception {
        when(history.begin(id.toString(), 6L, "physics", "请检查", "plan", 12L)).thenReturn("thr_123");
        when(labs.expertContext(12L, 6L, 3, true)).thenReturn("现场读数");
        var question = json.readValue("""
                {"message":"请检查","conversationId":"%s","conversationMode":"plan","stepId":3,
                 "labSessionId":12,"includeReadings":true,"attachmentIds":["ticket"],"skills":[],
                 "mcpServers":["ruler"],"reasoningMode":"disabled"}
                """.formatted(id), OctopPreviewController.PreviewQuestion.class);
        var turn = controller("http://localhost").prepareTurn(question, 6L, "plan");
        assertEquals("thr_123", turn.get("thread_id"));
        assertEquals("6.lab.12", turn.get("user_id"));
        assertEquals("现场读数", turn.get("lab_context"));
        assertEquals("disabled", turn.get("reasoning_mode"));
        assertEquals(List.of("ticket"), turn.get("attachment_ids"));
        assertEquals(List.of(), turn.get("skills"));
        assertEquals(List.of("ruler"), turn.get("mcp_servers"));
        assertFalse(turn.containsKey("knowledge_base_ids"));
    }

    @Test void missingReadingsAreExplainedBeforeCreatingAThread() throws Exception {
        when(labs.expertContext(12L, 6L, 3, true)).thenThrow(
                new ResponseStatusException(HttpStatus.BAD_REQUEST, "暂无正式读数"));
        var mvc = MockMvcBuilders.standaloneSetup(controller("http://localhost"))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        mvc.perform(post(api + "/chat/stream").principal(auth)
                .contentType("application/json").accept("text/event-stream", "application/json")
                .content("""
                        {"message":"核查","conversationId":"%s","conversationMode":"ask","stepId":3,
                         "labSessionId":12,"includeReadings":true}
                        """.formatted(id))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("暂无正式读数"));
        verifyNoInteractions(history);
    }
}
