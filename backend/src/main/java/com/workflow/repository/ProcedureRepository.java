package com.workflow.repository;

import com.workflow.model.Procedure;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface ProcedureRepository extends MongoRepository<Procedure, String> {
    Optional<Procedure> findByIdAndDeletedAtIsNull(String id);
    Optional<Procedure> findByCode(String code);
    List<Procedure> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    List<Procedure> findByAssignedUserIdOrRequestedByIdAndDeletedAtIsNull(String assignedUserId, String requestedById);
    List<Procedure> findByWorkflowIdAndDeletedAtIsNull(String workflowId);
    List<Procedure> findByParentProcedureIdAndDeletedAtIsNull(String parentProcedureId);
}
