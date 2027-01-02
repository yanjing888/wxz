package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.wuxiaozhi.entity.StudentExperimentProgress;
import com.wuxiaozhi.entity.User;
import com.wuxiaozhi.repository.StudentExperimentProgressRepository;
import com.wuxiaozhi.repository.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OpticsPreparationTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private ObjectNode sample(String name) throws Exception {
        try (var stream=getClass().getResourceAsStream("/physics-lab/"+name+".json")){
            return ((ObjectNode)mapper.readTree(stream)).put("startedAt",100).put("revision",500);
        }
    }
    @Test void browserMeasurementsReachTeacherSummaryAndReport() throws Exception {
        for (String mode:List.of("rings","wedge")) {
            var input=sample(mode);
            String code=input.get("experiment").asText();
            var repo=mock(StudentExperimentProgressRepository.class);
            var users=mock(UserRepository.class);
            var roster=mock(ClassRosterService.class);
            var access=mock(StudentExperimentAccessService.class);
            var service=new SimulationResultService(repo,users,access,roster, mapper, mock(com.wuxiaozhi.repository.OpticsSubmissionRepository.class));
            User student=new User(),teacher=new User();
            student.setId(7L);
            when(users.lockById(7L)).thenReturn(Optional.of(student));
            var progress=new StudentExperimentProgress();
            progress.setExperimentCode(code);
            progress.setUserId(7L);
            when(repo.findByUserIdAndExperimentCode(7L,code)).thenReturn(Optional.of(progress));
            when(access.assignmentClass(7L,code)).thenReturn("A");
            when(roster.scope(teacher,null)).thenReturn("A");
            when(roster.students(teacher,"A")).thenReturn(List.of(student));
            when(repo.findByExperimentCodeAndUserIdIn(code,List.of(7L))).thenReturn(List.of(progress));
            var result=service.save(7L,code,input.put("totalScore",1));
            verify(access).requireCurrentIfStudent(7L,code);
            assertEquals(100,result.get("totalScore").asInt());
            assertTrue(progress.isSimulationCompleted());
            assertTrue(service.list(teacher,code,null).get(0).get("reportReady").asBoolean());
            assertEquals(result.get("readings"),service.detail(teacher,code,7L).get("readings"));
            assertTrue(service.save(7L,code,input).get("passed").asBoolean());
            verify(repo,times(1)).saveSimulationResult(progress);
            service.save(7L,code,input.deepCopy().put("revision",501).put("endedAtStep",3));
            var early=service.list(teacher,code,null).get(0);
            assertEquals(3,early.get("completedSteps").asInt());
            assertFalse(early.get("passed").asBoolean());
            var wrong=OpticsPreparation.grade(code,input.put("value",1),mapper);
            assertFalse(wrong.get("passed").asBoolean());
            assertEquals(80,wrong.get("totalScore").asInt());
            input.withArray("readings").remove(0);
            assertThrows(ResponseStatusException.class,()->OpticsPreparation.grade(code,input,mapper));
        }
    }
    @Test void directViewingUsesNoCameraAndStillRequiresShutdown() throws Exception {
        for (String mode:List.of("rings","wedge")) {
            var input=sample(mode);
            input.remove("ccd");
            String code=input.path("experiment").asText();
            var result=OpticsPreparation.grade(code,input,mapper);
            assertTrue(result.get("passed").asBoolean());
            assertFalse(result.has("ccd"));
            input.put("power",true);
            assertThrows(ResponseStatusException.class,()->OpticsPreparation.grade(code,input,mapper));
        }
    }
    @Test void explicitEndKeepsUnfinishedWorksheetsWithoutCreditingMissingWork() throws Exception {
        for(String mode:List.of("rings","wedge")){
            var input=sample(mode).put("endedAtStep",7);
            String code=input.get("experiment").asText();
            assertEquals(100,OpticsPreparation.grade(code,input,mapper).get("totalScore").asInt());
            input.put("endedAtStep",6).put("clean",false);
            var beforeCleanup=OpticsPreparation.grade(code,input,mapper);
            assertEquals(90,beforeCleanup.path("totalScore").asInt());
            assertFalse(beforeCleanup.path("passed").asBoolean());
            input.put("endedAtStep",0).put("totalScore",100).putNull("value").put("note","");
            input.putArray("seen");
            input.putArray("answers");
            input.withArray("readings").set(2,mapper.nullNode());
            var early=OpticsPreparation.grade(code,input,mapper);
            assertEquals(0,early.get("totalScore").asInt());
            assertEquals(input.get("readings"),early.get("readings"));
            assertFalse(early.path("passed").asBoolean());
            assertFalse(early.has("mean"));
        }
    }

    @Test void activeTimeIsOptionalAndBoundedByWallTime() throws Exception {
        var input=sample("rings").put("revision",71000);
        assertFalse(OpticsPreparation.grade("newton_rings",input,mapper).has("durationSeconds"));
        input.put("durationSeconds",65);
        assertEquals(65,OpticsPreparation.grade("newton_rings",input,mapper).get("durationSeconds").asInt());
        input.put("durationSeconds",1000);
        assertThrows(ResponseStatusException.class,()->OpticsPreparation.grade("newton_rings",input,mapper));
    }
    @Test void invalidOrderWrongExperimentAndFringeCountFail() throws Exception {
        var rings=sample("rings");
        var wedge=sample("wedge");
        rings.withArray("readings").set(3,mapper.getNodeFactory().numberNode(21));
        wedge.withArray("counts").set(2,mapper.getNodeFactory().numberNode(11));
        assertThrows(ResponseStatusException.class,()->OpticsPreparation.grade("newton_rings",rings,mapper));
        assertThrows(ResponseStatusException.class,()->OpticsPreparation.grade("newton_rings",wedge,mapper));
        assertThrows(ResponseStatusException.class,()->OpticsPreparation.grade("air_wedge_thickness",wedge,mapper));
    }
}
