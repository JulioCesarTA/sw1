package com.workflow.service;

import com.workflow.model.User;
import com.workflow.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;

    public List<User> findAll(User actor) {
        if (actor.getRole() == User.Role.SUPERADMIN) {
            return userRepo.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        }
        if (actor.getCompanyId() == null || actor.getCompanyId().isBlank()) {
            return List.of();
        }
        return userRepo.findByCompanyIdAndDeletedAtIsNullOrderByCreatedAtDesc(actor.getCompanyId());
    }

    public User findOne(String id) {
        return userRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
    }

    public User create(Map<String, Object> body, User actor) {
        if (actor.getRole() != User.Role.SUPERADMIN) {
            body.put("companyId", actor.getCompanyId());
            String requestedRole = ((String) body.getOrDefault("role", "ATENCION_CLIENTE")).toUpperCase();
            if (requestedRole.equals(User.Role.SUPERADMIN.name()) || requestedRole.equals(User.Role.ADMIN.name())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes crear usuarios admin o superadmin");
            }
        }
        return createInternal(body);
    }

    public User update(String id, Map<String, Object> body, User actor) {
        User user = findOne(id);
        validateCompanyScope(actor, user);
        if (actor.getRole() != User.Role.SUPERADMIN) {
            body.put("companyId", actor.getCompanyId());
            if (body.containsKey("role")) {
                String requestedRole = ((String) body.get("role")).toUpperCase();
                if (User.Role.SUPERADMIN.name().equals(requestedRole) || User.Role.ADMIN.name().equals(requestedRole)) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes asignar admin o superadmin");
                }
            }
        }
        return updateInternal(user, body);
    }

    public void remove(String id, User actor) {
        User user = findOne(id);
        validateCompanyScope(actor, user);
        if (user.getRole() == User.Role.SUPERADMIN && actor.getRole() != User.Role.SUPERADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes eliminar superadmins");
        }
        user.setDeletedAt(Instant.now());
        user.setActive(false);
        userRepo.save(user);
    }

    private User createInternal(Map<String, Object> body) {
        String email = (String) body.get("email");
        if (userRepo.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El email ya esta registrado");
        }
        User user = new User();
        user.setName((String) body.get("name"));
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode((String) body.get("password")));
        user.setRole(User.Role.valueOf(((String) body.getOrDefault("role", "ATENCION_CLIENTE")).toUpperCase()));
        user.setCompanyId((String) body.get("companyId"));
        user.setDepartmentId((String) body.get("departmentId"));
        user.setJobTitle((String) body.get("jobTitle"));
        user.setActive(Boolean.TRUE.equals(body.getOrDefault("isActive", true)));
        return userRepo.save(user);
    }

    private User updateInternal(User user, Map<String, Object> body) {
        if (body.containsKey("name")) user.setName((String) body.get("name"));
        if (body.containsKey("email")) user.setEmail((String) body.get("email"));
        if (body.containsKey("role")) user.setRole(User.Role.valueOf(((String) body.get("role")).toUpperCase()));
        if (body.containsKey("companyId")) user.setCompanyId((String) body.get("companyId"));
        if (body.containsKey("departmentId")) user.setDepartmentId((String) body.get("departmentId"));
        if (body.containsKey("jobTitle")) user.setJobTitle((String) body.get("jobTitle"));
        if (body.containsKey("isActive")) user.setActive(Boolean.TRUE.equals(body.get("isActive")));
        if (body.containsKey("password")) user.setPassword(passwordEncoder.encode((String) body.get("password")));
        return userRepo.save(user);
    }

    private void validateCompanyScope(User actor, User target) {
        if (actor.getRole() == User.Role.SUPERADMIN) {
            return;
        }
        if (actor.getCompanyId() == null || !actor.getCompanyId().equals(target.getCompanyId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes acceso a este usuario");
        }
    }
}
