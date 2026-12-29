package com.wuxiaozhi.service;

import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.entity.*;
import com.wuxiaozhi.repository.WorkstationUseRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Objects;

/** Resolve the teacher's current binding. Monitoring streams and old terminal pairings are never sources. */
@Service
class StationCaptureAccess {
    private final EntityManager em;
    private final ClassRosterService roster;
    private final StudentExperimentAccessService assignments;
    private final WorkstationUseRepository legacy;
    private final AppProperties.Acquisition config;

    StationCaptureAccess(EntityManager em, ClassRosterService roster, StudentExperimentAccessService assignments,
                         WorkstationUseRepository legacy, AppProperties properties) {
        this.em = em;
        this.roster = roster;
        this.assignments = assignments;
        this.legacy = legacy;
        this.config = properties.getAcquisition();
    }

    record Binding(Long stationId, String revision, String reason, LocalDateTime validUntil) {
        static Binding denied(String reason) { return new Binding(null, "", reason, null); }
        boolean valid() { return stationId != null && LocalDateTime.now().isBefore(validUntil); }
    }

    void lockSession(LabSession session) {
        em.refresh(session, LockModeType.PESSIMISTIC_READ);
    }

    Binding resolve(LabSession session, boolean capture) {
        String code = session.getExperimentCode();
        var stations = AcquisitionClient.stations(config, code);
        if (stations.isEmpty()) return Binding.denied("本实验尚未配置工位仪器");
        Long uid = session.getUserId();
        var student = em.find(User.class, uid);
        String className = session.getStudentClass();
        if (student == null || !student.isEnabled() || !UserRole.STUDENT.equals(student.getRole())
                || className == null || className.isBlank() || !roster.member(student, className)
                || !className.equals(assignments.assignmentClass(uid, code))) {
            return Binding.denied("请联系教师核对本次实验的教学班");
        }
        // Only lock the selected rows when taking a picture. Teacher rebinding deletes and replaces the row.
        var ids = em.createQuery("select b.id from WorkstationBinding b where b.userId = :uid "
                        + "and b.stationId in :stations", Long.class)
                .setParameter("uid", uid).setParameter("stations", stations.keySet()).setMaxResults(2).getResultList();
        if (ids.isEmpty()) return Binding.denied("请教师为你绑定本实验的仪器工位");
        if (ids.size() > 1) return Binding.denied("有多个仪器工位，请教师确认本次使用的工位");
        var mode = capture ? LockModeType.PESSIMISTIC_READ : LockModeType.NONE;
        var binding = em.find(WorkstationBinding.class, ids.get(0), mode);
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
        var station = em.find(LabWorkstation.class, stationId, mode);
        if (station == null || !station.isEnabled() || binding.getRoomId() == null
                || !binding.getRoomId().equals(station.getRoomId()) || em.find(LabRoom.class, station.getRoomId()) == null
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
