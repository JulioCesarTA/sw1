package com.workflow.controller;

import com.workflow.model.WorkflowStage;
import com.workflow.model.WorkflowTransition;
import com.workflow.model.User;
import com.workflow.service.WorkflowService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/workflows")
@RequiredArgsConstructor
public class WorkflowController {

    private final WorkflowService workflowService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<Map<String, Object>>> findAll(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.findAll(user));
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> findOne(@PathVariable String id, @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.findOne(id, user));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Object> create(@RequestBody Map<String, Object> body, @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.create(body, user));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Object> update(@PathVariable String id, @RequestBody Map<String, Object> body,
                                         @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.update(id, body, user));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Void> remove(@PathVariable String id, @AuthenticationPrincipal User user) {
        workflowService.remove(id, user);
        return ResponseEntity.noContent().build();
    }

    // ── Stages ────────────────────────────────────────────────────────────────

    @PostMapping("/stages")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowStage> createStage(@RequestBody Map<String, Object> body,
                                                     @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.createStage(body, user));
    }

    @PatchMapping("/stages/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowStage> updateStage(@PathVariable String id, @RequestBody Map<String, Object> body,
                                                     @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.updateStage(id, body, user));
    }

    @DeleteMapping("/stages/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Void> deleteStage(@PathVariable String id, @AuthenticationPrincipal User user) {
        workflowService.deleteStage(id, user);
        return ResponseEntity.noContent().build();
    }

    // ── Transitions ───────────────────────────────────────────────────────────

    @GetMapping("/{workflowId}/transitions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<WorkflowTransition>> getTransitions(@PathVariable String workflowId,
                                                                   @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.getTransitions(workflowId, user));
    }

    @PostMapping("/transitions")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowTransition> createTransition(@RequestBody Map<String, Object> body,
                                                               @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.createTransition(body, user));
    }

    @DeleteMapping("/transitions/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Void> deleteTransition(@PathVariable String id, @AuthenticationPrincipal User user) {
        workflowService.deleteTransition(id, user);
        return ResponseEntity.noContent().build();
    }
}
