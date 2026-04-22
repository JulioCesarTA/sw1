package com.workflow.controller;

import com.workflow.model.WorkflowStage;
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
@RequestMapping("/workflow-stages")
@RequiredArgsConstructor
public class WorkflowStagesController {

    private final WorkflowService workflowService;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowStage> create(@RequestBody Map<String, Object> body,
                                                @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.createStage(body, user));
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<WorkflowStage>> findByWorkflow(@RequestParam String workflowId,
                                                              @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.findStagesByWorkflow(workflowId, user));
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<WorkflowStage> findOne(@PathVariable String id,
                                                 @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.findStage(id, user));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowStage> update(@PathVariable String id, @RequestBody Map<String, Object> body,
                                                @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.updateStage(id, body, user));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Void> remove(@PathVariable String id, @AuthenticationPrincipal User user) {
        workflowService.deleteStage(id, user);
        return ResponseEntity.noContent().build();
    }
}
