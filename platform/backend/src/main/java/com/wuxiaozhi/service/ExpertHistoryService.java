package com.wuxiaozhi.service;

import com.wuxiaozhi.expert.ExpertConnection;
import com.wuxiaozhi.expert.ExpertThreads.Scope;
import com.wuxiaozhi.expert.ExpertThreads.ContextUsage;
import com.wuxiaozhi.entity.ExpertConversation;
import com.wuxiaozhi.repository.ExpertConversationRepository;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;

/** Only ownership/routing metadata lives here; messages are read from Octop. */
@Service
public class ExpertHistoryService {
    private final ExpertConversationRepository repository;
    private final ExpertConnection connection;
    // Serialise updates of the same mapping without making the whole class wait on one gateway call.
    private final Object[] locks = java.util.stream.Stream.generate(Object::new).limit(256).toArray();

    private Object lock(String id) {
        return locks[Math.floorMod(id.hashCode(), locks.length)];
    }

    public ExpertHistoryService(ExpertConversationRepository repository, ExpertConnection connection) {
        this.repository = repository;
        this.connection = connection;
    }
    public List<Map<String, Object>> list(long userId, String expertId, Long labSessionId) {
        return list(userId, expertId, labSessionId, false);
    }
    public List<Map<String, Object>> list(long userId, String expertId, Long labSessionId, boolean includeArchived) {
        var links = repository.findByUserIdAndExpertIdAndLabSessionIdOrderByUpdatedAtDesc(userId, expertId, labSessionId);
        return summaries(links.stream().filter(c -> c.getStudyScope() == null).toList(), expertId, includeArchived);
    }
    public List<Map<String, Object>> studyList(long userId, String expertId, String studyScope, boolean includeArchived) {
        var links = repository.findByUserIdAndExpertIdAndLabSessionIdOrderByUpdatedAtDesc(userId, expertId, null);
        return summaries(links.stream().filter(c -> studyScope.equals(c.getStudyScope())).toList(), expertId, includeArchived);
    }
    public List<Map<String, Object>> listForExperiment(long userId, String expertId, String experimentCode,
                                                       boolean includeArchived) {
        return summaries(repository.findForExperiment(userId, expertId, experimentCode), expertId, includeArchived);
    }
    private List<Map<String, Object>> summaries(List<ExpertConversation> links, String expertId, boolean includeArchived) {
        return links.stream()
                // MySQL may compare case-insensitively, while Octop expert IDs are case-sensitive.
                .filter(c -> expertId.equals(c.getExpertId()))
                .filter(c -> c.getThreadId() != null && (includeArchived || c.getArchivedAt() == null))
                .map(this::summary).toList();
    }
    private Map<String, Object> summary(ExpertConversation c) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", c.getId());
        result.put("title", Objects.toString(c.getTitle(), "物理专家对话"));
        result.put("updatedAt", c.getUpdatedAt());
        result.put("archived", c.getArchivedAt() != null);
        if (c.getLabSessionId() != null) result.put("labSessionId", c.getLabSessionId());
        return result;
    }
    private ExpertConversation ownedThread(String id, long userId, String expertId, Long labSessionId) {
        ExpertConversation c = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        checkOwner(c, userId, expertId, labSessionId);
        if (c.getThreadId() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return c;
    }
    public Map<String, Object> setArchived(String id, long userId, String expertId,
                                                        Long labSessionId, boolean archived) {
        synchronized (lock(id)) {
            ExpertConversation c = ownedThread(id, userId, expertId, labSessionId);
            if ((c.getArchivedAt() != null) != archived) {
                c.setArchivedAt(archived ? LocalDateTime.now() : null);
                repository.saveAndFlush(c);
            }
            return summary(c);
        }
    }
    public Map<String, Object> get(String id, long userId, String expertId) {
        return get(id, userId, expertId, null);
    }
    public Map<String, Object> get(String id, long userId, String expertId, Long labSessionId) {
        ExpertConversation c = ownedThread(id, userId, expertId, labSessionId);
        if (!c.getThreadId().matches("thr_[a-zA-Z0-9]+")) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
        try {
            var page = connection.threads(expertId).messages(new Scope(id, userId, labSessionId), c.getThreadId());
            return Map.of("id", id, "mode", Objects.toString(c.getMode(), "ask"), "archived", c.getArchivedAt() != null,
                    "messages", page.messages(), "legacyReadOnly", page.legacyReadOnly());
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "专家历史读取服务连接失败");
        }
    }
    public Optional<ContextUsage> contextUsage(String id, long userId, String expertId, Long labSessionId) {
        ExpertConversation c = ownedThread(id, userId, expertId, labSessionId);
        try {
            return connection.threads(expertId).contextUsage(new Scope(id, userId, labSessionId), c.getThreadId());
        } catch (IOException unavailable) {
            return Optional.empty();
        }
    }
    public String begin(String id, long userId, String expertId, String prompt, String mode) {
        return begin(id, userId, expertId, prompt, mode, null);
    }
    public String checkAttachmentTarget(String id, long userId, String expertId, Long labSessionId) {
        synchronized (lock(id)) {
            return writableThread(new Scope(id, userId, labSessionId), expertId, repository.findById(id).orElse(null));
        }
    }
    private String writableThread(Scope scope, String expertId, ExpertConversation link) {
        if (link != null) {
            checkOwner(link, scope.userId(), expertId, scope.labSessionId());
            requireWritable(link);
        }
        try {
            return connection.threads(expertId).writableThread(scope, link == null ? null : link.getThreadId());
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "无法创建或确认专家会话");
        }
    }
    private void requireWritable(ExpertConversation c) {
        if (c.getArchivedAt() != null) throw new ResponseStatusException(HttpStatus.CONFLICT,
                "这条对话已归档，请先恢复对话");
    }
    public String begin(String id, long userId, String expertId, String prompt, String mode, Long labSessionId) {
        return begin(id, userId, expertId, prompt, mode, labSessionId, null);
    }

    public String begin(String id, long userId, String expertId, String prompt, String mode, Long labSessionId, String studyScope) {
        synchronized (lock(id)) {
            ExpertConversation c = repository.findById(id).orElseGet(() -> {
                ExpertConversation created = new ExpertConversation();
                created.setId(id); created.setUserId(userId); created.setExpertId(expertId);
                created.setLabSessionId(labSessionId);
                created.setStudyScope(studyScope);
                created.setTitle(prompt.substring(0, prompt.offsetByCodePoints(0, Math.min(60, prompt.codePointCount(0, prompt.length())))));
                return created;
            });
            if (!Objects.equals(studyScope, c.getStudyScope()))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "会话与当前课程或仿真轮次不符");
            c.setThreadId(writableThread(new Scope(id, userId, labSessionId), expertId, c));
            c.setMode(mode); c.setUpdatedAt(LocalDateTime.now()); repository.saveAndFlush(c);
            return c.getThreadId();
        }
    }
    private void checkOwner(ExpertConversation c, long userId, String expertId, Long labSessionId) {
        if (!Objects.equals(c.getUserId(), userId) || !c.getExpertId().equals(expertId)
                || !Objects.equals(c.getLabSessionId(), labSessionId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
