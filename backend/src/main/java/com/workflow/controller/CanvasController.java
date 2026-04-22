package com.workflow.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.Map;

@Controller
@RequiredArgsConstructor
public class CanvasController {

    private final SimpMessagingTemplate broker;

    @MessageMapping("/canvas.move")
    public void stageMove(@Payload Map<String, Object> msg, Principal principal) {
        String workflowId = (String) msg.get("workflowId");
        if (workflowId == null) return;
        String userId = principal != null ? principal.getName() : "anon";
        msg.put("userId", userId);
        broker.convertAndSend("/topic/canvas/" + workflowId, msg);
    }
}
