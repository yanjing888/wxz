package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.wuxiaozhi.entity.StudentClassMembership;
import com.wuxiaozhi.entity.StudentExperimentProgress;
import com.wuxiaozhi.entity.User;
import com.wuxiaozhi.entity.UserRole;
import com.wuxiaozhi.repository.PhysicsLabAttemptRepository;
import com.wuxiaozhi.repository.StudentClassMembershipRepository;
import com.wuxiaozhi.repository.StudentExperimentProgressRepository;
import com.wuxiaozhi.repository.UserRepository;
import com.wuxiaozhi.security.JwtUtil;
import com.wuxiaozhi.support.MySqlIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {"wuxiaozhi.test.database-id=physics-lab", "spring.jpa.hibernate.ddl-auto=create-drop",
        "wuxiaozhi.jwt.secret=physics-lab-test-secret-long-enough-for-hs256"})
class PhysicsLabIntegrationTest extends MySqlIntegrationTestSupport {
    static final String ROOT = "/api/student/experiments/";
    static final String GAMMA = ROOT + "gamma/physics-lab";
    static final String RELATIVITY = ROOT + "relativity/physics-lab";
    static final String TEACHER = "/api/teacher/physics-lab";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired StudentClassMembershipRepository memberships;
    @Autowired StudentExperimentProgressRepository progress;
    @Autowired PhysicsLabAttemptRepository attempts;
    @Autowired com.wuxiaozhi.service.PhysicsLabService simulationService;

    @Test
    void newtonPrelabDoesNotReleaseThePracticalTaskAndUntouchedSimulationCanBeRemoved() throws Exception {
        User teacher = user("prelab-teacher", UserRole.TEACHER, "prelab-A");
        User student = user("prelab-student", UserRole.STUDENT, "prelab-A");
        assign(teacher, List.of(student.getId()), List.of("newton_rings", "gamma"));
        var prelab = new StudentExperimentProgress();
        prelab.setUserId(student.getId());
        prelab.setExperimentCode("newton_rings");
        prelab.setSimulationCompleted(true);
        progress.save(prelab);
        var tasks = queue(student, "CURRENT", "QUEUED");
        assertThat(tasks.at("/0/simulationCompleted").asBoolean()).isTrue();
        assertThat(tasks.at("/0/simulationOnly").asBoolean()).isFalse();
        call(student, post(ROOT + "newton_rings/physics-lab"), null, 400);
        call(student, post(GAMMA), null, 409);
        call(teacher, delete("/api/teacher/students/" + student.getId() + "/experiments/gamma"), null, 204);
        call(student, get(GAMMA), null, 403);
        queue(student, "CURRENT");
    }

