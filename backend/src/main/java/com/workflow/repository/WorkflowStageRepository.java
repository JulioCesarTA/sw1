package com.workflow.repository;

import com.workflow.model.WorkflowStage;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface WorkflowStageRepository extends MongoRepository<WorkflowStage, String> {
    List<WorkflowStage> findByWorkflowIdAndDeletedAtIsNullOrderByOrderAsc(String workflowId);
    Optional<WorkflowStage> findByIdAndDeletedAtIsNull(String id);
}
