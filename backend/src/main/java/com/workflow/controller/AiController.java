package com.workflow.controller;

import com.workflow.service.AiService;
import com.workflow.model.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.util.Map;

@RestController
@RequestMapping("/ai")
@RequiredArgsConstructor
public class AiController {

    private final AiService aiService;

    @PostMapping("/diagram-command")
    public ResponseEntity<Map<String, Object>> diagramCommand(@RequestBody Map<String, Object> body,
                                                              @AuthenticationPrincipal User user) {
        validateAiAccess(user);
        return ResponseEntity.ok(aiService.processDiagramCommand(body));
    }

    @PostMapping("/bottleneck-analysis")
    public ResponseEntity<Map<String, Object>> bottleneckAnalysis(@RequestBody Map<String, Object> body,
                                                                  @AuthenticationPrincipal User user) {
        validateAiAccess(user);
        return ResponseEntity.ok(aiService.analyzeBottlenecks(body));
    }

    private void validateAiAccess(User user) {
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario no autenticado");
        }
        if (user.getRole() != User.Role.ADMIN && user.getRole() != User.Role.SUPERADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permisos para usar la IA");
        }
    }
}
