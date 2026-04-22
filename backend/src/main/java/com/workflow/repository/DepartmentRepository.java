package com.workflow.repository;

import com.workflow.model.Department;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface DepartmentRepository extends MongoRepository<Department, String> {
    List<Department> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    List<Department> findByCompanyIdAndDeletedAtIsNullOrderByNameAsc(String companyId);
    Optional<Department> findByIdAndDeletedAtIsNull(String id);
}
