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
        exp.setSteps(Map.of("3", step));
        when(config.getByCode("newton_rings")).thenReturn(exp);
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
