package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.entity.ChatMessage;
import com.wuxiaozhi.entity.LabSession;
import com.wuxiaozhi.repository.ChatMessageRepository;
import com.wuxiaozhi.repository.LabSessionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class LabSessionArchiveTest {
    private final LabSessionRepository sessions = mock(LabSessionRepository.class);
    private final ChatMessageRepository messages = mock(ChatMessageRepository.class);
    private final LabSessionService service = new LabSessionService(sessions, messages, null, null, null,
            null, null, null, null, null, new ObjectMapper(), mock(PlatformTransactionManager.class), null, null, null);

    @Test void listIsScopedAndIncludesTheOriginalTitle() {
        LabSession session = new LabSession();
        session.setId(15L);
        session.setHistoryArchived(true);
        ChatMessage question = new ChatMessage();
        question.setText("为什么看不到干涉环？");
        when(sessions.findByUserIdAndExperimentCodeAndHistoryArchivedTrueOrderByStartTimeDesc(7L, "newton_rings"))
                .thenReturn(List.of(session));
        when(messages.findTop3BySessionIdAndRoleOrderByCreatedAtAsc(15L, "user")).thenReturn(List.of(question));
        assertEquals(List.of(session), service.listArchivedSessions(7L, " newton_rings "));
        assertEquals("为什么看不到干涉环", session.getHistoryTitle());
        assertTrue(service.listArchivedSessions(8L, "newton_rings").isEmpty());
        assertTrue(service.listArchivedSessions(7L, "other").isEmpty());
        assertTrue(service.listSessions(7L, "newton_rings").isEmpty());
        assertThrows(ResponseStatusException.class, () -> service.listArchivedSessions(7L, " "));
        verify(sessions, never()).save(any());
    }

    @Test void restoringOnlyChangesVisibilityEvenForFinishedLabs() {
        LabSession session = new LabSession();
        session.setHistoryArchived(true);
        session.setStatus("FINISHED");
        session.setActiveStep(4);
        LocalDateTime end = LocalDateTime.now();
        session.setEndTime(end);
        when(sessions.findByIdAndUserId(15L, 7L)).thenReturn(Optional.of(session));
        when(sessions.save(session)).thenReturn(session);
        assertSame(session, service.restoreToHistory(15L, 7L));
        assertSame(session, service.restoreToHistory(15L, 7L));
        verify(sessions, times(1)).save(session);
        assertFalse(session.isHistoryArchived());
        assertEquals("FINISHED", session.getStatus());
        assertEquals(end, session.getEndTime());
        assertEquals(4, session.getActiveStep());
        verifyNoInteractions(messages);
    }

    @Test void anotherStudentCannotReadOrRestore() {
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.restoreToHistory(15L, 8L)).getStatusCode());
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.getMessages(15L, 8L)).getStatusCode());
        verify(sessions, never()).save(any());
        verifyNoInteractions(messages);
    }
}