    @Test
    void simulationIsResumableAndOnlyAPassingSubmissionAdvancesTheQueue() throws Exception {
        User teacher = user("lab-teacher", UserRole.TEACHER, "lab-A");
        User student = user("lab-student", UserRole.STUDENT, "lab-A");
        call(student, post(GAMMA), null, 403);
        assign(teacher, List.of(student.getId()), List.of("gamma", "relativity", "newton_rings"));
        var initial = queue(student, "CURRENT", "QUEUED", "QUEUED");
        assertThat(initial.at("/0/simulationOnly").asBoolean()).isTrue();
        assertThat(initial.at("/0/simulationUrl").asText()).isEqualTo("/physics-lab/gamma/index.html");
        assertThat(initial.at("/0/simulationScore").isNull()).isTrue();
        assertThat(initial.at("/2/simulationOnly").asBoolean()).isFalse();
        call(student, post(RELATIVITY), null, 409);
        call(student, post(ROOT + "gamma/progress/simulation"), null, 409);
        call(student, post(ROOT + "gamma/progress/pre-lab"), null, 409);
        call(student, post("/api/sessions"), Map.of("experimentCode", "gamma", "studentName", "同学"), 409);

        var first = call(student, post(GAMMA), null, 200);
        assertThat(first.path("result").isNull()).isTrue();
        assertThat(first.path("totalSteps").asInt()).isEqualTo(8);
        String id = first.get("id").asText();
        assertThat(simulationService.mentorProgress(student.getId(), "gamma", id, false)).isEmpty();
        assertThat(simulationService.mentorProgress(student.getId(), "gamma", id, true))
                .contains("必做项完成 0/8", "记录数 0").doesNotContain(id, "student", "score", "rubric");
        org.junit.jupiter.api.Assertions.assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> simulationService.mentorProgress(student.getId(), "gamma", "wrong", true));
        var draft = fixture("gamma-start", id);
        String path = GAMMA + "/" + id;
        call(student, put(path), save(1, draft, true), 409);
        var active = call(student, put(path), save(1, draft, false), 200);
        assertThat(active.path("status").asText()).isEqualTo("ACTIVE");
        assertThat(queue(student, "CURRENT", "QUEUED", "QUEUED").at("/0/latestSimulation/status").asText())
                .isEqualTo("ACTIVE");
        assertThat(call(student, put(path), save(1, draft, false), 200)).isEqualTo(active);
        assertThat(call(student, post(GAMMA), null, 200).path("id").asText()).isEqualTo(id);
        assertThat(call(student, get(GAMMA), null, 200).at("/active/result")).isEqualTo(draft);
        call(teacher, delete("/api/teacher/students/" + student.getId() + "/experiments/gamma"), null, 409);
        call(teacher, post("/api/teacher/students/assignments/bulk"), Map.of("userIds", List.of(student.getId()),
                "experimentCodes", List.of("relativity"), "className", teacher.getStudentClass(), "mode", "replace"), 409);
        var endedResult = endWithoutMeasurements(draft.deepCopy());
        call(student, put(path), save(1, endedResult, false), 409);
        var ended = call(student, put(path), save(2, endedResult, false), 200);
        assertThat(ended.path("status").asText()).isEqualTo("ENDED");
        var pending = queue(student, "CURRENT", "QUEUED", "QUEUED").at("/0/latestSimulation");
        assertThat(pending.path("status").asText()).isEqualTo("ENDED");
        assertThat(pending.path("totalSteps").asInt()).isEqualTo(8);
        assertThat(ended.path("score").isNull()).isTrue();
        call(student, put(path), save(3, draft, false), 409);
        var changed = endedResult.deepCopy();
        changed.withObject("/state").put("sessionSeconds", 12);
        call(student, put(path), save(3, changed, true), 409);
        var extra = endedResult.deepCopy();
        extra.withArray("/state/records").add(fixture("gamma-pass", id).at("/state/records/0"));
        extra.withArray("/state/events").addObject().put("time", "2026-12-14T08:00:12Z").put("action", "record");
        call(student, put(path), save(3, extra, true), 409);
        assertThat(call(student, post(GAMMA), null, 200).path("status").asText()).isEqualTo("ENDED");
        endedResult.withObject("/state").put("discussion", "已结束，补充分析");
        endedResult.withArray("/state/events").addObject().put("time", "2026-12-14T08:00:12Z")
                .put("action", "set").put("key", "discussion").put("value", "已结束，补充分析");
        endedResult.put("score", 100).put("passed", true);
        var failed = call(student, put(path), save(3, endedResult, true), 200);
        assertThat(failed.path("status").asText()).isEqualTo("SUBMITTED");
        assertThat(failed.get("score").asInt()).isLessThan(100);
        assertThat(failed.get("passed").asBoolean()).isFalse();
        queue(student, "CURRENT", "QUEUED", "QUEUED");
        assertThat(call(student, get(GAMMA), null, 200).path("active").isNull()).isTrue();

        String second = call(student, post(GAMMA), null, 200).get("id").asText();
        assertThat(second).isNotEqualTo(id);
        var complete = fixture("gamma-pass", second);
        var ready = call(student, put(GAMMA + "/" + second), save(1, complete, false), 200);
        assertThat(ready.path("score").isNull()).isTrue();
        assertThat(ready.path("completedSteps").asInt()).isEqualTo(8);
        var changedPpe = complete.deepCopy();
        changedPpe.withObject("/state/ppe").put("suit", false);
        call(student, put(GAMMA + "/" + second), save(2, changedPpe, true), 409);
        var changedSource = complete.deepCopy();
        changedSource.withObject("/state").remove("sourceWorkflow");
        call(student, put(GAMMA + "/" + second), save(2, changedSource, true), 409);
        queue(student, "CURRENT", "QUEUED", "QUEUED");
        var submitted = call(student, put(GAMMA + "/" + second), save(2, complete, true), 200);
        assertThat(submitted.get("score").asInt()).isEqualTo(100);
        assertThat(submitted.get("passed").asBoolean()).isTrue();
        assertThat(submitted.get("rubric").size()).isEqualTo(8);
        assertThat(call(student, put(GAMMA + "/" + second), save(2, complete, true), 200)).isEqualTo(submitted);
        call(student, put(GAMMA + "/" + second), save(3, complete, true), 409);
        var advanced = queue(student, "SIMULATION_PASSED", "CURRENT", "QUEUED");
        assertThat(advanced.at("/0/simulationCompleted").asBoolean()).isTrue();
        assertThat(advanced.at("/0/simulationPassed").asBoolean()).isTrue();
        assertThat(advanced.at("/0/labCompleted").asBoolean()).isFalse();
        var learning = call(student, get("/api/student/learning"), null, 200);
        assertThat(learning.at("/summary/records/0/state").asText()).isEqualTo("SIMULATION_PASSED");
        assertThat(learning.at("/summary/records/1/currentTask").asBoolean()).isTrue();

