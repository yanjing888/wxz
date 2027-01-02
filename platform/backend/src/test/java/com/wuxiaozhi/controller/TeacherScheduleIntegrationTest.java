package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.entity.StudentExperimentAssignment;
import com.wuxiaozhi.entity.User;
import com.wuxiaozhi.entity.UserRole;
import com.wuxiaozhi.repository.StudentExperimentAssignmentRepository;
import com.wuxiaozhi.repository.UserRepository;
import com.wuxiaozhi.security.JwtUtil;
import com.wuxiaozhi.support.MySqlIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {"wuxiaozhi.test.database-id=teacher-schedule",
        "wuxiaozhi.jwt.secret=teacher-schedule-test-secret-long-enough-for-hs256"})
class TeacherScheduleIntegrationTest extends MySqlIntegrationTestSupport {
    private static final String STUDENTS = "/api/teacher/students";
    private static final String BULK = STUDENTS + "/assignments/bulk";
    private static final String OPEN = STUDENTS + "/assignments/open-now";
    private static final String RINGS = "newton_rings";
    private static final String WEDGE = "air_wedge_thickness";
    private final LocalDateTime future = LocalDateTime.now().plusDays(1).withNano(0);
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired StudentExperimentAssignmentRepository assignments;

    private User account(String name, String cls, String role) {
        User user = new User();
        user.setUsername(name);
        user.setDisplayName(name);
        user.setStudentClass(cls);
        user.setPasswordHash("test");
        user.setRole(role);
        return users.save(user);
    }

    private JsonNode call(User actor, MockHttpServletRequestBuilder request, Object body, int expected) throws Exception {
        request.header("Authorization", "Bearer " + jwt.generateToken(actor.getId(), actor.getUsername(), actor.getRole()));
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
        var response = mvc.perform(request).andExpect(status().is(expected)).andReturn().getResponse();
        return expected == 200 ? json.readTree(response.getContentAsString(StandardCharsets.UTF_8)) : json.nullNode();
    }

    private StudentExperimentAssignment task(Long id, String code) {
        return assignments.findByUserIdAndExperimentCode(id, code).orElseThrow();
    }

