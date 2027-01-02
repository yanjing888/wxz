package com.wuxiaozhi.controller;

import com.wuxiaozhi.entity.ExpertConversation;
import com.wuxiaozhi.entity.LabSession;
import com.wuxiaozhi.repository.ExpertConversationRepository;
import com.wuxiaozhi.repository.LabSessionRepository;
import com.wuxiaozhi.support.MySqlIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "wuxiaozhi.test.database-id=expert-history",
        "wuxiaozhi.jwt.secret=expert-history-isolated-test-secret-long-enough",
        "wuxiaozhi.workstations.scheduling-enabled=false", "wuxiaozhi.lab.bootstrap-enabled=false",
        "octop.preview.enabled=true", "octop.preview.expert-id=physics", "octop.preview.gateway-key=test-only",
        "octop.preview.base-url=http://localhost", "octop.preview.relay-config=",
        "logging.level.root=WARN"
})
@Transactional
class ExpertHistoryIntegrationTest extends MySqlIntegrationTestSupport {
    @Autowired LabSessionRepository sessions;
    @Autowired ExpertConversationRepository links;
    @Autowired OctopPreviewController controller;

    private Long session(long user, String code, boolean archived) {
        var lab = new LabSession();
        lab.setUserId(user);
        lab.setExperimentCode(code);
        lab.setExperimentName(code);
        lab.setStudentName("test");
        lab.setHistoryArchived(archived);
        return sessions.save(lab).getId();
    }

    private String link(long user, Long labId, String expert, int minute, boolean archived) {
        var row = new ExpertConversation();
        row.setId(UUID.randomUUID().toString());
        row.setThreadId("thr_test" + minute);
        row.setUserId(user);
        row.setExpertId(expert);
        row.setLabSessionId(labId);
        row.setUpdatedAt(LocalDateTime.of(2026, 1, 1, 12, minute));
        if (archived) row.setArchivedAt(row.getUpdatedAt());
        return links.save(row).getId();
    }

    @Test void studyLinksAreBoundToOneCourseAndAttempt() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
        var auth = new UsernamePasswordAuthenticationToken(7L, null);
        String api = "/api/ai/octop-preview/conversations";
        String id = link(7L, null, "physics", 1, false);
        String attempt = UUID.randomUUID().toString();
        var conversation = links.findById(id).orElseThrow();
        conversation.setStudyScope("gamma/" + attempt);
        links.save(conversation);
        mvc.perform(get(api).principal(auth)).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(api).principal(auth).param("experimentCode", "gamma"))
                .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(api).principal(auth).param("experimentCode", "relativity").param("attemptId", attempt))
                .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(api).principal(auth).param("experimentCode", "gamma").param("attemptId", attempt))
                .andExpect(jsonPath("$[0].id").value(id));
    }

    @Test void experimentListSpansAssistantSessionsButEveryActionRetainsItsOriginalScope() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
        var auth = new UsernamePasswordAuthenticationToken(7L, null);
        String api = "/api/ai/octop-preview/conversations";
        Long current = session(7L, "newton_rings", false);
        Long hidden = session(7L, "newton_rings", true);
        Long other = session(8L, "newton_rings", false);
        String first = link(7L, current, "physics", 1, false);
        String latest = link(7L, hidden, "physics", 3, false);
        String archived = link(7L, current, "physics", 2, true);
        String general = link(7L, null, "physics", 4, false);
        link(7L, session(7L, "gamma", false), "physics", 5, false);
        link(8L, other, "physics", 6, false);
        link(7L, other, "physics", 7, false);
        link(7L, hidden, "another", 8, false);
        link(7L, hidden, "PHYSICS", 9, false);

        mvc.perform(get(api).principal(auth).param("labSessionId", current.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(first)).andExpect(jsonPath("$[0].labSessionId").value(current.intValue()));
        mvc.perform(get(api).principal(auth).param("includeExperiment", "true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(general)).andExpect(jsonPath("$[0].labSessionId").doesNotExist());
        mvc.perform(get(api).principal(auth).param("includeExperiment", "true").param("labSessionId", other.toString()))
                .andExpect(status().isNotFound());
        mvc.perform(get(api).principal(auth).param("includeExperiment", "true").param("labSessionId", current.toString())
                        .param("experimentCode", "gamma"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(latest)).andExpect(jsonPath("$[0].labSessionId").value(hidden.intValue()))
                .andExpect(jsonPath("$[0].threadId").doesNotExist()).andExpect(jsonPath("$[1].id").value(first));
        mvc.perform(get(api).principal(auth).param("includeExperiment", "true").param("labSessionId", hidden.toString())
                        .param("includeArchived", "true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(latest)).andExpect(jsonPath("$[1].id").value(archived))
                .andExpect(jsonPath("$[1].archived").value(true)).andExpect(jsonPath("$[2].id").value(first));
        String item = api + "/" + latest;
        mvc.perform(get(item).principal(auth).param("labSessionId", current.toString())).andExpect(status().isNotFound());
        mvc.perform(get(item + "/context-usage").principal(auth).param("labSessionId", current.toString()))
                .andExpect(status().isNotFound());
        mvc.perform(patch(item + "/archive").principal(auth).param("labSessionId", current.toString())
                        .contentType("application/json").content("{\"archived\":true}"))
                .andExpect(status().isNotFound());
        for (boolean state : new boolean[]{true, false}) {
            mvc.perform(patch(item + "/archive").principal(auth).param("labSessionId", hidden.toString())
                            .contentType("application/json").content("{\"archived\":" + state + "}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.archived").value(state))
                    .andExpect(jsonPath("$.labSessionId").value(hidden.intValue()));
        }
    }
}
