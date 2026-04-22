package com.workflow.service;

import com.workflow.model.Procedure;
import com.workflow.repository.ProcedureRepository;
import com.workflow.repository.UserRepository;
import com.workflow.repository.WorkflowRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final ProcedureRepository procedureRepo;
    private final WorkflowRepository workflowRepo;
    private final UserRepository userRepo;

    public Map<String, Object> getDashboardStats() {
        List<Procedure> all = procedureRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc();

        long total = all.size();
        long pending = all.stream().filter(p -> p.getStatus() == Procedure.Status.PENDING).count();
        long inProgress = all.stream().filter(p -> p.getStatus() == Procedure.Status.IN_PROGRESS).count();
        long completed = all.stream().filter(p -> p.getStatus() == Procedure.Status.COMPLETED).count();
        long rejected = all.stream().filter(p -> p.getStatus() == Procedure.Status.REJECTED).count();
        long workflows = workflowRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc().size();
        long users = userRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc().size();

        Map<String, Long> byStatus = Map.of(
                "PENDING", pending,
                "IN_PROGRESS", inProgress,
                "COMPLETED", completed,
                "REJECTED", rejected
        );

        Map<String, Long> byWorkflow = all.stream()
                .collect(Collectors.groupingBy(
                        p -> p.getWorkflowId() != null ? p.getWorkflowId() : "unknown",
                        Collectors.counting()
                ));

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalProcedures", total);
        stats.put("totalWorkflows", workflows);
        stats.put("totalUsers", users);
        stats.put("byStatus", byStatus);
        stats.put("byWorkflow", byWorkflow);
        return stats;
    }

    public List<Map<String, Object>> getProceduresByWorkflow() {
        return workflowRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream().map(wf -> {
            long count = procedureRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                    .filter(p -> wf.getId().equals(p.getWorkflowId())).count();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("workflowId", wf.getId());
            m.put("workflowName", wf.getName());
            m.put("total", count);
            return m;
        }).toList();
    }
}
