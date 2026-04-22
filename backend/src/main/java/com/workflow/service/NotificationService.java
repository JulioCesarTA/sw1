package com.workflow.service;

import com.workflow.model.Notification;
import com.workflow.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepo;

    public List<Notification> findByUser(String userId) {
        return notificationRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    public long countUnread(String userId) {
        return notificationRepo.countByUserIdAndIsReadFalse(userId);
    }

    public Notification markRead(String id, String userId) {
        return notificationRepo.findByIdAndUserId(id, userId).map(n -> {
            n.setRead(true);
            return notificationRepo.save(n);
        }).orElse(null);
    }

    public void markAllRead(String userId) {
        List<Notification> unread = notificationRepo.findByUserIdAndIsReadFalseOrderByCreatedAtDesc(userId);
        unread.forEach(n -> n.setRead(true));
        notificationRepo.saveAll(unread);
    }

    public Map<String, Long> getStats(String userId) {
        return Map.of("unread", notificationRepo.countByUserIdAndIsReadFalse(userId));
    }
}
