package com.wuxiaozhi.service;

import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.entity.*;
import com.wuxiaozhi.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Objects;

/** Resolve the teacher's current binding. Monitoring streams and old terminal pairings are never sources. */
@Service
class StationCaptureAccess {
    private final LabSessionRepository sessions;
    private final UserRepository users;
    private final WorkstationBindingRepository bindings;
    private final LabWorkstationRepository workstations;
    private final LabRoomRepository rooms;
    private final ClassRosterService roster;
    private final StudentExperimentAccessService assignments;
    private final WorkstationUseRepository legacy;
    private final AppProperties.Acquisition config;

    StationCaptureAccess(LabSessionRepository sessions, UserRepository users, WorkstationBindingRepository bindings,
                         LabWorkstationRepository workstations, LabRoomRepository rooms,
                         ClassRosterService roster, StudentExperimentAccessService assignments,
                         WorkstationUseRepository legacy, AppProperties properties) {
        this.sessions = sessions;
        this.users = users;
        this.bindings = bindings;
        this.workstations = workstations;
        this.rooms = rooms;
        this.roster = roster;
        this.assignments = assignments;
        this.legacy = legacy;
        this.config = properties.getAcquisition();
    }

    record Binding(Long stationId, String revision, String reason, LocalDateTime validUntil) {
        static Binding denied(String reason) { return new Binding(null, "", reason, null); }
        boolean valid() { return stationId != null && LocalDateTime.now().isBefore(validUntil); }
    }

    LabSession lockSession(Long sessionId) {
        return sessions.findByIdForShare(sessionId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.CONFLICT, "实验记录已变化，请刷新实验台后再拍摄"));
    }

    Binding resolve(LabSession session, boolean capture) {
        String code = session.getExperimentCode();
        var stations = AcquisitionClient.stations(config, code);
        if (stations.isEmpty()) return Binding.denied("本实验尚未配置工位仪器");
        Long uid = session.getUserId();
        var student = users.findById(uid).orElse(null);
        String className = session.getStudentClass();
        if (student == null || !student.isEnabled() || !UserRole.STUDENT.equals(student.getRole())
                || className == null || className.isBlank() || !roster.member(student, className)
                || !className.equals(assignments.assignmentClass(uid, code))) {
            return Binding.denied("请联系教师核对本次实验的教学班");
        }
        // Only lock the selected rows when taking a picture. Teacher rebinding deletes and replaces the row.
        var ids = bindings.findCandidateIds(uid, stations.keySet());
        if (ids.isEmpty()) return Binding.denied("请教师为你绑定本实验的仪器工位");
        if (ids.size() > 1) return Binding.denied("有多个仪器工位，请教师确认本次使用的工位");
        var binding = (capture ? bindings.findByIdForShare(ids.get(0)) : bindings.findById(ids.get(0))).orElse(null);
        if (binding == null || !uid.equals(binding.getUserId()) || !className.equals(binding.getClassName())
                || !stations.containsKey(binding.getStationId())) {
            return Binding.denied("工位绑定已变化，请刷新工位");
        }
        var now = LocalDateTime.now();
        var updated = binding.getUpdatedAt();
        if (updated == null || updated.isAfter(now.plusSeconds(1)) || config.getBindingValidityMinutes() < 1
                || !now.isBefore(updated.plusMinutes(config.getBindingValidityMinutes()))) {
            return Binding.denied("绑定已过期，请教师重新确认工位");
        }
        Long stationId = binding.getStationId();
        var station = (capture ? workstations.findByIdForShare(stationId) : workstations.findById(stationId)).orElse(null);
        if (station == null || !station.isEnabled() || binding.getRoomId() == null
                || !binding.getRoomId().equals(station.getRoomId()) || rooms.findById(station.getRoomId()).isEmpty()
                || !AcquisitionClient.configuredFor(config, code, stationId)) {
            return Binding.denied("工位或仪器配置不可用，请联系教师");
        }
        if (legacy.findByStationIdAndEndedAtIsNull(stationId).stream().anyMatch(use ->
                !uid.equals(use.getUserId()) || !session.getId().equals(use.getSessionId()))
                || legacy.findByUserIdAndEndedAtIsNull(uid).stream().anyMatch(use ->
                !stationId.equals(use.getStationId()) || !Objects.equals(session.getId(), use.getSessionId()))) {
            return Binding.denied("工位使用记录冲突，请联系教师");
        }
        String version = WorkstationService.hash(session.getId() + "|" + session.getActiveStep() + "|" + uid + "|"
                + code + "|" + stationId + "|" + binding.getId() + "|" + updated + "|" + stations.get(stationId));
        return new Binding(stationId, version, "", updated.plusMinutes(config.getBindingValidityMinutes()));
    }
}
