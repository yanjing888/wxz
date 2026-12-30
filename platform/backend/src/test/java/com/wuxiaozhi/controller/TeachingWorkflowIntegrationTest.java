package com.wuxiaozhi.controller;

import com.wuxiaozhi.support.MySqlIntegrationTestSupport;

import com.fasterxml.jackson.databind.*;
import com.wuxiaozhi.entity.*;
import com.wuxiaozhi.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.*;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc
@TestPropertySource(properties={"wuxiaozhi.test.database-id=teaching-workflow","spring.jpa.hibernate.ddl-auto=create-drop","wuxiaozhi.jwt.secret=teaching-workflow-test-secret-long-enough-for-hs256"})
class TeachingWorkflowIntegrationTest extends MySqlIntegrationTestSupport {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired LabSessionRepository sessions;
    @Autowired StudentExperimentAssignmentRepository assignments;
    @Autowired StudentExperimentProgressRepository progress;
    @Autowired StudentClassMembershipRepository memberships;
    String token(String username) throws Exception {
        return json.readTree(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("username",username,"password","test-secret")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("token").asText();
    }
    User teacher(String name,String cls){User t=new User();t.setUsername(name);t.setDisplayName(name);t.setPasswordHash(encoder.encode("test-secret"));t.setRole("TEACHER");t.setStudentClass(cls);return users.save(t);}
    JsonNode call(String method,String path,String token,Object body,int status) throws Exception {
        var request=switch(method){case "POST"->post(path);case "PUT"->put(path);case "DELETE"->delete(path);case "PATCH"->patch(path);default->get(path);};
        request.header("Authorization","Bearer "+token).contentType(MediaType.APPLICATION_JSON);
        if(body!=null)request.content(json.writeValueAsString(body));
        var result=mvc.perform(request).andExpect(status().is(status)).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);return result.isBlank()?json.nullNode():json.readTree(result);
    }
    @Test void oneAccountTwoClassesCanStartEitherTaskAndSubmitIndependentReports() throws Exception {
        teacher("workflow-admin","");teacher("workflow-teacher-b","实验二班");
        String admin=token("workflow-admin"),teacherB=token("workflow-teacher-b");
        for(String cls:List.of("实验一班","实验二班"))call("POST","/api/teacher/students/import",admin,Map.of("className",cls,"defaultPassword","test-secret","students",List.of(Map.of("username","workflow-student","displayName","测试同学","studentClass",cls))),200);
        User student=users.findByUsername("workflow-student").orElseThrow();
        assertThat(student.getStudentClass()).isEqualTo("实验一班");
        var roster=call("GET","/api/teacher/students",admin,null,200);
        assertThat(roster.findValuesAsText("username").stream().filter("workflow-student"::equals)).hasSize(2);
        call("POST","/api/teacher/students/assignments/bulk",admin,Map.of("userIds",List.of(student.getId()),"experimentCodes",List.of("newton_rings"),"className","实验一班","mode","append","startAt",java.time.LocalDateTime.now().minusMinutes(1),"instructions","测量两次并说明误差"),200);
        call("POST","/api/teacher/students/assignments/bulk",admin,Map.of("userIds",List.of(student.getId()),"experimentCodes",List.of("air_wedge_thickness"),"className","实验二班","mode","append"),200);
        call("POST","/api/teacher/students/assignments/bulk",admin,Map.of("userIds",List.of(student.getId()),"experimentCodes",List.of("newton_rings"),"className","实验二班","mode","append"),409);
        String login=token("workflow-student");
        var queue=call("GET","/api/student/experiments/progress",login,null,200);
        assertThat(queue.findValuesAsText("taskState")).containsExactly("CURRENT","SCHEDULED");
        assertThat(queue.at("/1/currentTask").asBoolean(true)).isFalse();
        assertThat(queue.at("/1/startAt").isNull()).isTrue();
        assertThat(queue.at("/1/serverTime").asText()).isNotBlank();
        var availability = call("GET","/api/student/experiments/availability",login,null,200);
        assertThat(availability.at("/assignments/1/open").asBoolean(true)).isFalse();
        assertThat(availability.at("/assignments/1/experimentCode").asText()).isEqualTo("air_wedge_thickness");
        assertThat(availability.at("/assignments/0/open").asBoolean()).isTrue();
        assertThat(availability.findValues("instructions")).isEmpty();
        assertThat(call("GET","/api/student/learning",login,null,200).at("/summary/records/1/state").asText()).isEqualTo("SCHEDULED");
        call("POST","/api/sessions",login,Map.of("experimentCode","air_wedge_thickness","studentName","测试同学","studentClass","伪造班级"),409);
        call("POST","/api/student/experiments/air_wedge_thickness/progress/simulation",login,null,409);
        call("POST","/api/student/experiments/air_wedge_thickness/progress/pre-lab",login,null,409);
        call("POST","/api/teacher/students/assignments/open-now",teacherB,Map.of("className","实验二班","userIds",List.of(student.getId()),"experimentCode","air_wedge_thickness"),200);
        queue=call("GET","/api/student/experiments/progress",login,null,200);
        assertThat(queue.findValuesAsText("taskState")).containsExactly("CURRENT","CURRENT");
        assertThat(queue.findValuesAsText("currentTask")).containsExactly("true","true");
        assertThat(call("GET","/api/student/experiments/availability",login,null,200).at("/assignments/1/open").asBoolean()).isTrue();
        var second=call("POST","/api/sessions",login,Map.of("experimentCode","air_wedge_thickness","studentName","测试同学","studentClass","实验一班"),200);
        Long secondId=second.get("id").asLong();assertThat(second.get("studentClass").asText()).isEqualTo("实验二班");
        var lab=call("POST","/api/sessions",login,Map.of("experimentCode","newton_rings","studentName","测试同学","studentClass","伪造班级"),200);
        Long id=lab.get("id").asLong();assertThat(lab.get("studentClass").asText()).isEqualTo("实验一班");
        var active=call("GET","/api/student/experiments/progress",login,null,200);
        assertThat(active.at("/0/activeSessionId").asLong()).isEqualTo(id);
        assertThat(active.at("/1/activeSessionId").asLong()).isEqualTo(secondId);
        assertThat(active.findValuesAsText("currentTask")).containsExactly("true","true");
        call("POST","/api/student/experiments/newton_rings/progress/report",login,Map.of("sessionId",id,"sections",Map.of("results","未结束实操的报告")),409);
        completeProcessFixture(id);
        call("POST","/api/sessions/"+id+"/finish",login,null,200);
        queue=call("GET","/api/student/experiments/progress",login,null,200);assertThat(queue.findValuesAsText("taskState")).containsExactly("REPORT_PENDING","CURRENT");
        call("PUT","/api/student/experiments/newton_rings/progress/report/draft",login,Map.of("sessionId",id,"sections",Map.of("results","来自实验室的草稿")),200);
        var restored=call("GET","/api/student/experiments/newton_rings/progress",login,null,200);assertThat(restored.at("/reportSections/results").asText()).isEqualTo("来自实验室的草稿");assertThat(restored.get("reportCompleted").asBoolean()).isFalse();
        assertThat(call("GET","/api/teacher/reports?experimentCode=newton_rings&className=实验一班",admin,null,200).size()).isZero();
        call("POST","/api/student/experiments/newton_rings/progress/report",login,Map.of("sessionId",id,"sections",Map.of("results","正式提交的报告")),200);
        call("GET","/api/teacher/reports/"+id,teacherB,null,403);
        var submitted=call("GET","/api/teacher/reports?experimentCode=newton_rings&className=实验一班",admin,null,200);assertThat(submitted.size()).isEqualTo(1);
        var graded = call("PATCH","/api/teacher/reports/"+id+"/grade",admin,Map.of("score",90.0,"comment","数据完整"),200);
        assertThat(graded.get("teacherScore").asDouble()).isEqualTo(90.0);
        // Retried submissions and document exports must not erase a teacher's grade.
        call("POST","/api/student/experiments/newton_rings/progress/report",login,Map.of("sessionId",id,"sections",Map.of("results","不得覆盖")),200);
        restored=call("GET","/api/student/experiments/newton_rings/progress",login,null,200);assertThat(restored.get("gradingCompleted").asBoolean()).isTrue();assertThat(restored.at("/reportSections/results").asText()).isEqualTo("正式提交的报告");
        call("PUT","/api/student/experiments/newton_rings/progress/report/draft",login,Map.of("sessionId",id,"sections",Map.of("results","不得覆盖")),409);
        call("DELETE","/api/teacher/students/"+student.getId()+"/experiments/newton_rings",admin,null,409);
        completeProcessFixture(secondId);
        call("POST","/api/sessions/"+secondId+"/finish",login,null,200);
        call("POST","/api/student/experiments/air_wedge_thickness/progress/report",login,Map.of("sessionId",id,"sections",Map.of("results","串实验的报告")),409);
        call("POST","/api/student/experiments/air_wedge_thickness/progress/report",login,Map.of("sessionId",secondId,"sections",Map.of("results","第二份报告")),200);
        assertThat(call("GET","/api/teacher/reports",admin,null,200).size()).isEqualTo(2);
        assertThat(call("GET","/api/teacher/reports?className=实验二班",teacherB,null,200).size()).isEqualTo(1);
        assertThat(call("GET","/api/teacher/classroom?experimentCode=newton_rings&className=实验二班",admin,null,200).get("students").size()).isZero();
        // Legacy 9/10 is presented as 90/100 without rewriting its stored value.
        var savedProgress = progress.findByUserIdAndExperimentCode(student.getId(), "newton_rings").orElseThrow();
        savedProgress.setTeacherScore(9.0);savedProgress.setTeacherScoreMax(10.0);progress.save(savedProgress);
        assertThat(call("GET", "/api/teacher/reports/" + id, admin, null, 200).get("teacherScore").asDouble()).isEqualTo(90.0);
        assertThat(call("GET", "/api/student/experiments/newton_rings/progress", login, null, 200).get("teacherScore").asDouble()).isEqualTo(90.0);
        assertThat(progress.findById(savedProgress.getId()).orElseThrow().getTeacherScore()).isEqualTo(9.0);
        // A new low score really means 5/100, not 5/10.
        assertThat(call("PATCH", "/api/teacher/reports/" + id + "/grade", admin, Map.of("score", 5.0), 200).get("teacherScore").asDouble()).isEqualTo(5.0);
        assertThat(progress.findById(savedProgress.getId()).orElseThrow().getTeacherScoreMax()).isEqualTo(100.0);
        call("PATCH", "/api/teacher/reports/" + id + "/grade", admin, Map.of("score", 101.0), 400);
        call("PATCH", "/api/teacher/reports/" + id + "/grade", admin, Map.of("score", -1.0), 400);
    }

