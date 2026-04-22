package com.workflow.repository;

import com.workflow.model.User;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface UserRepository extends MongoRepository<User, String> {
    Optional<User> findByEmailAndDeletedAtIsNull(String email);
    Optional<User> findByIdAndDeletedAtIsNull(String id);
    boolean existsByEmail(String email);
    java.util.List<User> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    java.util.List<User> findByCompanyIdAndDeletedAtIsNullOrderByCreatedAtDesc(String companyId);
    java.util.List<User> findByRoleAndIsActiveTrue(User.Role role);
    java.util.List<User> findByDepartmentIdAndIsActiveTrue(String departmentId);
}
