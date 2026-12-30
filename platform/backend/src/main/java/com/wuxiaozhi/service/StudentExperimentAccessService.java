package com.wuxiaozhi.service;

import com.wuxiaozhi.entity.StudentExperimentAssignment;
import com.wuxiaozhi.entity.User;
import com.wuxiaozhi.entity.UserRole;
import com.wuxiaozhi.repository.StudentExperimentAssignmentRepository;
import com.wuxiaozhi.repository.UserRepository;
import com.wuxiaozhi.repository.LabSessionRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class StudentExperimentAccessService {

    private static final String DEFAULT_STUDENT_USERNAME = "test01";
    private static final List<String> DEFAULT_EXPERIMENTS = List.of(
            "newton_rings",
            "air_wedge_thickness",
            "microscope_length_measurement"
    );

    private final StudentExperimentAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final LabSessionRepository sessions;

    public StudentExperimentAccessService(StudentExperimentAssignmentRepository assignmentRepository,
                                          UserRepository userRepository, LabSessionRepository sessions) {
        this.assignmentRepository = assignmentRepository;
        this.userRepository = userRepository;
        this.sessions=sessions;
    }

    @PostConstruct
    public void ensureDefaultStudentAssignment() {
        userRepository.findByUsername(DEFAULT_STUDENT_USERNAME).ifPresent(user -> {
            for (String code : DEFAULT_EXPERIMENTS) {
                if (!assignmentRepository.existsByUserIdAndExperimentCode(user.getId(), code)) {
                    StudentExperimentAssignment assignment = new StudentExperimentAssignment();
                    assignment.setUserId(user.getId());
                    assignment.setExperimentCode(code);
                    assignment.setAssignedByUserId(user.getId());
                    assignmentRepository.save(assignment);
                }
            }
        });
    }

    public Set<String> assignedCodes(Long userId) {
        return assignmentRepository.findByUserIdOrderByAssignedAtAscIdAsc(userId).stream()
                .map(StudentExperimentAssignment::getExperimentCode)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    /** 只校验请求中的任务，不读取或依赖其他实验的完成情况。 */
    @org.springframework.transaction.annotation.Transactional
    public void requireCurrentIfStudent(Long userId, String code) {
        User user = userRepository.lockById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "用户不存在"));
        if (!UserRole.STUDENT.equalsIgnoreCase(user.getRole())) return;
        var assignment = assignmentRepository.findByUserIdAndExperimentCode(userId, code)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "该实验未分配给您，请联系教师"));
        requireOpen(assignment);
        if (sessions.existsByUserIdAndExperimentCodeAndStatus(userId, code, "FINISHED")) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "该实验已结束，请查看实验记录");
        }
    }

    public static void requireOpen(StudentExperimentAssignment assignment) {
        if (assignment.isOpenAt(LocalDateTime.now())) return;
        var start = assignment.getStartAt();
        throw new ResponseStatusException(HttpStatus.CONFLICT, start == null
                ? "该实验尚未开放，请等待教师开放"
                : "该实验将于 " + start.format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")) + " 开放，可联系教师提前开放");
    }

    public String assignmentClass(Long userId,String code) {
        var assignment=assignmentRepository.findByUserIdAndExperimentCode(userId,code).orElse(null);
        if(assignment!=null&&assignment.getClassName()!=null&&!assignment.getClassName().isBlank())return assignment.getClassName();
        return userRepository.findById(userId).map(u->ClassRosterService.classKey(u.getStudentClass())).orElse("未分班");
    }

    public boolean isAssigned(Long userId, String experimentCode) {
        return assignmentRepository.existsByUserIdAndExperimentCode(userId, experimentCode);
    }

    public void requireAssignedIfStudent(Long userId, String experimentCode) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "用户不存在"));
        if (UserRole.STUDENT.equalsIgnoreCase(user.getRole())
                && !isAssigned(userId, experimentCode)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "该实验未分配给您，请联系教师");
        }
    }

    public List<StudentExperimentAssignment> findByUserIds(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return List.of();
        }
        return assignmentRepository.findByUserIdIn(userIds);
    }
}
