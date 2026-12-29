package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.entity.LabSession;
import com.wuxiaozhi.repository.LabSessionRepository;
import com.wuxiaozhi.service.AcquisitionClient;
import com.wuxiaozhi.service.ExperimentConfigService;
import com.wuxiaozhi.service.ExpertCaptureService;
import com.wuxiaozhi.service.LabSessionService;
import com.wuxiaozhi.service.ProcessAssessmentService;
import com.wuxiaozhi.service.StudentExperimentAccessService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class SessionCaptureTest {
    private final LabSessionRepository sessions = mock(LabSessionRepository.class);
    private final StudentExperimentAccessService assignments = mock(StudentExperimentAccessService.class);
    private final ProcessAssessmentService assessment = mock(ProcessAssessmentService.class);
    private final AcquisitionClient camera = mock(AcquisitionClient.class);
    private final LabSession session = new LabSession();
    private final UsernamePasswordAuthenticationToken student = new UsernamePasswordAuthenticationToken(7L, null);
    private SessionController controller;

    @BeforeEach void setup() throws IOException {
        var properties = new AppProperties();
        properties.getAcquisition().getExperiments().put("newton_rings", "microscope");
        var json = new ObjectMapper();
        var experiments = new ExperimentConfigService(json, properties);
        experiments.loadAll();
        var lab = new LabSessionService(sessions, null, null, null, null, experiments, null, null, null,
                null, json, mock(PlatformTransactionManager.class), null, assignments, assessment);
        var captures = new ExpertCaptureService(lab, experiments, assessment, camera, null, properties);
        controller = new SessionController(lab, null, null, captures, null, null);
        session.setId(15L);
        session.setUserId(7L);
        session.setExperimentCode("newton_rings");
        session.setActiveStep(3);
        when(sessions.findByIdAndUserId(15L, 7L)).thenReturn(Optional.of(session));
    }

    @Test void collectionChecksCurrentStepWithoutContactingAnyDevice() {
        var response = controller.collection(15L, 3, student);
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(response.getBody().ccdCapture()).isTrue();
        assertThat(response.getBody().autoCapture()).isFalse();
        assertThat(response.getBody().stationRevision()).isEmpty();
        assertThat(assertThrows(ResponseStatusException.class,
                () -> controller.collection(15L, null, student)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(assertThrows(ResponseStatusException.class,
                () -> controller.collection(15L, 4, student)).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        verifyNoInteractions(camera);
    }

    @Test void callsOnlyTheAssignedExperimentAfterCheckingAccess() {
        when(camera.capturePreview("newton_rings")).thenReturn(Map.of("previewDataUrl", "preview"));
        assertThat(controller.ccdCapture(15L, 3, student)).containsEntry("previewDataUrl", "preview");
        var order = inOrder(assignments, assessment, camera);
        order.verify(assignments).requireCurrentIfStudent(7L, "newton_rings");
        order.verify(assessment).requireAccessible(session, 3);
        order.verify(camera).capturePreview("newton_rings");
        verifyNoMoreInteractions(camera);
    }

    @Test void deniesWrongOwnerClosedOrStaleSessionsAndUnmappedStepsBeforeCapture() {
        assertThat(assertThrows(ResponseStatusException.class,
                () -> controller.ccdCapture(16L, 3, student)).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        denied(2, HttpStatus.CONFLICT);
        session.setStatus("FINISHED");
        denied(3, HttpStatus.CONFLICT);
        session.setStatus("ACTIVE");
        session.setHistoryArchived(true);
        denied(3, HttpStatus.CONFLICT);
        session.setHistoryArchived(false);
        session.setActiveStep(1);
        denied(1, HttpStatus.FORBIDDEN);
        session.setExperimentCode("hall_effect");
        session.setActiveStep(3);
        denied(3, HttpStatus.FORBIDDEN);
        verifyNoInteractions(camera);
    }

    @Test void deniesBlockedCheckpointsAndWithdrawnAssignments() {
        doThrow(new ResponseStatusException(HttpStatus.CONFLICT)).when(assessment).requireAccessible(session, 3);
        denied(3, HttpStatus.CONFLICT);
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).when(assignments)
                .requireCurrentIfStudent(7L, "newton_rings");
        denied(3, HttpStatus.FORBIDDEN);
        verifyNoInteractions(camera);
    }

    private void denied(int step, HttpStatus expected) {
        assertThat(assertThrows(ResponseStatusException.class,
                () -> controller.ccdCapture(15L, step, student)).getStatusCode()).isEqualTo(expected);
    }
}
