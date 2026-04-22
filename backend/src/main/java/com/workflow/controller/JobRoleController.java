package com.workflow.controller;

import com.workflow.model.JobRole;
import com.workflow.model.User;
import com.workflow.service.JobRoleService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/job-roles")
@RequiredArgsConstructor
public class JobRoleController {

    private final JobRoleService jobRoleService;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<List<JobRole>> findAll(@RequestParam(required = false) String departmentId,
                                                 @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(jobRoleService.findAll(departmentId, user));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<JobRole> create(@RequestBody Map<String, Object> body,
                                          @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(jobRoleService.create(body, user));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<JobRole> update(@PathVariable String id,
                                          @RequestBody Map<String, Object> body,
                                          @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(jobRoleService.update(id, body, user));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPERADMIN')")
    public ResponseEntity<Void> remove(@PathVariable String id,
                                       @AuthenticationPrincipal User user) {
        jobRoleService.remove(id, user);
        return ResponseEntity.noContent().build();
    }
}