    @Test void futureExperimentCannotBeStartedThroughAnotherEntry() throws Exception {
        teacher("window-teacher","时间班");
        String teacherToken = token("window-teacher");
        var start = java.time.LocalDateTime.now().plusDays(2).withNano(0);
        call("POST","/api/teacher/students/import",teacherToken,Map.of("className","时间班",
                "defaultPassword","test-secret","students",List.of(Map.of("username","window-student",
                "displayName","定时同学","studentClass","时间班")),"experimentCodes", List.of("newton_rings"),
                "startAt",start),200);
        String studentToken = token("window-student");
        Long id = users.findByUsername("window-student").orElseThrow().getId();
        String path = "/api/student/experiments/newton_rings";
        var item = call("GET", path + "/progress", studentToken, null, 200);
        assertThat(item.at("/taskState").asText()).isEqualTo("SCHEDULED");
        assertThat(java.time.LocalDateTime.parse(item.get("startAt").asText())).isEqualTo(start);
        assertThat(item.at("/steps/0/status").asText()).isEqualTo("pending");
        var sessionRequest = Map.of("experimentCode","newton_rings","studentName","定时同学");
        call("POST","/api/sessions",studentToken,sessionRequest,409);
        call("POST",path + "/progress/simulation",studentToken,null,409);
        call("POST",path + "/progress/recap",studentToken,null,409);
        // Legacy request formats are rejected by the controller before reaching the schedule check.
        call("PUT",path + "/simulation-result",studentToken,Map.of("version",3),400);
        call("PUT",path + "/simulation-result",studentToken,Map.of("version",4),409);
        assertThat(sessions.findByUserIdOrderByStartTimeDesc(id)).isEmpty();
        assertThat(progress.findByUserIdAndExperimentCode(id,"newton_rings")).isEmpty();

        // Simulate reaching the planned time with no manual-open call or restart.
        var assignment = assignments.findByUserIdAndExperimentCode(id,"newton_rings").orElseThrow();
        assignment.setStartAt(java.time.LocalDateTime.now().minusSeconds(1));
        assignments.saveAndFlush(assignment);
        assertThat(call("GET",path + "/progress",studentToken,null,200).get("currentTask").asBoolean()).isTrue();
        call("POST","/api/sessions",studentToken,sessionRequest,200);
    }

