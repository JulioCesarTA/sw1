package com.workflow.repository;

import com.workflow.model.JobRole;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface JobRoleRepository extends MongoRepository<JobRole, String> {
    List<JobRole> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    List<JobRole> findByCompanyIdAndDeletedAtIsNullOrderByNameAsc(String companyId);
    List<JobRole> findByDepartmentIdAndDeletedAtIsNullOrderByNameAsc(String departmentId);
    Optional<JobRole> findByIdAndDeletedAtIsNull(String id);
}
