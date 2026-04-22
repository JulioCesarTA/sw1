package com.workflow.repository;

import com.workflow.model.FormDefinition;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface FormDefinitionRepository extends MongoRepository<FormDefinition, String> {
    Optional<FormDefinition> findByStageId(String stageId);
}
