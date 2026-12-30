package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.dto.experiment.DataFieldConfig;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import com.wuxiaozhi.dto.experiment.StepConfig;
import com.wuxiaozhi.entity.LabSession;
import com.wuxiaozhi.entity.SessionDataLog;
import com.wuxiaozhi.repository.LabSessionRepository;
import com.wuxiaozhi.repository.SessionDataLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ExpertContextTest {
    private final LabSessionRepository sessions = mock(LabSessionRepository.class);
    private final SessionDataLogRepository logs = mock(SessionDataLogRepository.class);
    private final ExperimentConfigService config = mock(ExperimentConfigService.class);
    private final StudentExperimentAccessService access = mock(StudentExperimentAccessService.class);
    private final ProcessAssessmentService process = mock(ProcessAssessmentService.class);
    private final LabSessionService service = new LabSessionService(sessions, null, null, null, logs, config,
            null, null, null, null, new ObjectMapper(), mock(PlatformTransactionManager.class), null, access, process);
    private final LabSession session = new LabSession();

    @BeforeEach void fixture() {
        session.setId(15L);
        session.setUserId(7L);
        session.setStudentName("学生姓名");
        session.setStudentClass("班级信息");
        session.setActiveStep(3);
        session.setExperimentCode("newton_rings");
        when(sessions.findByIdAndUserId(15L, 7L)).thenReturn(Optional.of(session));
        ExperimentConfig exp = new ExperimentConfig();
        exp.setCode("newton_rings");
        exp.setName("牛顿环");
        StepConfig step = new StepConfig();
        step.setTitle("测量直径");
        DataFieldConfig diameter = new DataFieldConfig();
        diameter.setKey("diameter");
        diameter.setLabel("直径");
        diameter.setUnit("mm");
        step.setDataFields(List.of(diameter));
        StepConfig focus = new StepConfig();
        focus.setTitle("调焦");
        exp.setSteps(Map.of("2", focus, "3", step));
        when(config.getByCode("newton_rings")).thenReturn(exp);
    }

    @Test void allCourseCardsRespectScenarioAndTransportBudget() throws Exception {
        var catalog = new ExperimentConfigService(new ObjectMapper());
        catalog.loadAll();
        var cards = new ExpertTeachingContext(catalog);
        int prelabs = 0;
        for (var exp : catalog.listAll()) {
            var card = cards.study(exp, "原理及关键参数");
            assertTrue(card.contains(exp.getName()) && card.contains("指导书节选"), exp.getCode());
            assertFalse(card.contains("本步正式读数（"));
            assertTrue(card.contains("场景：原理答疑"));
            if (exp.hasPhysicsLab()) {
                prelabs++;
                String simulation = cards.simulation(exp, "仿真防护");
                assertTrue(simulation.contains("场景：独立仿真") && simulation.contains("仿真操作 · "));
                assertFalse(card.contains("仿真操作 · "));
            }
            for (var item : exp.getSteps().entrySet()) {
                var step = item.getValue();
                var content = cards.lab(exp, Integer.parseInt(item.getKey()), step, "调节".repeat(3000), "操作",
                        ExperimentCollectionPolicy.fields(exp, step), List.of(), "");
                assertTrue(content.length() <= 6000 && content.contains("采集条件："), exp.getCode());
            }
        }
        assertEquals(2, prelabs);
        assertTrue(catalog.listAll().size() >= 47);
    }

    @Test void standaloneDoesNotGuessStepOrQueryRecords() {
        var ctx = service.expertStudyContext(7L, "newton_rings", "下一步？");
        assertTrue(ctx.contains("场景：原理答疑"));
        assertFalse(ctx.contains("第 3 步"));
        verify(access).requireAssignedIfStudent(7L, "newton_rings");
        verifyNoInteractions(logs, sessions, process);
    }

    @Test void defaultsToOnSiteGuidanceWithoutReadingsOrIdentity() {
        String prompt = service.expertContext(15L, 7L, null, false);
        assertTrue(prompt.contains("牛顿环") && prompt.contains("第 3 步：测量直径"));
        assertTrue(prompt.contains("禁止要求或引导学生返回仿真"));
        assertFalse(prompt.contains("学生姓名") || prompt.contains("班级信息"));
        verify(access).requireCurrentIfStudent(7L, "newton_rings");
        verify(process).requireAccessible(session, 3);
        verifyNoInteractions(logs);
    }

    @Test void onlySelectedStepAndLatestTenConfiguredValuesCanBeAttached() {
        List<SessionDataLog> source = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            var row = new SessionDataLog();
            row.setStepId(i == 11 ? 2 : 3);
            row.setValuesJson("{\"diameter\":" + i + ",\"other\":\"private\"}");
            source.add(row);
        }
        when(logs.findOfficialBySessionIdOrderByCreatedAtAsc(15L)).thenReturn(source);
        String prompt = service.expertContext(15L, 7L, 3, true);
        assertTrue(prompt.contains("直径 (mm)") && prompt.contains("\"10\""));
        assertFalse(prompt.contains("\"0\"") || prompt.contains("\"11\"") || prompt.contains("private"));
        assertTrue(prompt.contains("10 条") && prompt.length() <= 6000);
        String next = service.expertContext(15L, 7L, 3, false);
        assertFalse(next.contains("本步正式读数") || next.contains("直径 (mm)"));
        verify(logs, times(1)).findOfficialBySessionIdOrderByCreatedAtAsc(15L);
    }

    @Test void ignoresNeitherStaleTabsNorStepChangesBetweenTurns() {
        for (boolean includeReadings : List.of(true, false)) {
            assertEquals(409, assertThrows(ResponseStatusException.class,
                    () -> service.expertContext(15L, 7L, 2, includeReadings)).getStatusCode().value());
        }
        assertEquals(400, assertThrows(ResponseStatusException.class,
                () -> service.expertContext(15L, 7L, null, true)).getStatusCode().value());
        assertEquals(3, session.getActiveStep());
        assertTrue(service.expertContext(15L, 7L, 3, false).contains("第 3 步：测量直径"));
        session.setActiveStep(2);
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.expertContext(15L, 7L, 3, true)).getStatusCode().value());
        String next = service.expertContext(15L, 7L, 2, false);
        assertTrue(next.contains("第 2 步：调焦"));
        assertFalse(next.contains("第 3 步") || next.contains("测量直径"));
        verifyNoInteractions(logs);
    }

    @Test void archivedLabCannotSendOrAttachEvenWhenStillActive() {
        session.setHistoryArchived(true);
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.expertContext(15L, 7L, 3, true)).getStatusCode().value());
        verifyNoInteractions(logs);
    }

    @Test void validatesOwnershipSessionAndCheckpointBeforeReadingData() {
        assertThrows(ResponseStatusException.class, () -> service.expertContext(15L, 8L, 3, true));
        assertThrows(ResponseStatusException.class, () -> service.expertContext(15L, 7L, 9, true));
        doThrow(new ResponseStatusException(HttpStatus.CONFLICT)).when(process).requireAccessible(session, 3);
        assertThrows(ResponseStatusException.class, () -> service.expertContext(15L, 7L, 3, true));
        session.setStatus("FINISHED");
        assertThrows(ResponseStatusException.class, () -> service.requireExpertSession(15L, 7L));
        verifyNoInteractions(logs);
    }

    @Test void emptyReadingsAreReportedToTheStudent() {
        assertEquals(400, assertThrows(ResponseStatusException.class,
                () -> service.expertContext(15L, 7L, 3, true)).getStatusCode().value());
    }
}
