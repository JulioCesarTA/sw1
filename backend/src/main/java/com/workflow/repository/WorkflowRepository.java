package com.workflow.repository;

import com.workflow.model.Workflow;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface WorkflowRepository extends MongoRepository<Workflow, String> {
    List<Workflow> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    List<Workflow> findByCompanyIdAndDeletedAtIsNullOrderByCreatedAtDesc(String companyId);
    Optional<Workflow> findByIdAndDeletedAtIsNull(String id);
}
