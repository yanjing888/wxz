package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.wuxiaozhi.entity.*;
import com.wuxiaozhi.repository.*;
import com.wuxiaozhi.security.JwtUtil;
import com.wuxiaozhi.service.ExperimentConfigService;
import com.wuxiaozhi.support.MySqlIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.mock.web.MockMultipartFile;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest @AutoConfigureMockMvc
@TestPropertySource(properties = {"wuxiaozhi.test.database-id=experiment-management", "spring.jpa.hibernate.ddl-auto=create-drop", "wuxiaozhi.jwt.secret=experiment-management-isolated-test-secret-long-enough"})
class ExperimentManagementIntegrationTest extends MySqlIntegrationTestSupport {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired ExperimentDefinitionRepository definitions;
    @Autowired ExperimentConfigService configs;
    @Autowired JwtUtil jwt;
    String token(String role) {
        var u = new User(); u.setUsername("management-" + role); u.setDisplayName(role); u.setRole(role); u.setPasswordHash("unused-test-hash");
        users.saveAndFlush(u); return "Bearer " + jwt.generateToken(u.getId(), u.getUsername(), role, u.getAuthVersion());
    }
    @Test void teacherCanPersistTutorialAndUploadMediaButStudentCannotManage() throws Exception {
        String teacher = token("TEACHER"), student = token("STUDENT"), path = "/api/teacher/experiment-management/newton_rings";
        mvc.perform(get("/api/teacher/experiment-management").header("Authorization", student))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/teacher/experiment-management").header("Authorization", teacher))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(47))
                .andExpect(jsonPath("$[?(@.code == 'gamma')].simulation.rubric[0].label").value("防护、取源与预热"))
                .andExpect(jsonPath("$[?(@.code == 'relativity')].simulation.rubric[0].label").value("四点能量定标"));
        mvc.perform(get(path).header("Authorization", student)).andExpect(status().isForbidden());
        for (String code : java.util.List.of("gamma", "relativity")) {
            var detail = mvc.perform(get("/api/teacher/experiment-management/" + code).header("Authorization", teacher))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.config.simulation.guideSteps.length()").value(6))
                    .andExpect(jsonPath("$.config.steps.length()").value(5))
                    .andExpect(jsonPath("$.config.simulation.engine").value("physics-lab"))
                    .andExpect(jsonPath("$.config.simulation.standalone").value(false))
                    .andReturn().getResponse();
            var guide = json.readTree(detail.getContentAsByteArray());
            assertThat(guide.get("teachingGuide").asText()).contains("实验目的", "实验原理", "仪器与材料", "数据处理");
            for (var stage : guide.at("/config/simulation/guideSteps")) {
                for (String key : java.util.List.of("title", "instruction", "record")) {
                    assertThat(stage.path(key).asText()).isNotBlank();
                }
            }
        }
        var response = mvc.perform(get(path).header("Authorization", teacher)).andExpect(status().isOk()).andReturn().getResponse();
        var body = (ObjectNode) json.readTree(response.getContentAsByteArray());
        var step = (ObjectNode) body.path("config").path("steps").path("1");
        step.put("imageRequired", false); step.put("tableRequired", true);
        ((ObjectNode) step.path("tut")).put("videoUrl", "/uploads/teaching.mp4");
        mvc.perform(put(path).header("Authorization", student).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isForbidden());
        mvc.perform(put(path).header("Authorization", teacher).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(0));
        assertThat(definitions.findById("newton_rings")).isPresent();
        assertThat(configs.getByCode("newton_rings").getSteps().get("1").getImageRequired()).isFalse();
        mvc.perform(get(path).header("Authorization", teacher)).andExpect(status().isOk()).andExpect(jsonPath("$.config.steps.1.tableRequired").value(true));
        mvc.perform(put(path).header("Authorization", teacher).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isConflict());
        byte[] mp4 = new byte[]{0,0,0,20,'f','t','y','p','i','s','o','m',0,0,0,0,0,0,0,0};
        var file = new MockMultipartFile("file", "demo.mp4", "video/mp4", mp4);
        mvc.perform(multipart("/api/teacher/experiment-management/media").file(file).header("Authorization", student)).andExpect(status().isForbidden());
        var uploaded = mvc.perform(multipart("/api/teacher/experiment-management/media").file(file).header("Authorization", teacher)).andExpect(status().isOk()).andReturn().getResponse();
        String url = json.readTree(uploaded.getContentAsByteArray()).path("url").asText();
        mvc.perform(get(url)).andExpect(status().isOk()).andExpect(content().contentType("video/mp4")).andExpect(content().bytes(mp4));

        var newConfig = json.createObjectNode(); newConfig.put("name", "新建光学实验"); newConfig.put("category", "optics"); newConfig.put("teachingContent", "教师维护的实验目的与原理");
        var newSteps = newConfig.putObject("steps"); newSteps.putObject("1").put("title", "实验准备").put("imageRequired", false);
        var createBody = json.createObjectNode(); createBody.set("config", newConfig);
        mvc.perform(post("/api/teacher/experiment-management").header("Authorization", student).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(createBody))).andExpect(status().isForbidden());
        var createdResponse = mvc.perform(post("/api/teacher/experiment-management").header("Authorization", teacher).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(createBody))).andExpect(status().isOk()).andReturn().getResponse();
        var created = json.readTree(createdResponse.getContentAsByteArray()); String createdCode = created.path("config").path("code").asText();
        assertThat(createdCode).startsWith("exp_"); assertThat(definitions.findById(createdCode)).isPresent();
        mvc.perform(get("/api/teacher/experiment-management/" + createdCode).header("Authorization", teacher)).andExpect(status().isOk()).andExpect(jsonPath("$.teachingGuide").value("教师维护的实验目的与原理"));
        assertThat(configs.listAll()).extracting(com.wuxiaozhi.dto.experiment.ExperimentConfig::getCode).contains(createdCode);
    }

    @Test @org.springframework.transaction.annotation.Transactional
    void legacySimulationDefinitionGainsPracticalStepsWithoutRewritingTeacherContent() throws Exception {
        var legacy = configs.getByCode("relativity");
        legacy.setName("本校相对论效应");
        legacy.setTeachingContent("教师补充说明");
        legacy.getSimulation().setStandalone(true);
        legacy.getSimulation().setEngine(null);
        legacy.setSteps(java.util.Map.of("1", new com.wuxiaozhi.dto.experiment.StepConfig()));
        String content = json.writeValueAsString(legacy);
        var row = new ExperimentDefinition();
        row.setCode("relativity");
        row.setUpdatedBy(77L);
        row.setUpdatedAt(java.time.LocalDateTime.now());
        row.setContentJson(content);
        definitions.saveAndFlush(row);
        var loaded = configs.getByCode("relativity");
        assertThat(loaded.getName()).isEqualTo("本校相对论效应");
        assertThat(loaded.getTeachingContent()).isEqualTo("教师补充说明");
        assertThat(loaded.getSteps()).hasSize(5);
        assertThat(loaded.hasPhysicsLab()).isTrue();
        assertThat(loaded.simulationOnly()).isFalse();
        assertThat(configs.listAll()).filteredOn(c -> c.getCode().equals("relativity"))
                .allSatisfy(c -> assertThat(c.getSteps()).hasSize(5));
        assertThat(definitions.findById("relativity").orElseThrow().getContentJson()).isEqualTo(content);
    }
}
