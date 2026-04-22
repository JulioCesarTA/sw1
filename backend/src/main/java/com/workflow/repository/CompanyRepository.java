package com.workflow.repository;

import com.workflow.model.Company;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface CompanyRepository extends MongoRepository<Company, String> {
    List<Company> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    Optional<Company> findByIdAndDeletedAtIsNull(String id);
    boolean existsByName(String name);
}
