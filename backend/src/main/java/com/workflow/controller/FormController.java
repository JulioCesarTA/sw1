package com.workflow.controller;

import com.workflow.model.FormDefinition;
import com.workflow.service.FormService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/forms")
@RequiredArgsConstructor
public class FormController {

    private final FormService formService;

    @GetMapping("/stage/{stageId}")
    public ResponseEntity<FormDefinition> findByStage(@PathVariable String stageId) {
        return formService.findByStageId(stageId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<FormDefinition> upsert(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(formService.upsert(body));
    }

    @DeleteMapping("/stage/{stageId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteByStage(@PathVariable String stageId) {
        formService.deleteByStageId(stageId);
        return ResponseEntity.noContent().build();
    }
}
