package com.workflow.service;

import com.workflow.model.Department;
import com.workflow.model.JobRole;
import com.workflow.model.User;
import com.workflow.repository.DepartmentRepository;
import com.workflow.repository.JobRoleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class JobRoleService {

    private final JobRoleRepository jobRoleRepository;
    private final DepartmentRepository departmentRepository;

    public List<JobRole> findAll(String departmentId, User actor) {
        if (departmentId != null && !departmentId.isBlank()) {
          Department department = departmentRepository.findByIdAndDeletedAtIsNull(departmentId)
                  .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Departamento no encontrado"));
          validateCompanyScope(actor, department.getCompanyId());
          return jobRoleRepository.findByDepartmentIdAndDeletedAtIsNullOrderByNameAsc(departmentId);
        }
        if (actor.getRole() == User.Role.SUPERADMIN) {
            return jobRoleRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        }
        return jobRoleRepository.findByCompanyIdAndDeletedAtIsNullOrderByNameAsc(actor.getCompanyId());
    }

    public JobRole findOne(String id) {
        return jobRoleRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rol no encontrado"));
    }

    public JobRole create(Map<String, Object> body, User actor) {
        String departmentId = (String) body.get("departmentId");
        Department department = departmentRepository.findByIdAndDeletedAtIsNull(departmentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Departamento no encontrado"));
        validateCompanyScope(actor, department.getCompanyId());

        JobRole jobRole = new JobRole();
        jobRole.setCompanyId(department.getCompanyId());
        jobRole.setDepartmentId(department.getId());
        jobRole.setName((String) body.get("name"));
        jobRole.setDescription((String) body.get("description"));
        jobRole.setActive(Boolean.TRUE.equals(body.getOrDefault("isActive", true)));
        return jobRoleRepository.save(jobRole);
    }

    public JobRole update(String id, Map<String, Object> body, User actor) {
        JobRole jobRole = findOne(id);
        validateCompanyScope(actor, jobRole.getCompanyId());
        if (body.containsKey("departmentId")) {
            String departmentId = (String) body.get("departmentId");
            Department department = departmentRepository.findByIdAndDeletedAtIsNull(departmentId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Departamento no encontrado"));
            validateCompanyScope(actor, department.getCompanyId());
            jobRole.setDepartmentId(department.getId());
            jobRole.setCompanyId(department.getCompanyId());
        }
        if (body.containsKey("name")) jobRole.setName((String) body.get("name"));
        if (body.containsKey("description")) jobRole.setDescription((String) body.get("description"));
        if (body.containsKey("isActive")) jobRole.setActive(Boolean.TRUE.equals(body.get("isActive")));
        return jobRoleRepository.save(jobRole);
    }

    public void remove(String id, User actor) {
        JobRole jobRole = findOne(id);
        validateCompanyScope(actor, jobRole.getCompanyId());
        jobRole.setDeletedAt(Instant.now());
        jobRole.setActive(false);
        jobRoleRepository.save(jobRole);
    }

    private void validateCompanyScope(User actor, String companyId) {
        if (actor.getRole() == User.Role.SUPERADMIN) return;
        if (actor.getCompanyId() == null || !actor.getCompanyId().equals(companyId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes acceso a esta empresa");
        }
    }
}
