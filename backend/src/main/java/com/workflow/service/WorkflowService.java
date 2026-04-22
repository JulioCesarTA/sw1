package com.workflow.service;

import com.workflow.model.FormDefinition;
import com.workflow.model.Company;
import com.workflow.model.Department;
import com.workflow.model.User;
import com.workflow.model.Workflow;
import com.workflow.model.WorkflowStage;
import com.workflow.model.WorkflowTransition;
import com.workflow.repository.CompanyRepository;
import com.workflow.repository.DepartmentRepository;
import com.workflow.repository.FormDefinitionRepository;
import com.workflow.repository.WorkflowRepository;
import com.workflow.repository.WorkflowStageRepository;
import com.workflow.repository.WorkflowTransitionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class WorkflowService {

    private final WorkflowRepository workflowRepo;
    private final WorkflowStageRepository stageRepo;
    private final WorkflowTransitionRepository transitionRepo;
    private final FormDefinitionRepository formRepo;
    private final CompanyRepository companyRepo;
    private final DepartmentRepository departmentRepo;

    public List<Map<String, Object>> findAll(User actor) {
        List<Workflow> workflows;
        if (actor.getRole() == User.Role.SUPERADMIN) {
            workflows = workflowRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        } else if (actor.getCompanyId() != null && !actor.getCompanyId().isBlank()) {
            workflows = workflowRepo.findByCompanyIdAndDeletedAtIsNullOrderByCreatedAtDesc(actor.getCompanyId());
        } else {
            workflows = List.of();
        }
        return workflows.stream().map(this::enrichWorkflow).toList();
    }

    public List<Map<String, Object>> findAll() {
        return workflowRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc()
                .stream()
                .map(this::enrichWorkflow)
                .toList();
    }

    public Map<String, Object> findOne(String id, User actor) {
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        validateWorkflowScope(actor, workflow);
        return enrichWorkflowFull(workflow);
    }

    public Map<String, Object> findOne(String id) {
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        return enrichWorkflowFull(workflow);
    }

    public Workflow create(Map<String, Object> body, User actor) {
        if (actor.getRole() != User.Role.SUPERADMIN) {
            body.put("companyId", actor.getCompanyId());
        }
        return create(body);
    }

    public Workflow create(Map<String, Object> body) {
        Workflow workflow = new Workflow();
        workflow.setName((String) body.get("name"));
        workflow.setDescription((String) body.get("description"));
        workflow.setCompanyId((String) body.get("companyId"));
        workflow.setActive(Boolean.TRUE.equals(body.getOrDefault("isActive", true)));
        return workflowRepo.save(workflow);
    }

    public Workflow update(String id, Map<String, Object> body, User actor) {
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        validateWorkflowScope(actor, workflow);
        if (actor.getRole() != User.Role.SUPERADMIN) {
            body.put("companyId", actor.getCompanyId());
        }
        return update(id, body);
    }

    public Workflow update(String id, Map<String, Object> body) {
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        if (body.containsKey("name")) workflow.setName((String) body.get("name"));
        if (body.containsKey("description")) workflow.setDescription((String) body.get("description"));
        if (body.containsKey("companyId")) workflow.setCompanyId((String) body.get("companyId"));
        if (body.containsKey("isActive")) workflow.setActive(Boolean.TRUE.equals(body.get("isActive")));
        return workflowRepo.save(workflow);
    }

    public void remove(String id, User actor) {
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        validateWorkflowScope(actor, workflow);
        remove(id);
    }

    public void remove(String id) {
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        workflow.setDeletedAt(Instant.now());
        workflow.setActive(false);
        workflowRepo.save(workflow);
    }

    public WorkflowStage createStage(Map<String, Object> body) {
        WorkflowStage stage = new WorkflowStage();
        applyStageFields(stage, body);
        return stageRepo.save(stage);
    }

    public WorkflowStage createStage(Map<String, Object> body, User actor) {
        validateWorkflowAccess((String) body.get("workflowId"), actor);
        return createStage(body);
    }

    public List<WorkflowStage> findStagesByWorkflow(String workflowId) {
        return stageRepo.findByWorkflowIdAndDeletedAtIsNullOrderByOrderAsc(workflowId);
    }

    public List<WorkflowStage> findStagesByWorkflow(String workflowId, User actor) {
        validateWorkflowAccess(workflowId, actor);
        return findStagesByWorkflow(workflowId);
    }

    public WorkflowStage findStage(String id) {
        return stageRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Etapa no encontrada"));
    }

    public WorkflowStage findStage(String id, User actor) {
        WorkflowStage stage = findStage(id);
        validateWorkflowAccess(stage.getWorkflowId(), actor);
        return stage;
    }

    public WorkflowStage updateStage(String id, Map<String, Object> body) {
        WorkflowStage stage = findStage(id);
        applyStageFields(stage, body);
        return stageRepo.save(stage);
    }

    public WorkflowStage updateStage(String id, Map<String, Object> body, User actor) {
        WorkflowStage stage = findStage(id, actor);
        if (body.containsKey("workflowId")) {
            validateWorkflowAccess((String) body.get("workflowId"), actor);
        }
        applyStageFields(stage, body);
        return stageRepo.save(stage);
    }

    public void deleteStage(String id) {
        WorkflowStage stage = findStage(id);
        stage.setDeletedAt(Instant.now());
        stageRepo.save(stage);
        transitionRepo.deleteByFromStageIdOrToStageId(id, id);
    }

    public void deleteStage(String id, User actor) {
        findStage(id, actor);
        deleteStage(id);
    }

    public WorkflowTransition createTransition(Map<String, Object> body) {
        WorkflowTransition transition = new WorkflowTransition();
        applyTransitionFields(transition, body);
        return transitionRepo.save(transition);
    }

    public WorkflowTransition createTransition(Map<String, Object> body, User actor) {
        validateWorkflowAccess((String) body.get("workflowId"), actor);
        return createTransition(body);
    }

    public WorkflowTransition findTransition(String id) {
        return transitionRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transicion no encontrada"));
    }

    public WorkflowTransition findTransition(String id, User actor) {
        WorkflowTransition transition = findTransition(id);
        validateWorkflowAccess(transition.getWorkflowId(), actor);
        return transition;
    }

    public WorkflowTransition updateTransition(String id, Map<String, Object> body) {
        WorkflowTransition transition = findTransition(id);
        applyTransitionFields(transition, body);
        return transitionRepo.save(transition);
    }

    public WorkflowTransition updateTransition(String id, Map<String, Object> body, User actor) {
        WorkflowTransition transition = findTransition(id, actor);
        if (body.containsKey("workflowId")) {
            validateWorkflowAccess((String) body.get("workflowId"), actor);
        }
        applyTransitionFields(transition, body);
        return transitionRepo.save(transition);
    }

    public void deleteTransition(String id) {
        findTransition(id);
        transitionRepo.deleteById(id);
    }

    public void deleteTransition(String id, User actor) {
        findTransition(id, actor);
        deleteTransition(id);
    }

    public List<WorkflowTransition> getTransitions(String workflowId) {
        return transitionRepo.findByWorkflowIdOrderByCreatedAtAsc(workflowId);
    }

    public List<WorkflowTransition> getTransitions(String workflowId, User actor) {
        validateWorkflowAccess(workflowId, actor);
        return getTransitions(workflowId);
    }

    private void applyStageFields(WorkflowStage stage, Map<String, Object> body) {
        if (body.containsKey("workflowId")) stage.setWorkflowId((String) body.get("workflowId"));
        if (body.containsKey("name")) stage.setName((String) body.get("name"));
        if (body.containsKey("description")) stage.setDescription((String) body.get("description"));
        if (body.containsKey("order") && body.get("order") != null) {
            stage.setOrder(((Number) body.get("order")).intValue());
        }
        if (body.containsKey("responsibleRole")) {
            Object responsibleRole = body.get("responsibleRole");
            if (responsibleRole == null || responsibleRole.toString().isBlank()) {
                stage.setResponsibleRole(null);
            } else {
                stage.setResponsibleRole(com.workflow.model.User.Role.valueOf(responsibleRole.toString().toUpperCase()));
            }
        }
        if (body.containsKey("responsibleDepartmentId")) stage.setResponsibleDepartmentId((String) body.get("responsibleDepartmentId"));
        if (body.containsKey("flowType") && body.get("flowType") != null) {
            stage.setFlowType(WorkflowStage.FlowType.valueOf(((String) body.get("flowType")).toUpperCase()));
        }
        if (body.containsKey("requiresApproval")) stage.setRequiresApproval(Boolean.TRUE.equals(body.get("requiresApproval")));
        if (body.containsKey("requiresForm")) stage.setRequiresForm(Boolean.TRUE.equals(body.get("requiresForm")));
        if (body.containsKey("requiresFile")) stage.setRequiresFile(Boolean.TRUE.equals(body.get("requiresFile")));
        if (body.containsKey("slaHours") && body.get("slaHours") != null) {
            stage.setSlaHours(((Number) body.get("slaHours")).intValue());
        }
        if (body.containsKey("nodeType")) stage.setNodeType((String) body.get("nodeType"));
        if (body.containsKey("isConditional")) stage.setConditional(Boolean.TRUE.equals(body.get("isConditional")));
        if (body.containsKey("condition")) stage.setCondition((String) body.get("condition"));
        if (body.containsKey("trueLabel")) stage.setTrueLabel((String) body.get("trueLabel"));
        if (body.containsKey("falseLabel")) stage.setFalseLabel((String) body.get("falseLabel"));
        if (body.containsKey("posX") && body.get("posX") != null) {
            stage.setPosX(((Number) body.get("posX")).doubleValue());
        }
        if (body.containsKey("posY") && body.get("posY") != null) {
            stage.setPosY(((Number) body.get("posY")).doubleValue());
        }
        if (body.containsKey("responsibleJobRoleId")) stage.setResponsibleJobRoleId((String) body.get("responsibleJobRoleId"));
    }

    @SuppressWarnings("unchecked")
    private void applyTransitionFields(WorkflowTransition transition, Map<String, Object> body) {
        if (body.containsKey("workflowId")) transition.setWorkflowId((String) body.get("workflowId"));
        if (body.containsKey("fromStageId")) transition.setFromStageId((String) body.get("fromStageId"));
        if (body.containsKey("toStageId")) transition.setToStageId((String) body.get("toStageId"));
        if (body.containsKey("name")) transition.setName((String) body.getOrDefault("name", ""));
        if (body.containsKey("condition")) transition.setCondition((String) body.get("condition"));
        if (body.containsKey("forwardConfig")) {
            transition.setForwardConfig((Map<String, Object>) body.get("forwardConfig"));
        }
        if (body.containsKey("isActive")) transition.setActive(Boolean.TRUE.equals(body.get("isActive")));
    }

    private Map<String, Object> enrichWorkflow(Workflow workflow) {
        List<WorkflowStage> stages = stageRepo.findByWorkflowIdAndDeletedAtIsNullOrderByOrderAsc(workflow.getId());
        Company company = workflow.getCompanyId() != null ? companyRepo.findByIdAndDeletedAtIsNull(workflow.getCompanyId()).orElse(null) : null;
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", workflow.getId());
        map.put("name", workflow.getName());
        map.put("description", workflow.getDescription());
        map.put("companyId", workflow.getCompanyId());
        map.put("companyName", company != null ? company.getName() : null);
        map.put("isActive", workflow.isActive());
        map.put("createdAt", workflow.getCreatedAt());
        map.put("stages", stages);
        map.put("_count", Map.of("procedures", 0, "stages", stages.size()));
        return map;
    }

    private Map<String, Object> enrichWorkflowFull(Workflow workflow) {
        List<WorkflowStage> stages = stageRepo.findByWorkflowIdAndDeletedAtIsNullOrderByOrderAsc(workflow.getId());
        List<WorkflowTransition> transitions = transitionRepo.findByWorkflowIdOrderByCreatedAtAsc(workflow.getId());
        Company company = workflow.getCompanyId() != null ? companyRepo.findByIdAndDeletedAtIsNull(workflow.getCompanyId()).orElse(null) : null;

        List<Map<String, Object>> stagesMapped = stages.stream().map(stage -> {
            Department department = stage.getResponsibleDepartmentId() != null
                    ? departmentRepo.findByIdAndDeletedAtIsNull(stage.getResponsibleDepartmentId()).orElse(null)
                    : null;
            Map<String, Object> mapped = new LinkedHashMap<>();
            mapped.put("id", stage.getId());
            mapped.put("workflowId", stage.getWorkflowId());
            mapped.put("name", stage.getName());
            mapped.put("description", stage.getDescription());
            mapped.put("order", stage.getOrder());
            mapped.put("responsibleRole", stage.getResponsibleRole());
            mapped.put("responsibleDepartmentId", stage.getResponsibleDepartmentId());
            mapped.put("responsibleDepartmentName", department != null ? department.getName() : null);
            mapped.put("flowType", stage.getFlowType());
            mapped.put("requiresApproval", stage.isRequiresApproval());
            mapped.put("requiresForm", stage.isRequiresForm());
            mapped.put("requiresFile", stage.isRequiresFile());
            mapped.put("slaHours", stage.getSlaHours());
            mapped.put("nodeType", stage.getNodeType());
            mapped.put("isConditional", stage.isConditional());
            mapped.put("condition", stage.getCondition());
            mapped.put("trueLabel", stage.getTrueLabel());
            mapped.put("falseLabel", stage.getFalseLabel());
            mapped.put("posX", stage.getPosX());
            mapped.put("posY", stage.getPosY());
            mapped.put("responsibleJobRoleId", stage.getResponsibleJobRoleId());

            FormDefinition formDefinition = formRepo.findByStageId(stage.getId()).orElse(null);
            if (formDefinition != null) {
                mapped.put("formDefinition", formDefinition);
            }
            return mapped;
        }).toList();

        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", workflow.getId());
        map.put("name", workflow.getName());
        map.put("description", workflow.getDescription());
        map.put("companyId", workflow.getCompanyId());
        map.put("companyName", company != null ? company.getName() : null);
        map.put("isActive", workflow.isActive());
        map.put("createdAt", workflow.getCreatedAt());
        map.put("stages", stagesMapped);
        map.put("transitions", transitions);
        map.put("_count", Map.of("procedures", 0, "stages", stages.size()));
        return map;
    }

    private void validateWorkflowScope(User actor, Workflow workflow) {
        if (actor.getRole() == User.Role.SUPERADMIN) {
            return;
        }
        if (actor.getCompanyId() == null || !actor.getCompanyId().equals(workflow.getCompanyId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes acceso a este workflow");
        }
    }

    private void validateWorkflowAccess(String workflowId, User actor) {
        if (workflowId == null || workflowId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "workflowId es obligatorio");
        }
        Workflow workflow = workflowRepo.findByIdAndDeletedAtIsNull(workflowId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow no encontrado"));
        validateWorkflowScope(actor, workflow);
    }
}
