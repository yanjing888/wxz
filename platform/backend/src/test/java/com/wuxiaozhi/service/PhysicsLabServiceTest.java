package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import com.wuxiaozhi.entity.PhysicsLabAttempt;
import com.wuxiaozhi.entity.StudentExperimentAssignment;
import com.wuxiaozhi.entity.User;
import com.wuxiaozhi.repository.*;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class PhysicsLabServiceTest {
    @Test
    void submittingEndedGammaPreservesItsPreRegistrationRubric() throws Exception {
        var mapper = new ObjectMapper();
        var scoring = new PhysicsLabScoring();
        ObjectNode result;
        try (var stream = getClass().getResourceAsStream("/physics-lab/gamma-pass.json")) {
            result = (ObjectNode) mapper.readTree(stream);
        }
        var savedGrade = mapper.writeValueAsString(scoring.evaluate("gamma", result))
                .replace("整理仪器并登记累计剂量", "整理仪器并关机");
        var events = result.withArray("/state/events");
        for (int i = events.size() - 1; i >= 0; i--) {
            String action = events.get(i).path("action").asText();
            if ("dose-read".equals(action) || "dose-record".equals(action)) events.remove(i);
        }
        result.withObject("/state/dose").putNull("endedAt").putNull("endUSv").putNull("recordedUSv");
        assertThat(result.at("/state/sourceWorkflow").asInt()).isEqualTo(1);
        assertThat(scoring.evaluate("gamma", result).score()).isEqualTo(95);

        String id = result.at("/state/attemptId").asText();
        var row = new PhysicsLabAttempt();
        row.setId(id);
        row.setUserId(1L);
        row.setAssignmentId(2L);
        row.setExperimentCode("gamma");
        row.setStatus(PhysicsLabAttempt.Status.ENDED);
        row.setRevision(1);
        row.setResultJson(result.toString());
        row.setGradeJson(savedGrade);
        var users = mock(UserRepository.class);
        when(users.lockById(1L)).thenReturn(Optional.of(new User()));
        var assignment = new StudentExperimentAssignment();
        assignment.setWaitForTeacher(null); // Legacy assignment with an existing ended attempt.
        assignment.setId(2L);
        assignment.setExperimentCode("gamma");
        var assignments = mock(StudentExperimentAssignmentRepository.class);
        when(assignments.findByUserIdAndExperimentCode(1L, "gamma")).thenReturn(Optional.of(assignment));
        var attempts = mock(PhysicsLabAttemptRepository.class);
        when(attempts.findByIdAndAssignmentId(id, 2L)).thenReturn(Optional.of(row));
        var config = mock(ExperimentConfig.class);
        when(config.hasPhysicsLab()).thenReturn(true);
        var experiments = mock(ExperimentConfigService.class);
        when(experiments.getByCode("gamma")).thenReturn(config);
        var service = new PhysicsLabService(users, assignments, mock(StudentExperimentProgressRepository.class),
                attempts, experiments, mock(StudentExperimentAccessService.class), mock(ClassRosterService.class), scoring, mapper);

        var body = mapper.createObjectNode().put("revision", 2).put("submit", true);
        body.set("result", result);
        var submitted = service.save(1L, "gamma", id, body);
        verify(attempts).save(row);
        assertThat(submitted.passed()).isTrue();
        assertThat(submitted.score()).isEqualTo(100);
        assertThat(submitted.rubric().get(7).label()).isEqualTo("整理仪器并关机");
    }
}