        String third = call(student, post(GAMMA), null, 200).get("id").asText();
        call(student, put(GAMMA + "/" + third), save(1, endWithoutMeasurements(fixture("gamma-start", third)), true), 200);
        assertThat(queue(student, "SIMULATION_PASSED", "CURRENT", "QUEUED").at("/0/simulationScore").asInt()).isEqualTo(100);
        var history = call(student, get(GAMMA), null, 200);
        assertThat(history.get("attempts").findValuesAsText("id")).containsExactly(third, second, id);
        assertThat(history.get("attempts").findValues("result")).isEmpty();
        String relId = call(student, post(RELATIVITY), null, 200).get("id").asText();
        var rel = fixture("relativity-pass", relId);
        call(student, put(RELATIVITY + "/" + relId), save(1, rel, false), 200);
        var changedDose = rel.deepCopy();
        changedDose.withObject("/state/dose").put("recordedUSv", 9);
        call(student, put(RELATIVITY + "/" + relId), save(2, changedDose, true), 409);
        call(student, put(RELATIVITY + "/" + relId), save(2, rel, true), 200);
        queue(student, "SIMULATION_PASSED", "SIMULATION_PASSED", "CURRENT");
        var summaries = call(teacher, get(TEACHER + "?experimentCode=gamma"), null, 200);
        assertThat(summaries.findValuesAsText("id")).containsExactly(third, second, id);
        assertThat(summaries.findValues("result")).isEmpty();
        assertThat(call(teacher, get(TEACHER + "/" + second), null, 200).path("result")).isEqualTo(complete);
    }

    @ParameterizedTest
    @ValueSource(strings = {"gamma", "relativity"})
    void submittingAnOlderEndedAttemptKeepsItsOriginalGrade(String code) throws Exception {
        User teacher = user("prior-teacher-" + code, UserRole.TEACHER, "prior-" + code);
        User student = user("prior-student-" + code, UserRole.STUDENT, "prior-" + code);
        assign(teacher, List.of(student.getId()), List.of(code));
        String endpoint = ROOT + code + "/physics-lab";
        String id = call(student, post(endpoint), null, 200).get("id").asText();
        String path = endpoint + "/" + id;
        var result = fixture(code + "-pass", id);
        call(student, put(path), save(1, result, false), 200);

        // Model the stored result and rubric snapshot from before dose monitoring was introduced.
        var row = attempts.findById(id).orElseThrow();
        result.withObject("/state").remove(List.of("dose", "doseWorkflow", "sourceWorkflow", "entryAcknowledgement", "ppe", "csTaken", "cabinetOpen"));
        var events = result.withArray("/state/events");
        for (int i = events.size() - 1; i >= 0; i--) {
            var event = (ObjectNode) events.get(i);
            String action = event.path("action").asText();
            if (action.equals("entry-rules-acknowledged")) event.put("revision", "admission-r3-no-door");
            if (action.startsWith("dose-") || action.startsWith("wear-") || action.startsWith("cabinet-")
                    || action.equals("take-cs") || action.equals("place-source") || action.equals("remove-source")) events.remove(i);
        }
        row.setResultJson(result.toString());
        String former = "gamma".equals(code) ? "防护与预热" : "填写误差分析与讨论";
        row.setGradeJson(row.getGradeJson().replace("防护、取源与剂量登记", former).replace("防护、取源与预热", former));
        attempts.saveAndFlush(row);
        var submitted = call(student, put(path), save(2, result, true), 200);
        assertThat(submitted.path("passed").asBoolean()).isTrue();
        assertThat(submitted.path("rubric").findValuesAsText("label")).contains(former);
    }

    @Test
    void endedGammaWithCabinetButNoPlacementKeepsItsStoredScore() throws Exception {
        User teacher = user("cabinet-teacher", UserRole.TEACHER, "cabinet-A");
        User student = user("cabinet-student", UserRole.STUDENT, "cabinet-A");
        assign(teacher, List.of(student.getId()), List.of("gamma"));
        String id = call(student, post(GAMMA), null, 200).get("id").asText();
        String path = GAMMA + "/" + id;
        var result = fixture("gamma-pass", id);
        call(student, put(path), save(1, result, false), 200);
        var row = attempts.findById(id).orElseThrow();
        result.withObject("/state").remove("sourceWorkflow");
        var events = result.withArray("/state/events");
        for (int i = events.size() - 1; i >= 0; i--) {
            var event = (ObjectNode) events.get(i);
            String action = event.path("action").asText();
            if (action.equals("start")) event.remove("sourceOpen");
            if (action.equals("place-source") || action.equals("remove-source")) events.remove(i);
        }
        row.setResultJson(result.toString());
        attempts.saveAndFlush(row);
        var submitted = call(student, put(path), save(2, result, true), 200);
        assertThat(submitted.path("passed").asBoolean()).isTrue();
        assertThat(submitted.path("score").asInt()).isEqualTo(100);
    }

    @Test
    void isolationByAccountExperimentAndAssignedClassWithAppendOnlyEvents() throws Exception {
        User teacher = user("scope-teacher", UserRole.TEACHER, "scope-A");
        User otherTeacher = user("scope-teacher-b", UserRole.TEACHER, "scope-B");
        User student = user("scope-student", UserRole.STUDENT, "scope-A");
        User peer = user("scope-peer", UserRole.STUDENT, "scope-A");
        var membership = new StudentClassMembership();
        membership.setUserId(student.getId());
        membership.setClassName("scope-B");
        membership.setAddedByUserId(otherTeacher.getId());
        memberships.save(membership);
        assign(teacher, List.of(student.getId(), peer.getId()), List.of("gamma"));
        String id = call(student, post(GAMMA), null, 200).get("id").asText();
        String path = GAMMA + "/" + id;
        var draft = fixture("gamma-start", id);
        call(peer, put(path), save(1, draft, false), 404);
        call(student, put(path), save(1, fixture("relativity-pass", id), false), 400);
        call(student, put(path), save(1, fixture("gamma-start", "wrong-id"), false), 400);
        var response = call(student, put(path), save(1, draft, false), 200);
        assertThat(response.get("userId").asLong()).isEqualTo(student.getId());
        assertThat(response.get("studentClass").asText()).isEqualTo("scope-A");
        var tampered = draft.deepCopy();
        ((ObjectNode) tampered.at("/state/events/0")).put("action", "changed");
        call(student, put(path), save(2, tampered, false), 409);
        assertThat(call(peer, get(GAMMA), null, 200).get("attempts").size()).isZero();
        call(student, get(TEACHER + "/" + id), null, 403);
        call(otherTeacher, get(TEACHER + "?experimentCode=gamma&className=scope-A"), null, 403);
        assertThat(call(otherTeacher, get(TEACHER + "?experimentCode=gamma"), null, 200).size()).isZero();
        call(otherTeacher, get(TEACHER + "/" + id), null, 404);
        assertThat(call(teacher, get(TEACHER + "/" + id), null, 200).path("result")).isEqualTo(draft);
    }

    private User user(String name, String role, String cls) {
        var user = new User();
        user.setUsername(name);
        user.setDisplayName(name);
        user.setRole(role);
        user.setPasswordHash("unused");
        user.setStudentClass(cls);
        return users.save(user);
    }

    private void assign(User teacher, List<Long> students, List<String> codes) throws Exception {
        call(teacher, post("/api/teacher/students/assignments/bulk"), Map.of("userIds", students,
                "experimentCodes", codes, "className", teacher.getStudentClass(), "mode", "append"), 200);
    }

    private JsonNode queue(User student, String... expected) throws Exception {
        var items = call(student, get(ROOT + "progress"), null, 200);
        assertThat(items.findValuesAsText("taskState")).containsExactly(expected);
        return items;
    }

    private ObjectNode fixture(String name, String id) throws Exception {
        try (var in = getClass().getResourceAsStream("/physics-lab/" + name + ".json")) {
            var result = (ObjectNode) json.readTree(in);
            ((ObjectNode) result.get("state")).put("attemptId", id);
            if (result.path("state").hasNonNull("entryAcknowledgement"))
                result.withObject("/state/entryAcknowledgement").put("attemptId", id);
            return result;
        }
    }

    private ObjectNode endWithoutMeasurements(ObjectNode result) {
        String time = "2026-12-14T08:00:10Z";
        var state = (ObjectNode) result.get("state");
        state.put("sessionEnded", true).put("sessionEndedAt", time);
        state.withArray("events").addObject().put("time", time).put("action", "session-ended").put("records", 0).put("seconds", 0);
        return result;
    }

    private Map<String, Object> save(int revision, ObjectNode result, boolean submit) {
        return Map.of("revision", revision, "result", result, "submit", submit,
                "userId", -1, "studentClass", "forged", "score", 100);
    }

    private JsonNode call(User user, MockHttpServletRequestBuilder request, Object body, int expected) throws Exception {
        String token = jwt.generateToken(user.getId(), user.getUsername(), user.getRole());
        request.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
        if (body != null) request.content(json.writeValueAsBytes(body));
        String data = mvc.perform(request).andExpect(status().is(expected)).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        return data.isBlank() ? json.nullNode() : json.readTree(data);
    }
}
