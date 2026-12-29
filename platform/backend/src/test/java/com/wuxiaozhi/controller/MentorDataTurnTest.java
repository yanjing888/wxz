package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.controller.OctopPreviewController.PreviewQuestion;
import com.wuxiaozhi.service.ExpertCaptureService;
import com.wuxiaozhi.service.LabSessionService;
import com.wuxiaozhi.service.PhysicsLabService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MentorDataTurnTest {
    private final ExpertCaptureService camera = mock(ExpertCaptureService.class);
    private final LabSessionService labs = mock(LabSessionService.class);
    private final PhysicsLabService sims = mock(PhysicsLabService.class);

    private PreviewQuestion lab(String extra) throws Exception {
        return new ObjectMapper().readValue("""
                {"labSessionId":40,"stepId":2,"message":"检查数据",%s}
                """.formatted(extra), PreviewQuestion.class);
    }

    private List<String> allowed(PreviewQuestion q) {
        return MentorDataTurn.permissions(6L, q, "craft", camera);
    }

    private MentorDataTurn turn(PreviewQuestion q) {
        return new MentorDataTurn(6L, q, allowed(q), labs, sims, camera);
    }

    @Test void nativeModeAndExplicitSelectionPrecedeAuthorization() throws Exception {
        var q = lab("\"autoReadings\":true,\"autoCapture\":true");
        for (String mode : List.of("ask", "plan"))
            assertTrue(MentorDataTurn.permissions(6L, q, mode, camera).isEmpty());
        assertTrue(allowed(lab("\"mcpServers\":[],\"autoReadings\":true")).isEmpty());
        assertEquals(List.of("wxz_current_step", "wxz_instrument", "wxz_readings"), allowed(q));
        assertFalse(allowed(lab("\"autoReadings\":true,\"includeReadings\":true")).contains("wxz_readings"));
        assertTrue(turn(lab("\"autoReadings\":false")).request("wxz_readings").containsKey("error"));
        verifyNoInteractions(labs, sims, camera);
    }

    @Test void lazyAndScopedAtTimeOfUse() throws Exception {
        var q = lab("\"autoReadings\":true");
        var turn = turn(q);
        verifyNoInteractions(labs);
        when(labs.expertReadings(40L, 6L, 2, "检查数据")).thenReturn("本步正式读数（1）");
        assertEquals("本步正式读数（1）", turn.request("wxz_readings").get("text"));
        assertTrue(turn.request("wxz_readings").containsKey("error"));
        assertTrue(turn.request("wxz_simulation").containsKey("error"));
        verify(labs).expertReadings(40L, 6L, 2, "检查数据");
        when(labs.expertReadings(40L, 6L, 2, "检查数据"))
                .thenThrow(new ResponseStatusException(HttpStatus.CONFLICT, "private"));
        var denied = turn(q).request("wxz_readings");
        assertTrue(denied.containsKey("error"));
        assertFalse(denied.toString().contains("private"));
        verifyNoInteractions(camera, sims);
    }

    @Test void requiresCurrentStationAndOnePhotoOnly() throws Exception {
        String options = "\"autoCapture\":true,\"autoCaptureRevision\":\"v1\"";
        var q = lab(options);
        when(camera.status(40L, 6L, 2)).thenReturn(new ExpertCaptureService.Status(true, "", "v2"));
        assertFalse(allowed(q).contains("wxz_capture"));
        when(camera.status(40L, 6L, 2)).thenReturn(new ExpertCaptureService.Status(true, "", "v1"));
        assertFalse(allowed(lab(options + ",\"attachmentIds\":[\"photo\"]")).contains("wxz_capture"));
        var turn = turn(q);
        var output = new java.io.ByteArrayOutputStream();
        var fixture = new java.awt.image.BufferedImage(64, 32, java.awt.image.BufferedImage.TYPE_INT_RGB);
        javax.imageio.ImageIO.write(fixture, "jpeg", output);
        when(camera.capture(eq(40L), eq(6L), eq(2), any(UUID.class), any(Instant.class), eq(true), eq("v1")))
                .thenReturn(new ExpertCaptureService.Photo(output.toByteArray(), "private", Instant.now()));
        var result = turn.request("wxz_capture");
        assertTrue(result.get("image_base64").toString().startsWith("/9j/"));
        assertFalse(result.toString().contains("private"));
        assertTrue(turn.request("wxz_capture").containsKey("error"));
        verify(camera).capture(eq(40L), eq(6L), eq(2), any(), any(), eq(true), eq("v1"));
    }

    @Test void noisyInstrumentPhotoFitsWebSocketFrame() throws Exception {
        var noisy = new java.awt.image.BufferedImage(1920, 1080, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var rng = new java.util.Random(42);
        for (int y = 0; y < 1080; y++) for (int x = 0; x < 1920; x++) noisy.setRGB(x, y, rng.nextInt());
        var output = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(noisy, "jpeg", output);
        assertTrue(output.size() > 1024 * 1024);
        byte[] preview = MentorDataTurn.previewJpeg(output.toByteArray());
        assertTrue(preview.length > 0 && preview.length <= 640 * 1024);
        assertEquals(0, MentorDataTurn.previewJpeg(new byte[]{1,2,3}).length);
    }

    @Test void simulationAccessNeverGrantsLabTools() throws Exception {
        UUID id = UUID.randomUUID();
        var q = new ObjectMapper().readValue("""
                {"experimentCode":"gamma","attemptId":"%s","autoSimulationProgress":true,"autoReadings":true}
                """.formatted(id), PreviewQuestion.class);
        assertEquals(List.of("wxz_simulation"), allowed(q));
        when(sims.mentorProgress(6L, "gamma", id.toString(), true)).thenReturn("0/3");
        assertEquals("0/3", turn(q).request("wxz_simulation").get("text"));
        verifyNoInteractions(camera);
    }
}
