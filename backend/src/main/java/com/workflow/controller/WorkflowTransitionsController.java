package com.workflow.controller;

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
@RequestMapping("/workflow-transitions")
@RequiredArgsConstructor
public class WorkflowTransitionsController {

    private final WorkflowService workflowService;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowTransition> create(@RequestBody Map<String, Object> body,
                                                     @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.createTransition(body, user));
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<WorkflowTransition>> findByWorkflow(@RequestParam String workflowId,
                                                                   @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.getTransitions(workflowId, user));
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<WorkflowTransition> findOne(@PathVariable String id,
                                                      @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.findTransition(id, user));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<WorkflowTransition> update(@PathVariable String id, @RequestBody Map<String, Object> body,
                                                     @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(workflowService.updateTransition(id, body, user));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Void> remove(@PathVariable String id, @AuthenticationPrincipal User user) {
        workflowService.deleteTransition(id, user);
        return ResponseEntity.noContent().build();
    }
}