    @Test void legacyMissingClassesAreGroupedWithoutChangingSavedHistory() throws Exception {
        teacher("legacy-admin", "");
        teacher("legacy-teacher-a", "兼容一班");
        teacher("legacy-teacher-b", "兼容二班");
        String admin = token("legacy-admin"), teacherA = token("legacy-teacher-a"), teacherB = token("legacy-teacher-b");
        User student = new User();
        student.setUsername("legacy-student");student.setDisplayName("旧记录同学");student.setStudentClass("兼容一班");
        student.setPasswordHash(encoder.encode("test-secret"));student.setRole("STUDENT");student = users.save(student);
        var assignment = new StudentExperimentAssignment();
        assignment.setWaitForTeacher(null); // Existing row before schedule columns were added.
        assignment.setUserId(student.getId());assignment.setExperimentCode("newton_rings");
        assignment.setAssignedByUserId(users.findByUsername("legacy-admin").orElseThrow().getId());assignments.save(assignment);
        LabSession blank = new LabSession();
        blank.setUserId(student.getId());blank.setStudentName(student.getDisplayName());blank.setExperimentCode("newton_rings");
        blank.setExperimentName("牛顿环");blank.setStatus("FINISHED");blank = sessions.save(blank);
        LabSession named = new LabSession();
        named.setUserId(student.getId());named.setStudentName(student.getDisplayName());named.setExperimentCode("newton_rings");
        named.setExperimentName("牛顿环");named.setStudentClass("兼容一班");named = sessions.save(named);
        StudentExperimentProgress submitted = new StudentExperimentProgress();
        submitted.setUserId(student.getId());submitted.setExperimentCode("newton_rings");submitted.setReportCompleted(true);
        submitted.setReportSessionId(blank.getId());submitted.setReportSectionsJson("{\"results\":\"旧报告\"}");progress.save(submitted);
        long userId = student.getId();
        var rows = call("GET", "/api/teacher/classroom?experimentCode=newton_rings", admin, null, 200).get("students");
        var ownRows = java.util.stream.StreamSupport.stream(rows.spliterator(), false).filter(row -> row.get("userId").asLong() == userId).toList();
        assertThat(ownRows).hasSize(1);
        assertThat(ownRows.get(0).get("studentClass").asText()).isEqualTo("兼容一班");
        var reports = call("GET", "/api/teacher/reports?experimentCode=newton_rings&className=兼容一班", teacherA, null, 200);
        assertThat(reports.findValuesAsText("studentClass")).contains("兼容一班");
        assertThat(call("GET", "/api/teacher/reports/" + blank.getId(), teacherA, null, 200).get("studentClass").asText()).isEqualTo("兼容一班");
        call("GET", "/api/teacher/reports/" + blank.getId(), teacherB, null, 403);
        assertThat(sessions.findById(blank.getId()).orElseThrow().getStudentClass()).isNull();

        // An explicit historical class must not be replaced by today's account class.
        named.setStudentClass("兼容二班");sessions.save(named);
        rows = call("GET", "/api/teacher/classroom?experimentCode=newton_rings", admin, null, 200).get("students");
        ownRows = java.util.stream.StreamSupport.stream(rows.spliterator(), false).filter(row -> row.get("userId").asLong() == userId).toList();
        assertThat(ownRows.stream().map(row -> row.get("studentClass").asText())).containsExactlyInAnyOrder("兼容一班", "兼容二班");

        // Multiple memberships with no saved assignment class are ambiguous.
        StudentClassMembership secondClass = new StudentClassMembership();
        secondClass.setUserId(userId);secondClass.setClassName("兼容二班");memberships.save(secondClass);
        assignments.delete(assignment);
        rows = call("GET", "/api/teacher/classroom?experimentCode=newton_rings", admin, null, 200).get("students");
        ownRows = java.util.stream.StreamSupport.stream(rows.spliterator(), false).filter(row -> row.get("userId").asLong() == userId).toList();
        assertThat(ownRows.stream().map(row -> row.get("studentClass").asText())).contains("未分班");
        call("GET", "/api/teacher/reports/" + blank.getId(), teacherA, null, 403);
    }
    @Test void opticalPreparationFromAssignmentToTeacherReport() throws Exception {
        teacher("optics-admin","");
        teacher("optics-other","其他班");
        String admin=token("optics-admin"), other=token("optics-other");
        for (var mode : List.of("rings","wedge")) {
            String username="optics-"+mode;
            var input=(com.fasterxml.jackson.databind.node.ObjectNode)json.readTree(
                    getClass().getResourceAsStream("/physics-lab/"+mode+".json"));
            String code=input.path("experiment").asText();
            String cls="光学"+mode;
            call("POST","/api/teacher/students/import",admin,Map.of("className",cls,
                    "defaultPassword","test-secret","students",List.of(Map.of("username",username,
                    "displayName","仿真测试","studentClass",cls))),200);
            Long id=users.findByUsername(username).orElseThrow().getId();
            call("POST","/api/teacher/students/assignments/bulk",admin,Map.of("userIds",List.of(id),
                    "experimentCodes",List.of(code),"className",cls,"mode","append","startAt",java.time.LocalDateTime.now().minusMinutes(1)),200);
            String login=token(username);
            String student="/api/student/experiments/"+code;
            input.put("startedAt",100L).put("revision",70100L).put("durationSeconds",65).put("totalScore",2);
            var config=call("GET","/api/experiments/"+code,login,null,200);
            assertThat(config.path("simulation").path("url").asText()).isEqualTo("/physics-lab/optics/index.html?mode="+mode);
            call("PUT",student+"/simulation-result",login,Map.of("version",3),400);
            call("POST",student+"/progress/simulation",login,null,400);
            var saved=call("PUT",student+"/simulation-result",login,input,200);
            assertThat(saved.get("totalScore").asInt()).isEqualTo(100);
            var tasks=call("GET","/api/student/experiments/progress",login,null,200);
            assertThat(tasks.findValue("simulationCompleted").asBoolean()).isTrue();
            assertThat(tasks.findValue("simulationRequired").asBoolean()).isTrue();
            String teacher="/api/teacher/simulation-results";
            String query="?experimentCode="+code;
            var list=call("GET",teacher+query+"&className="+cls,admin,null,200);
            assertThat(list.size()).isEqualTo(1);
            assertThat(list.get(0).get("totalScore").asInt()).isEqualTo(100);
            assertThat(list.get(0).get("durationSeconds").asInt()).isEqualTo(65);
            assertThat(list.get(0).get("reportReady").asBoolean()).isTrue();
            var detail=call("GET",teacher+"/"+id+query,admin,null,200);
            assertThat(detail.get("readings")).isEqualTo(input.get("readings"));
            call("GET",teacher+"/"+id+query,other,null,404);
            input.put("revision", 80100L).put("value", 1);
            for (int retry=0; retry<2; retry++) call("PUT",student+"/simulation-result",login,input,200);
            var summary=call("GET",teacher+query+"&className="+cls,admin,null,200).get(0);
            assertThat(summary.path("attemptCount").asInt()).isEqualTo(2);
            assertThat(summary.path("totalSteps").asInt()).isEqualTo(7);
            assertThat(summary.at("/attempts/0/score").asInt()).isEqualTo(100);
            assertThat(summary.at("/attempts/1/score").asInt()).isEqualTo(80);
            String prior=teacher+"/"+id+query+"&revision=70100";
            assertThat(call("GET",prior,admin,null,200).path("totalScore").asInt()).isEqualTo(100);
            call("GET",prior,other,null,404);
            call("GET",teacher+"/"+id+query+"&revision=101",admin,null,404);
            call("PUT",student+"/simulation-result",login,input.put("revision",70100L),409);
        }
    }

}
