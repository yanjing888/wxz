package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class OctopHistoryMapperTest {
    private final ObjectMapper json = new ObjectMapper();
    private final OctopHistoryMapper mapper = new OctopHistoryMapper(json);

    @Test void simulationHistoryShowsConsentWithoutReplayingProgress() throws Exception {
        var input = json.createObjectNode().put("role", "user");
        String context = "物小智本轮课程\n实验：相对论 (relativity)\n场景：独立仿真\n本轮仿真摘要（本轮）\n完成 2/6";
        var row = mapper.message(input.put("content", "[WXZ_LAB_CONTEXT]" + json.writeValueAsString(context) + "\n请复盘"));
        assertTrue(row.path("includeSimulationProgress").asBoolean());
        assertEquals("请复盘", row.path("text").asText());
        assertFalse(row.has("stepId") || row.has("includeReadings"));
    }

    @Test void keepsQuestionReadingLabelAndRelativeDisplayNameOnly() throws Exception {
        var input = json.createObjectNode().put("role", "user");
        String context = "现场实验\n第 3 步：直径\n本步正式读数（共 1 条）：\n{\"直径\":\"3.5\"}";
        var blocks = input.putArray("content");
        blocks.addObject().put("type", "text").put("text", "[WXZ_LAB_CONTEXT]" + json.writeValueAsString(context)
                + "\n请看这张图");
        blocks.addObject().put("type", "text").put("text", "\n怎么复测？");
        blocks.addObject().put("type", "image").put("filename", "duplicate.jpg");
        input.putArray("inbound_attachments").addObject().put("filename", "第一组/环纹.jpg")
                .put("workspace_path", "inbound/secret.jpg").put("url", "private");

        assertEquals(json.readTree("""
                {"role":"user","text":"请看这张图\\n怎么复测？","stepId":3,"includeReadings":true,
                 "streaming":false,"attachments":[{"name":"第一组/环纹.jpg"}],"statuses":[]}
                """), mapper.message(input));
    }

    @Test void hidesContextWithoutReadingsOrWithInvalidMetadata() throws Exception {
        var input = json.createObjectNode().put("role", "user");
        String context = json.writeValueAsString("现场实验\n第 1 步：对焦");
        var question = mapper.message(input.put("content", "[WXZ_LAB_CONTEXT]" + context + "\n请帮我对焦"));
        assertEquals(1, question.path("stepId").asInt());
        assertEquals("请帮我对焦", question.path("text").asText());
        assertFalse(question.has("includeReadings"));
        for (String header : new String[] {"broken", ""}) {
            var row = mapper.message(input.put("content", "[WXZ_LAB_CONTEXT]" + header + "\n请帮我对焦"));
            assertEquals("请帮我对焦", row.path("text").asText());
            assertFalse(row.has("stepId"));
            assertFalse(row.has("includeReadings"));
        }
        assertNull(mapper.message(input.put("content", "[WXZ_LAB_CONTEXT]truncated")));
    }

    @Test void supportsLegacyTextAndFilesWithoutTextAndDropsPrivatePaths() throws Exception {
        var input = json.createObjectNode().put("role", "user").put("content", "原问题");
        assertEquals("原问题", mapper.message(input).path("text").asText());
        input.putArray("inbound_attachments");
        var blocks = input.putArray("content");
        blocks.addObject().put("type", "file").put("filename", "数据.csv").put("url", "private");
        blocks.addObject().put("type", "image_url").put("name", "图像/环纹.jpg");
        for (String path : new String[] {"inbound/internal", "/tmp/internal", "C:\\internal",
                "folder/../internal", "https://internal", "bad\nname", " "}) {
            blocks.addObject().put("type", "image").put("filename", path);
        }
        blocks.addObject().put("type", "file").put("workspace_path", "hidden/file").put("name", "hidden/file");
        assertEquals(json.readTree("""
                {"role":"user","text":"","streaming":false,"statuses":[],
                 "attachments":[{"name":"数据.csv"},{"name":"图像/环纹.jpg"}]}
                """), mapper.message(input));
    }

    @Test void mapsAssistantStatusBlocksInOrderAndSkipsInternalMessages() throws Exception {
        var input = json.createObjectNode().put("role", "tool").put("content", "private");
        assertNull(mapper.message(input));
        input.put("role", "assistant");
        var blocks = input.putArray("content");
        blocks.addObject().put("type", "tool").put("text", "private");
        assertNull(mapper.message(input));
        blocks.addObject().put("type", "thinking").put("thinking", "观察");
        blocks.addObject().put("type", "reasoning").put("text", "分析");
        blocks.addObject().put("type", "text").put("text", "回答");
        assertEquals(json.readTree("""
                {"role":"ai","text":"回答","streaming":false,"attachments":[],"statuses":[
                 {"kind":"thinking","number":1,"text":"观察"},{"kind":"thinking","number":2,"text":"分析"}]}
                """), mapper.message(input));
    }
}
