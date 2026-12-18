package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.dto.AiChatRequest;
import com.wuxiaozhi.entity.AiConversation;
import com.wuxiaozhi.entity.AiMessage;
import com.wuxiaozhi.repository.AiConversationRepository;
import com.wuxiaozhi.repository.AiMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AiConversationArchiveTest {
    private final AiConversationRepository conversations = mock(AiConversationRepository.class);
    private final AiMessageRepository messages = mock(AiMessageRepository.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final AiToolService service = new AiToolService(mock(AiToolCatalogService.class), conversations,
            messages, null, null, null, null, null, null, new ObjectMapper(), transactions);
    private final AiConversation chat = new AiConversation();

    @BeforeEach void fixture() {
        chat.setId(11L);
        chat.setUserId(7L);
        chat.setToolCode("explore");
        chat.setTitle("牛顿环中心为什么是暗斑");
        when(conversations.findForUpdateByIdAndUserId(11L, 7L)).thenReturn(Optional.of(chat));
        when(conversations.findByIdAndUserId(11L, 7L)).thenReturn(Optional.of(chat));
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
    }

    @Test void archiveAndRestoreAreIdempotentAndPreserveLastMessageTime() {
        when(conversations.findByUserIdAndToolCodeOrderByUpdatedAtDesc(7L, "explore")).thenReturn(List.of(chat));
        when(messages.existsByConversationId(11L)).thenReturn(true);
        LocalDateTime updated = chat.getUpdatedAt();
        assertFalse(service.listConversations(7L, "explore").get(0).isArchived());
        assertTrue(service.setArchived(7L, 11L, true).isArchived());
        LocalDateTime archived = chat.getArchivedAt();
        assertNotNull(archived);
        assertTrue(service.setArchived(7L, 11L, true).isArchived());
        assertEquals(archived, chat.getArchivedAt());
        assertTrue(service.listConversations(7L, "explore").isEmpty());
        assertTrue(service.listConversations(7L, "explore", true).get(0).isArchived());
        assertFalse(service.setArchived(7L, 11L, false).isArchived());
        assertFalse(service.setArchived(7L, 11L, false).isArchived());
        assertEquals(chat.getTitle(), service.listConversations(7L, "explore").get(0).getTitle());
        assertEquals(updated, chat.getUpdatedAt());
        verify(conversations, times(2)).save(chat);
        verify(messages, never()).save(any());
    }

    @Test void archivedQuestionsRemainReadableButCannotBeContinued() {
        chat.setArchivedAt(LocalDateTime.now());
        AiMessage question = new AiMessage();
        question.setText(chat.getTitle());
        when(messages.findByConversationIdOrderByCreatedAtAsc(11L)).thenReturn(List.of(question));
        assertEquals(chat.getTitle(), service.listMessages(7L, 11L).get(0).getText());
        AiChatRequest request = new AiChatRequest();
        request.setUserMessage("继续");
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.chatStream(7L, 11L, request, null)).getStatusCode());
        verify(messages, never()).save(any());
        verify(conversations, never()).save(any());
    }

    @Test void cannotArchiveAnEmptyConversation() {
        chat.setTitle("");
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.setArchived(7L, 11L, true)).getStatusCode());
        assertNull(chat.getArchivedAt());
        verify(conversations, never()).save(any());
    }

    @Test void archiveRequiresTheOwnerAndTheExploreTool() {
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.setArchived(8L, 11L, true)).getStatusCode());
        chat.setToolCode("report-assist");
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.setArchived(7L, 11L, true)).getStatusCode());
        verify(conversations, never()).save(any());
        verifyNoInteractions(messages);
    }
}
