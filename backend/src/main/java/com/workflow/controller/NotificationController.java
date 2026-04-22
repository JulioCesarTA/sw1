package com.workflow.controller;

import com.workflow.model.Notification;
import com.workflow.model.User;
import com.workflow.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    public ResponseEntity<List<Notification>> findAll(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(notificationService.findByUser(user.getId()));
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Long>> stats(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(notificationService.getStats(user.getId()));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<Notification> markRead(@PathVariable String id, @AuthenticationPrincipal User user) {
        Notification n = notificationService.markRead(id, user.getId());
        return n != null ? ResponseEntity.ok(n) : ResponseEntity.notFound().build();
    }

    @PostMapping("/read-all")
    public ResponseEntity<Void> markAllRead(@AuthenticationPrincipal User user) {
        notificationService.markAllRead(user.getId());
        return ResponseEntity.noContent().build();
    }
}
