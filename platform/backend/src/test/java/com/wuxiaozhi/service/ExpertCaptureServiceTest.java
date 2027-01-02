package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.entity.*;
import com.wuxiaozhi.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ExpertCaptureServiceTest {
    private static final String CODE = "newton_rings";
    private final AppProperties properties = new AppProperties();
    private final AppProperties.Acquisition config = properties.getAcquisition();
    private final ExperimentConfigService experiments = spy(new ExperimentConfigService(new ObjectMapper(), properties));
    private final LabSessionService labs = mock(LabSessionService.class);
    private final ProcessAssessmentService assessment = mock(ProcessAssessmentService.class);
    private final AcquisitionClient camera = mock(AcquisitionClient.class);
    private final LabSessionRepository sessions = mock(LabSessionRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final WorkstationBindingRepository bindings = mock(WorkstationBindingRepository.class);
    private final LabWorkstationRepository workstations = mock(LabWorkstationRepository.class);
    private final LabRoomRepository rooms = mock(LabRoomRepository.class);
    private final ClassRosterService roster = mock(ClassRosterService.class);
    private final StudentExperimentAccessService assignments = mock(StudentExperimentAccessService.class);
    private final WorkstationUseRepository legacy = mock(WorkstationUseRepository.class);
    private final LabSession session = new LabSession();
    private final WorkstationBinding binding = new WorkstationBinding();
    private final LabWorkstation station = new LabWorkstation();
    private final User student = new User();
    private final ExpertCaptureService service = new ExpertCaptureService(labs, experiments, assessment, camera,
            new StationCaptureAccess(sessions, users, bindings, workstations, rooms,
                    roster, assignments, legacy, properties), properties);

    @BeforeEach void prepare() throws IOException {
        config.getStationDevices().put(CODE, Map.of(101L, "microscope"));
        config.setAutomaticEnabled(true);
        config.getDevices().get("microscope").setApiToken("private-test-token");
        experiments.loadAll();
        session.setId(22L);
        session.setUserId(7L);
        session.setStudentClass("A");
        session.setExperimentCode(CODE);
        session.setActiveStep(2);
        when(labs.requireExpertSession(22L, 7L)).thenReturn(session);
        student.setId(7L);
        when(sessions.findByIdForShare(22L)).thenReturn(Optional.of(session));
        when(users.findById(7L)).thenReturn(Optional.of(student));
        when(roster.member(student, "A")).thenReturn(true);
        when(assignments.assignmentClass(7L, CODE)).thenReturn("A");
        binding.setId(66L);
        binding.setStationId(101L);
        binding.setUserId(7L);
        binding.setRoomId(11L);
        binding.setClassName("A");
        station.setId(101L);
        station.setRoomId(11L);
        when(bindings.findCandidateIds(7L, Set.of(101L))).thenReturn(List.of(66L));
        when(bindings.findById(66L)).thenReturn(Optional.of(binding));
        when(bindings.findByIdForShare(66L)).thenReturn(Optional.of(binding));
        when(workstations.findById(101L)).thenReturn(Optional.of(station));
        when(workstations.findByIdForShare(101L)).thenReturn(Optional.of(station));
        when(rooms.findById(11L)).thenReturn(Optional.of(new LabRoom()));
    }

    private ExpertCaptureService.Status status() {
        return service.status(22L, 7L, 2);
    }

    private ExpertCaptureService.Photo capture(UUID id, String version) {
        return service.capture(22L, 7L, 2, id, Instant.now().plusSeconds(90), true, version);
    }

    @Test void localStatusAndSingleCaptureAreScopedToTheExactTeacherBinding() {
        var status = status();
        assertThat(status.available()).isTrue();
        assertThat(status.stationRevision()).hasSize(64);
        assertThat(status.reason()).doesNotContain("101", "127.0.0.1", "private-test-token");
        var caps = service.collection(22L, 7L, 2);
        assertThat(caps.requiresStation() && caps.ccdCapture() && caps.autoCapture()).isTrue();
        assertThat(caps.stationRevision()).isEqualTo(status.stationRevision());
        verifyNoInteractions(camera);
        verify(sessions, never()).findByIdForShare(anyLong());
        verify(bindings, never()).findByIdForShare(anyLong());
        verify(workstations, never()).findByIdForShare(anyLong());
        var id = UUID.randomUUID();
        var image = new byte[]{1, 2, 3};
        when(camera.captureOnce(CODE, 101L, id)).thenReturn(
                new AcquisitionClient.CapturedImage(image, "photo.jpg", Instant.now(), Map.of()));
        assertThat(capture(id, status.stationRevision()).jpeg()).isEqualTo(image);
        assertThatThrownBy(() -> capture(id, status.stationRevision())).hasMessageContaining("重复");
        verify(sessions).findByIdForShare(22L);
        verify(bindings).findByIdForShare(66L);
        verify(workstations).findByIdForShare(101L);
        verify(camera).captureOnce(CODE, 101L, id);
        verifyNoMoreInteractions(camera);
    }

    @Test void denialExpiryAndMissingVersionNeverReachInstrument() {
        String version = status().stationRevision();
        assertThatThrownBy(() -> service.capture(22L, 7L, 2, UUID.randomUUID(),
                Instant.now().plusSeconds(30), false, version)).hasMessageContaining("确认");
        assertThatThrownBy(() -> capture(UUID.randomUUID(), "")).hasMessageContaining("确认");
        for (int seconds : new int[] {-1, 180})
            assertThatThrownBy(() -> service.capture(22L, 7L, 2, UUID.randomUUID(),
                    Instant.now().plusSeconds(seconds), true, version)).hasMessageContaining("授权");
        binding.setUpdatedAt(LocalDateTime.now().minusSeconds(10));
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version)).hasMessageContaining("变化");
        session.setActiveStep(3);
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version)).hasMessageContaining("步骤");
        verifyNoInteractions(camera);
    }

    @Test void captureChecksTheStepReturnedByTheLockingRead() {
        String version = status().stationRevision();
        var advanced = new LabSession();
        advanced.setId(session.getId());
        advanced.setUserId(session.getUserId());
        advanced.setStudentClass(session.getStudentClass());
        advanced.setExperimentCode(session.getExperimentCode());
        advanced.setActiveStep(3);
        when(sessions.findByIdForShare(22L)).thenReturn(Optional.of(advanced));
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("步骤");
        verifyNoInteractions(camera);
    }

    @Test void failedRequestIsConsumedAndPrivateCollectorDetailsAreNeverReturned() {
        var id = UUID.randomUUID();
        var version = status().stationRevision();
        when(camera.captureOnce(CODE, 101L, id)).thenThrow(
                new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "private-test-token at 127.0.0.1"));
        assertThatThrownBy(() -> capture(id, version)).hasMessageContaining("未取得")
                .hasMessageNotContaining("private-test-token").hasMessageNotContaining("127.0.0.1");
        assertThatThrownBy(() -> capture(id, version)).hasMessageContaining("重复");
        verify(camera).captureOnce(CODE, 101L, id);
        verifyNoMoreInteractions(camera);
    }

    @Test void noDeviceAccessOnAmbiguousExpiredInconsistentOrMissingBinding() {
        String version = status().stationRevision();
        when(bindings.findCandidateIds(7L, Set.of(101L)))
                .thenReturn(List.of()).thenReturn(List.of(66L, 77L)).thenReturn(List.of(66L));
        assertThat(status().available()).isFalse();
        assertThat(status().available()).isFalse();
        binding.setUpdatedAt(LocalDateTime.now().minusMinutes(181));
        assertThat(status().reason()).contains("过期");
        binding.setUpdatedAt(LocalDateTime.now());
        station.setEnabled(false);
        assertThat(status().available()).isFalse();
        station.setEnabled(true);
        station.setRoomId(12L);
        assertThat(status().available()).isFalse();
        station.setRoomId(11L);
        binding.setClassName("B");
        assertThat(status().available()).isFalse();
        binding.setClassName("A");
        binding.setUserId(8L);
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.manualPreview(22L, 7L, 2)).isInstanceOf(ResponseStatusException.class);
        assertThat(service.collection(22L, 7L, 2).ccdCapture()).isFalse();
        verifyNoInteractions(camera);
    }

    @Test void accountAssignmentOrLegacyOccupantConflictsBlockBothRoutes() {
        student.setRole(UserRole.TEACHER);
        assertThat(status().available()).isFalse();
        student.setRole(UserRole.STUDENT);
        student.setEnabled(false);
        assertThat(status().available()).isFalse();
        student.setEnabled(true);
        when(assignments.assignmentClass(7L, CODE)).thenReturn("B", "A");
        assertThat(status().available()).isFalse();
        assertThat(status().available()).isTrue();
        var use = new WorkstationUse();
        use.setUserId(8L);
        when(legacy.findByStationIdAndEndedAtIsNull(101L)).thenReturn(List.of(use));
        assertThat(status().available()).isFalse();
        assertThatThrownBy(() -> service.manualPreview(22L, 7L, 2)).hasMessageContaining("冲突");
        verifyNoInteractions(camera);
    }

    @Test void onlyManualPreviewAllowedWhenAutomaticDisabledOrTokenMissing() {
        var version = status().stationRevision();
        config.setAutomaticEnabled(false);
        assertThat(status().available()).isFalse();
        config.setAutomaticEnabled(true);
        config.getDevices().get("microscope").setApiToken("");
        assertThat(status().available()).isFalse();
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version)).hasMessageContaining("手动");
        service.manualPreview(22L, 7L, 2);
        verify(camera).captureStationPreview(CODE, 101L);
        verifyNoMoreInteractions(camera);
    }

    @Test void noFallbackOnSimulationOrMissingStationMapping() {
        var version = status().stationRevision();
        config.getExperiments().put(CODE, "microscope");
        config.getStationDevices().clear();
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version)).hasMessageContaining("手动");
        config.getStationDevices().put(CODE, Map.of(101L, "microscope"));
        var simulated = experiments.getByCode(CODE);
        simulated.getSteps().get("2").setDataSource("device");
        doReturn(simulated).when(experiments).getByCode(CODE);
        assertThat(status().available()).isFalse();
        assertThatThrownBy(() -> capture(UUID.randomUUID(), version)).hasMessageContaining("未开放");
        verifyNoInteractions(camera);
    }
}