    @Test void assignAndOpenUsesServerTimeAndRequiresNewAssignments() throws Exception {
        var teacher = account("instant-teacher", "即开班", UserRole.TEACHER);
        var first = account("instant-first", "即开班", UserRole.STUDENT);
        var second = account("instant-second", "即开班", UserRole.STUDENT);
        var ids = List.of(first.getId(), second.getId());
        var request = Map.of("userIds", ids, "experimentCodes", List.of(RINGS), "className", "即开班",
                "mode", "append", "openImmediately", true, "instructions", "测量三次", "reportDueAt", future);
        var before = LocalDateTime.now().minusSeconds(1);
        assertThat(call(teacher, post(BULK), request, 200).get("updated").asInt()).isEqualTo(2);
        var opened = task(first.getId(), RINGS);
        assertThat(opened.getStartAt()).isBetween(before, LocalDateTime.now());
        assertThat(opened.getWaitForTeacher()).isFalse();
        assertThat(task(second.getId(), RINGS).getStartAt()).isEqualTo(opened.getStartAt());
        assertThat(opened.getInstructions()).isEqualTo("测量三次");
        assertThat(opened.getReportDueAt()).isEqualTo(future);
        call(teacher, post(BULK), request, 409);
        assertThat(task(first.getId(), RINGS).getStartAt()).isEqualTo(opened.getStartAt());

        call(teacher, post(BULK), Map.of("userIds", List.of(second.getId()), "experimentCodes", List.of(WEDGE),
                "startAt", future, "instructions", "原要求"), 200);
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(WEDGE),
                "openImmediately", true, "instructions", "新要求"), 409);
        assertThat(assignments.findByUserIdAndExperimentCode(first.getId(), WEDGE)).isEmpty();
        var existing = task(second.getId(), WEDGE);
        assertThat(existing.getStartAt()).isEqualTo(future);
        assertThat(existing.getInstructions()).isEqualTo("原要求");
    }

    @Test void assignAndOpenRejectsConflictingOptions() throws Exception {
        var teacher = account("invalid-teacher", "校验班", UserRole.TEACHER);
        var student = account("invalid-student", "校验班", UserRole.STUDENT);
        var ids = List.of(student.getId());
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(RINGS),
                "openImmediately", true, "startAt", future), 400);
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(RINGS),
                "openImmediately", true, "mode", "replace"), 400);
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(), "openImmediately", true), 400);
        assertThat(assignments.findByUserIdAndExperimentCode(student.getId(), RINGS)).isEmpty();
    }

    @Test void noStartTimeWaitsForTeacherAndCanBeScheduledLater() throws Exception {
        var teacher = account("manual-teacher", "手动班", UserRole.TEACHER);
        var student = account("manual-student", "手动班", UserRole.STUDENT);
        var ids = List.of(student.getId());
        var body = Map.of("userIds", ids, "experimentCodes", List.of(RINGS, WEDGE), "className", "手动班");
        call(teacher, post(BULK), body, 200);
        var schedules = call(teacher, get(STUDENTS), null, 200).at("/0/assignmentSchedules");
        assertThat(schedules.at("/newton_rings/open").asBoolean(true)).isFalse();
        assertThat(task(student.getId(), RINGS).getStartAt()).isNull();
        assertThat(task(student.getId(), RINGS).getWaitForTeacher()).isTrue();
        var open = Map.of("className", "手动班", "userIds", ids, "experimentCode", RINGS);
        assertThat(call(teacher, post(OPEN), open, 200).get("count").asInt()).isOne();
        var openedAt = task(student.getId(), RINGS).getStartAt();
        assertThat(openedAt).isNotNull().isBeforeOrEqualTo(LocalDateTime.now());
        assertThat(task(student.getId(), WEDGE).isOpenAt(LocalDateTime.now())).isFalse();
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(WEDGE), "startAt", future), 200);
        call(teacher, post(BULK), body, 200);
        assertThat(task(student.getId(), RINGS).getStartAt()).isEqualTo(openedAt);
        assertThat(task(student.getId(), WEDGE).getStartAt()).isEqualTo(future);
    }

    @Test void editingInstructionsDoesNotRelockLegacyAssignment() throws Exception {
        var teacher = account("old-teacher", "旧班", UserRole.TEACHER);
        var student = account("old-student", "旧班", UserRole.STUDENT);
        var legacy = new StudentExperimentAssignment();
        legacy.setUserId(student.getId());
        legacy.setExperimentCode(RINGS);
        legacy.setAssignedByUserId(teacher.getId());
        legacy.setWaitForTeacher(null);
        assignments.save(legacy);
        assertThat(task(student.getId(), RINGS).getWaitForTeacher()).isNull();
        call(teacher, post(BULK), Map.of("userIds", List.of(student.getId()), "experimentCodes", List.of(RINGS),
                "instructions", "补充要求"), 200);
        var edited = task(student.getId(), RINGS);
        assertThat(edited.getInstructions()).isEqualTo("补充要求");
        assertThat(edited.isOpenAt(LocalDateTime.now())).isTrue();
    }

    @Test void earlyOpeningIsScopedAtomicAndIdempotent() throws Exception {
        var teacher = account("schedule-teacher", "一班", UserRole.TEACHER);
        var other = account("schedule-other", "二班", UserRole.TEACHER);
        var first = account("schedule-first", "一班", UserRole.STUDENT);
        var second = account("schedule-second", "一班", UserRole.STUDENT);
        var third = account("schedule-third", "一班", UserRole.STUDENT);
        var ids = List.of(first.getId(), second.getId());
        var due = future.plusDays(1);
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(RINGS, WEDGE),
                "className", "一班", "instructions", "记录三次", "startAt", future, "reportDueAt", due), 200);
        call(teacher, post(BULK), Map.of("userIds", ids, "experimentCodes", List.of(RINGS), "className", "一班"), 200);
        var rows = call(teacher, get(STUDENTS), null, 200);
        assertThat(rows.at("/0/assignmentSchedules/newton_rings/open").asBoolean(true)).isFalse();
        assertThat(task(first.getId(), RINGS).getStartAt()).isEqualTo(future);
        var request = Map.of("className", "一班", "experimentCode", RINGS, "userIds", List.of(first.getId(), first.getId()));
        call(first, post(OPEN), request, 403);
        call(other, post(OPEN), request, 403);
        call(teacher, post(OPEN), Map.of("className", "一班", "experimentCode", RINGS, "userIds", List.of()), 400);
        call(teacher, post(OPEN), Map.of("className", "一班", "experimentCode", RINGS,
                "userIds", List.of(first.getId(), third.getId())), 409);
        assertThat(assignments.findByUserIdAndExperimentCode(third.getId(), RINGS)).isEmpty();
        assertThat(task(first.getId(), RINGS).getStartAt()).isEqualTo(future);
        assertThat(call(teacher, post(OPEN), request, 200).get("count").asInt()).isOne();
        var opened = task(first.getId(), RINGS);
        assertThat(opened.getStartAt()).isBeforeOrEqualTo(LocalDateTime.now());
        assertThat(opened.getInstructions()).isEqualTo("记录三次");
        assertThat(opened.getReportDueAt()).isEqualTo(due);
        assertThat(task(first.getId(), WEDGE).getStartAt()).isEqualTo(future);
        assertThat(task(second.getId(), RINGS).getStartAt()).isEqualTo(future);
        assertThat(call(teacher, post(OPEN), request, 200).get("count").asInt()).isZero();
        assertThat(task(first.getId(), RINGS).getStartAt()).isEqualTo(opened.getStartAt());
        call(first, post("/api/sessions"), Map.of("experimentCode", RINGS, "studentName", "同学", "studentClass", "一班"), 200);
        call(teacher, post(BULK), Map.of("userIds", ids, "className", "一班", "experimentCodes", List.of(RINGS),
                "startAt", future), 409);
        assertThat(task(first.getId(), RINGS).getStartAt()).isEqualTo(opened.getStartAt());
    }

    @Test void createImportAndSingleAssignmentRespectClassAndDeadline() throws Exception {
        var teacherA = account("teacher-A", "甲班", UserRole.TEACHER);
        var teacherB = account("teacher-B", "乙班", UserRole.TEACHER);
        var user = Map.of("username", "multi-student", "displayName", "同学");
        var created = call(teacherA, post(STUDENTS), Map.of("username", "multi-student", "displayName", "同学",
                "studentClass", "甲班", "experimentCodes", List.of(RINGS), "startAt", future,
                "reportDueAt", future.plusDays(1)), 200);
        long id = created.get("userId").asLong();
        assertThat(created.at("/assignmentSchedules/newton_rings/open").asBoolean(true)).isFalse();
        call(teacherB, post(STUDENTS + "/import"), Map.of("students", List.of(user), "className", "乙班",
                "experimentCodes", List.of(WEDGE), "startAt", future), 200);
        assertThat(task(id, WEDGE).getStartAt()).isEqualTo(future);
        var schedules = call(teacherB, get(STUDENTS), null, 200).at("/0/assignmentSchedules");
        assertThat(schedules.has(RINGS)).isFalse();
        assertThat(schedules.has(WEDGE)).isTrue();
        call(teacherB, post(OPEN), Map.of("className", "乙班", "experimentCode", RINGS, "userIds", List.of(id)), 409);
        String path = STUDENTS + "/" + id + "/experiments";
        call(teacherA, put(path), Map.of("experimentCodes", List.of(RINGS), "reportDueAt", future.minusMinutes(1)), 400);
        call(teacherA, put(path), Map.of("experimentCodes", List.of(RINGS), "startAt", future.plusDays(2)), 400);
        assertThat(task(id, RINGS).getStartAt()).isEqualTo(future);
        call(teacherA, put(path), Map.of("experimentCodes", List.of(RINGS), "startAt", future.plusHours(1)), 200);
        assertThat(task(id, RINGS).getStartAt()).isEqualTo(future.plusHours(1));
        assertThat(task(id, WEDGE).getStartAt()).isEqualTo(future);
    }
}
