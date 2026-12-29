package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.expert.ExpertConnection;
import com.wuxiaozhi.expert.ExpertThreads.ContextUsage;
import org.springframework.mock.env.MockEnvironment;
import com.sun.net.httpserver.HttpServer;
import com.wuxiaozhi.service.ExpertHistoryService;
import com.wuxiaozhi.service.LabSessionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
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
    private final com.wuxiaozhi.service.PhysicsLabService simulations = mock(com.wuxiaozhi.service.PhysicsLabService.class);
    private final UUID id = UUID.randomUUID();
    private final UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(6L, null);
    private static final String api = "/api/ai/octop-preview";

    private OctopPreviewController controller(String base) {
        var connection = new ExpertConnection(json, new MockEnvironment()
                .withProperty("octop.preview.base-url", base)
                .withProperty("octop.preview.expert-id", "physics")
                .withProperty("octop.preview.gateway-key", "local-test"));
        return new OctopPreviewController(json, history, labs, new MultipartProperties(), connection, simulations, mock(com.wuxiaozhi.service.ExpertCaptureService.class));
    }

    @Test void missingRelayExpertDisablesOnlyTheExpertAndReportsSafeReason(@TempDir Path dir) throws Exception {
        var file = Files.writeString(dir.resolve("expert-relay.json"), "{\"password\":\"private\"}");
        var connection = new ExpertConnection(json, new MockEnvironment()
                .withProperty("octop.preview.relay-config", file.toString())
                .withProperty("octop.preview.base-url", "http://localhost")
                .withProperty("octop.preview.expert-id", "other"));
        var controller = new OctopPreviewController(json, history, labs, new MultipartProperties(), connection, simulations, mock(com.wuxiaozhi.service.ExpertCaptureService.class));
        var mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
        mvc.perform(get(api).principal(auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false)).andExpect(jsonPath("$.labEnabled").value(false))
                .andExpect(jsonPath("$.message").value("物理专家未配置，请联系管理员设置 expertId"));
        mvc.perform(get(api + "/conversations").principal(auth)).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("物理专家未配置，请联系管理员设置 expertId"));
        verifyNoInteractions(history, labs);
        connection.close();
    }

    @Test void contextUsageIsAuthenticatedScopedAndOptional() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(controller("http://localhost"))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        var endpoint = api + "/conversations/" + id + "/context-usage";
        mvc.perform(get(endpoint)).andExpect(status().isUnauthorized());
        for (String param : List.of("threadId", "thread_id")) {
            mvc.perform(get(endpoint).principal(auth).param(param, "thr_other")).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(history);
        when(history.contextUsage(id.toString(), 6L, "physics", 38L))
                .thenReturn(Optional.of(new ContextUsage(1000000, 26600, List.of(new ContextUsage.Segment("system_prompt", 444)))))
                .thenReturn(Optional.empty())
                .thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE));
        mvc.perform(get(endpoint).principal(auth).param("labSessionId", "38")).andExpect(status().isOk())
                .andExpect(content().json("""
                        {"maxTokens":1000000,"usedTokens":26600,"segments":[{"key":"system_prompt","tokens":444}]}
                        """, true));
        mvc.perform(get(endpoint).principal(auth).param("labSessionId", "38")).andExpect(status().isNoContent());
        mvc.perform(get(endpoint).principal(auth).param("labSessionId", "38")).andExpect(status().isNoContent());
        when(history.contextUsage(id.toString(), 6L, "physics", null))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));
        mvc.perform(get(endpoint).principal(auth)).andExpect(status().isNotFound());
    }

    @Test void applicationOrExpertAccessDeniedDisablesOnlyTheExpert() throws Exception {
        HttpServer gateway = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        gateway.createContext("/v1/experts/physics/capabilities", request -> {
            byte[] body = "private gateway error".getBytes(StandardCharsets.UTF_8);
            request.sendResponseHeaders(403, body.length);
            request.getResponseBody().write(body);
            request.close();
        });
        gateway.start();
        try {
            var preview = controller("http://127.0.0.1:" + gateway.getAddress().getPort());
            var available = preview.availability();
            assertEquals(false, available.get("enabled"));
            assertEquals(false, available.get("labEnabled"));
            assertEquals("专家网关未授权，请联系管理员", available.get("message"));
            verifyNoInteractions(history, labs);
        } finally {
            gateway.stop(0);
        }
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
                received.put("thread", h.getFirst("X-Thread-Id"));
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
            when(history.checkAttachmentTarget(id.toString(), 6L, "physics", 12L)).thenReturn("thr_upload");
            var file = new MockMultipartFile("file", "a.csv", "text/csv", "1,2".getBytes(StandardCharsets.UTF_8));
            mvc.perform(multipart(api + "/upload").file(file).param("relativePath", "曲线/测量 1+2.csv")
                    .param("labSessionId", "12").param("conversationId", id.toString()).principal(auth))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.id").value("ticket"))
                    .andExpect(jsonPath("$.workspace_path").doesNotExist());
            assertEquals(Map.of("owner", "6.lab.12", "session", id.toString(), "name", "曲线/测量 1+2.csv",
                    "application", "wuxiaozhi", "thread", "thr_upload", "auth", "Bearer local-test", "bytes", "1,2"), received);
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
        when(labs.expertContext(12L, 6L, 3, true, "请检查")).thenReturn("现场读数");
        var question = json.readValue("""
                {"message":"请检查","conversationId":"%s","conversationMode":"plan","stepId":3,
                 "labSessionId":12,"includeReadings":true,"attachmentIds":["ticket"],"skills":[],
                 "mcpServers":["ruler"],"reasoningMode":"disabled"}
                """.formatted(id), OctopPreviewController.PreviewQuestion.class);
        var turn = controller("http://localhost").prepareTurn(question, 6L, "plan",
                new ExpertConnection.Endpoint("http://localhost", "physics", "local-test", "wuxiaozhi"));
        assertEquals("thr_123", turn.get("thread_id"));
        assertEquals("6.lab.12", turn.get("user_id"));
        assertEquals("现场读数", turn.get("lab_context"));
        assertEquals("disabled", turn.get("reasoning_mode"));
        assertEquals(List.of("ticket"), turn.get("attachment_ids"));
        assertEquals(List.of(), turn.get("skills"));
        assertEquals(List.of("ruler"), turn.get("mcp_servers"));
        assertFalse(turn.containsKey("knowledge_base_ids"));
    }

    @Test void studyOnlyUsesAssignedCourseAndCannotOverrideLab() throws Exception {
        when(history.begin(id.toString(), 6L, "physics", "原理", "ask", null, "gamma")).thenReturn("thr_123");
        when(labs.expertStudyContext(6L, "gamma", "原理")).thenReturn("仿真资料");
        var endpoint = new ExpertConnection.Endpoint("http://localhost", "physics", "local-test", "wuxiaozhi");
        var api = controller("http://localhost");
        var body = json.createObjectNode().put("message", "原理").put("conversationId", id.toString())
                .put("experimentCode", "gamma");
        var question = json.treeToValue(body, OctopPreviewController.PreviewQuestion.class);
        assertEquals("仿真资料", api.prepareTurn(question, 6L, "ask", endpoint).get("lab_context"));
        body.put("labSessionId", 12);
        var spoof = json.treeToValue(body, OctopPreviewController.PreviewQuestion.class);
        assertThrows(ResponseStatusException.class, () -> api.prepareTurn(spoof, 6L, "ask", endpoint));
    }

    @Test void missingReadingsAreExplainedBeforeCreatingAThread() throws Exception {
        when(labs.expertContext(12L, 6L, 3, true, "核查")).thenThrow(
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
