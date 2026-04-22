package com.workflow.service;

import com.workflow.model.Company;
import com.workflow.model.Department;
import com.workflow.model.User;
import com.workflow.repository.CompanyRepository;
import com.workflow.repository.DepartmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DepartmentService {

    private final DepartmentRepository departmentRepo;
    private final CompanyRepository companyRepo;

    public List<Department> findAll(String companyId, User actor) {
        if (actor.getRole() != User.Role.SUPERADMIN) {
            companyId = actor.getCompanyId();
        }
        if (companyId != null && !companyId.isBlank()) {
            return departmentRepo.findByCompanyIdAndDeletedAtIsNullOrderByNameAsc(companyId);
        }
        return departmentRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    }

    public Department findOne(String id) {
        return departmentRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Departamento no encontrado"));
    }

    public Department create(Map<String, Object> body) {
        String companyId = (String) body.get("companyId");
        Company company = companyRepo.findByIdAndDeletedAtIsNull(companyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Empresa no encontrada"));
        Department department = new Department();
        department.setCompanyId(company.getId());
        department.setName((String) body.get("name"));
        department.setDescription((String) body.get("description"));
        department.setActive(Boolean.TRUE.equals(body.getOrDefault("isActive", true)));
        return departmentRepo.save(department);
    }

    public Department create(Map<String, Object> body, User actor) {
        if (actor.getRole() != User.Role.SUPERADMIN) {
            body.put("companyId", actor.getCompanyId());
        }
        return create(body);
    }

    public Department update(String id, Map<String, Object> body) {
        Department department = findOne(id);
        if (body.containsKey("companyId")) {
            String companyId = (String) body.get("companyId");
            companyRepo.findByIdAndDeletedAtIsNull(companyId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Empresa no encontrada"));
            department.setCompanyId(companyId);
        }
        if (body.containsKey("name")) department.setName((String) body.get("name"));
        if (body.containsKey("description")) department.setDescription((String) body.get("description"));
        if (body.containsKey("isActive")) department.setActive(Boolean.TRUE.equals(body.get("isActive")));
        return departmentRepo.save(department);
    }

    public Department update(String id, Map<String, Object> body, User actor) {
        Department department = findOne(id);
        validateCompanyScope(actor, department.getCompanyId());
        if (actor.getRole() != User.Role.SUPERADMIN) {
            body.put("companyId", actor.getCompanyId());
        }
        return update(id, body);
    }

    public void remove(String id) {
        Department department = findOne(id);
        department.setDeletedAt(Instant.now());
        department.setActive(false);
        departmentRepo.save(department);
    }

    public void remove(String id, User actor) {
        Department department = findOne(id);
        validateCompanyScope(actor, department.getCompanyId());
        remove(id);
    }

    private void validateCompanyScope(User actor, String companyId) {
        if (actor.getRole() == User.Role.SUPERADMIN) {
            return;
        }
        if (actor.getCompanyId() == null || !actor.getCompanyId().equals(companyId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes acceso a esta empresa");
        }
    }
}
