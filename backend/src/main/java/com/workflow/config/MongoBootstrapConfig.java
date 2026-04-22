package com.workflow.config;

import com.workflow.model.FormDefinition;
import com.workflow.model.Company;
import com.workflow.model.Department;
import com.workflow.model.JobRole;
import com.workflow.model.Notification;
import com.workflow.model.Procedure;
import com.workflow.model.ProcedureHistory;
import com.workflow.model.User;
import com.workflow.model.Workflow;
import com.workflow.model.WorkflowStage;
import com.workflow.model.WorkflowTransition;
import com.workflow.repository.UserRepository;
import com.workflow.repository.CompanyRepository;
import com.workflow.repository.DepartmentRepository;
import com.workflow.repository.JobRoleRepository;
import com.workflow.repository.ProcedureHistoryRepository;
import com.workflow.repository.ProcedureRepository;
import com.workflow.repository.WorkflowRepository;
import com.workflow.repository.WorkflowStageRepository;
import com.workflow.repository.WorkflowTransitionRepository;
import lombok.extern.slf4j.Slf4j;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Map;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Configuration
@RequiredArgsConstructor
@Slf4j
public class MongoBootstrapConfig {

    private final MongoTemplate mongoTemplate;
    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final DepartmentRepository departmentRepository;
    private final JobRoleRepository jobRoleRepository;
    private final ProcedureRepository procedureRepository;
    private final ProcedureHistoryRepository procedureHistoryRepository;
    private final WorkflowRepository workflowRepository;
    private final WorkflowStageRepository workflowStageRepository;
    private final WorkflowTransitionRepository workflowTransitionRepository;
    private final PasswordEncoder passwordEncoder;

    @Bean
    CommandLineRunner bootstrapMongo() {
        return args -> {
            ensureCollections();
            ensureSeedData();
        };
    }

    private void ensureCollections() {
        List<Class<?>> documents = List.of(
                User.class,
                Company.class,
                Department.class,
                JobRole.class,
                Workflow.class,
                WorkflowStage.class,
                WorkflowTransition.class,
                Procedure.class,
                ProcedureHistory.class,
                Notification.class,
                FormDefinition.class
        );

        for (Class<?> document : documents) {
            if (!mongoTemplate.collectionExists(document)) {
                mongoTemplate.createCollection(document);
            }
        }
    }

    private void ensureSeedData() {
        Company saguapac = companyRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                .filter(company -> "saguapac".equalsIgnoreCase(company.getName()))
                .findFirst()
                .orElseGet(() -> {
                    Company company = new Company();
                    company.setName("Saguapac");
                    company.setDescription("Empresa bootstrap para administracion multiempresa");
                    company.setActive(true);
                    return companyRepository.save(company);
                });

        User julio = userRepository.findByEmailAndDeletedAtIsNull("julio@gmail.com")
                .orElseGet(User::new);
        julio.setName("Julio");
        julio.setEmail("julio@gmail.com");
        julio.setPassword(passwordEncoder.encode("julioavila"));
        julio.setRole(User.Role.SUPERADMIN);
        julio.setCompanyId(null);
        julio.setDepartmentId(null);
        julio.setActive(true);
        julio.setDeletedAt(null);
        userRepository.save(julio);

        User juan = userRepository.findByEmailAndDeletedAtIsNull("juan@gmail.com")
                .orElseGet(User::new);
        juan.setName("Juan");
        juan.setEmail("juan@gmail.com");
        juan.setPassword(passwordEncoder.encode("julioavila"));
        juan.setRole(User.Role.ADMIN);
        juan.setCompanyId(saguapac.getId());
        juan.setDepartmentId(null);
        juan.setActive(true);
        juan.setDeletedAt(null);
        userRepository.save(juan);

        Department atencion = ensureDepartment(saguapac.getId(), "Atencion al Cliente");
        Department legal = ensureDepartment(saguapac.getId(), "Departamento Legal");
        Department logistico = ensureDepartment(saguapac.getId(), "Departamento Logistico");
        Department tecnico = ensureDepartment(saguapac.getId(), "Departamento Tecnico");

        ensureJobRole(saguapac.getId(), atencion.getId(), "Recepcionista");
        ensureJobRole(saguapac.getId(), atencion.getId(), "Validador de documentos");
        ensureJobRole(saguapac.getId(), legal.getId(), "Analista legal");
        ensureJobRole(saguapac.getId(), legal.getId(), "Verificador de propiedad");
        ensureJobRole(saguapac.getId(), logistico.getId(), "Encargado de almacen");
        ensureJobRole(saguapac.getId(), logistico.getId(), "Despachador de materiales");
        ensureJobRole(saguapac.getId(), tecnico.getId(), "Inspector tecnico");
        ensureJobRole(saguapac.getId(), tecnico.getId(), "Tecnico instalador");
        ensureJobRole(saguapac.getId(), tecnico.getId(), "Supervisor de instalaciones");
        ensureSampleWorkflow(saguapac, atencion, legal, logistico, tecnico);

        log.info("Bootstrap listo: superadmin={}, admin={}, empresa={}",
                julio.getEmail(), juan.getEmail(), saguapac.getName());
    }

    private Department ensureDepartment(String companyId, String name) {
        Department department = departmentRepository.findByCompanyIdAndDeletedAtIsNullOrderByNameAsc(companyId)
                .stream()
                .filter(item -> name.equalsIgnoreCase(item.getName()))
                .findFirst()
                .orElseGet(Department::new);

        department.setCompanyId(companyId);
        department.setName(name);
        department.setDescription("");
        department.setActive(true);
        department.setDeletedAt(null);
        return departmentRepository.save(department);
    }

    private void ensureJobRole(String companyId, String departmentId, String name) {
        JobRole jobRole = jobRoleRepository.findByDepartmentIdAndDeletedAtIsNullOrderByNameAsc(departmentId)
                .stream()
                .filter(item -> name.equalsIgnoreCase(item.getName()))
                .findFirst()
                .orElseGet(JobRole::new);
        jobRole.setCompanyId(companyId);
        jobRole.setDepartmentId(departmentId);
        jobRole.setName(name);
        jobRole.setDescription("");
        jobRole.setActive(true);
        jobRole.setDeletedAt(null);
        jobRoleRepository.save(jobRole);
    }

    private void ensureSampleWorkflow(Company company,
                                      Department atencion,
                                      Department legal,
                                      Department logistico,
                                      Department tecnico) {
        Workflow workflow = workflowRepository.findByCompanyIdAndDeletedAtIsNullOrderByCreatedAtDesc(company.getId()).stream()
                .filter(item -> "Flujo de prueba - Cuellos de botella".equalsIgnoreCase(item.getName()))
                .findFirst()
                .orElseGet(Workflow::new);

        workflow.setName("Flujo de prueba - Cuellos de botella");
        workflow.setDescription("Workflow bootstrap con tiempos variables para probar analisis de cuellos de botella.");
        workflow.setCompanyId(company.getId());
        workflow.setActive(true);
        workflow.setDeletedAt(null);
        workflow = workflowRepository.save(workflow);

        Map<String, WorkflowStage> existingStages = workflowStageRepository
                .findByWorkflowIdAndDeletedAtIsNullOrderByOrderAsc(workflow.getId())
                .stream()
                .collect(java.util.stream.Collectors.toMap(
                        WorkflowStage::getName,
                        stage -> stage,
                        (left, right) -> left,
                        java.util.LinkedHashMap::new
                ));

        WorkflowStage inicio = ensureStage(workflow.getId(), existingStages, "Inicio", "start", 1, null, 1, 60D, 80D);
        WorkflowStage recepcion = ensureStage(workflow.getId(), existingStages, "Recepcion de solicitud", "process", 2, atencion.getId(), 6, 220D, 80D);
        WorkflowStage validacion = ensureStage(workflow.getId(), existingStages, "Validacion documental", "process", 3, atencion.getId(), 12, 420D, 80D);
        WorkflowStage fork = ensureStage(workflow.getId(), existingStages, "Bifurcacion tecnica", "fork", 4, tecnico.getId(), 1, 620D, 80D);
        WorkflowStage inspeccion = ensureStage(workflow.getId(), existingStages, "Inspeccion tecnica", "process", 5, tecnico.getId(), 18, 760D, 30D);
        WorkflowStage materiales = ensureStage(workflow.getId(), existingStages, "Cotizacion de materiales", "process", 6, logistico.getId(), 14, 760D, 160D);
        WorkflowStage revisionLegal = ensureStage(workflow.getId(), existingStages, "Revision legal central", "process", 7, legal.getId(), 36, 980D, 95D);
        WorkflowStage aprobacion = ensureStage(workflow.getId(), existingStages, "Aprobacion final", "process", 8, tecnico.getId(), 48, 1180D, 95D);
        WorkflowStage instalacion = ensureStage(workflow.getId(), existingStages, "Instalacion en campo", "process", 9, tecnico.getId(), 10, 1380D, 95D);
        WorkflowStage fin = ensureStage(workflow.getId(), existingStages, "Fin", "end", 10, null, 2, 1570D, 95D);

        ensureTransition(workflow.getId(), inicio.getId(), recepcion.getId(), "");
        ensureTransition(workflow.getId(), recepcion.getId(), validacion.getId(), "");
        ensureTransition(workflow.getId(), validacion.getId(), fork.getId(), "");
        ensureTransition(workflow.getId(), fork.getId(), inspeccion.getId(), "Rama tecnica");
        ensureTransition(workflow.getId(), fork.getId(), materiales.getId(), "Rama logistica");
        ensureTransition(workflow.getId(), inspeccion.getId(), revisionLegal.getId(), "");
        ensureTransition(workflow.getId(), materiales.getId(), revisionLegal.getId(), "");
        ensureTransition(workflow.getId(), revisionLegal.getId(), aprobacion.getId(), "");
        ensureTransition(workflow.getId(), aprobacion.getId(), instalacion.getId(), "");
        ensureTransition(workflow.getId(), instalacion.getId(), fin.getId(), "");
        ensureSampleProcedures(workflow, inicio, recepcion, validacion, fork, inspeccion, materiales, revisionLegal, aprobacion, instalacion, fin);
    }

    private WorkflowStage ensureStage(String workflowId,
                                      Map<String, WorkflowStage> existingStages,
                                      String name,
                                      String nodeType,
                                      int order,
                                      String departmentId,
                                      int slaHours,
                                      Double posX,
                                      Double posY) {
        WorkflowStage stage = existingStages.getOrDefault(name, new WorkflowStage());
        stage.setWorkflowId(workflowId);
        stage.setName(name);
        stage.setDescription(name);
        stage.setOrder(order);
        stage.setNodeType(nodeType);
        stage.setResponsibleDepartmentId(departmentId);
        stage.setSlaHours(slaHours);
        stage.setPosX(posX);
        stage.setPosY(posY);
        stage.setDeletedAt(null);
        return workflowStageRepository.save(stage);
    }

    private void ensureTransition(String workflowId, String fromStageId, String toStageId, String name) {
        boolean exists = workflowTransitionRepository.findByWorkflowIdOrderByCreatedAtAsc(workflowId).stream()
                .anyMatch(item -> fromStageId.equals(item.getFromStageId()) && toStageId.equals(item.getToStageId()));
        if (exists) return;

        WorkflowTransition transition = new WorkflowTransition();
        transition.setWorkflowId(workflowId);
        transition.setFromStageId(fromStageId);
        transition.setToStageId(toStageId);
        transition.setName(name);
        transition.setActive(true);
        workflowTransitionRepository.save(transition);
    }

    private void ensureSampleProcedures(Workflow workflow,
                                        WorkflowStage inicio,
                                        WorkflowStage recepcion,
                                        WorkflowStage validacion,
                                        WorkflowStage fork,
                                        WorkflowStage inspeccion,
                                        WorkflowStage materiales,
                                        WorkflowStage revisionLegal,
                                        WorkflowStage aprobacion,
                                        WorkflowStage instalacion,
                                        WorkflowStage fin) {
        seedProcedure(workflow, "TRM-BN-001", "Conexion domiciliaria 1", fin.getId(), Procedure.Status.COMPLETED,
                List.of(
                        stageEntry(inicio.getId(), 1, 0),
                        stageEntry(recepcion.getId(), 5, 2),
                        stageEntry(validacion.getId(), 11, 8),
                        stageEntry(fork.getId(), 1, 19),
                        stageEntry(inspeccion.getId(), 17, 20),
                        stageEntry(materiales.getId(), 13, 37),
                        stageEntry(revisionLegal.getId(), 34, 50),
                        stageEntry(aprobacion.getId(), 44, 84),
                        stageEntry(instalacion.getId(), 9, 128),
                        stageEntry(fin.getId(), 1, 137)
                ));
        seedProcedure(workflow, "TRM-BN-002", "Conexion domiciliaria 2", fin.getId(), Procedure.Status.COMPLETED,
                List.of(
                        stageEntry(inicio.getId(), 1, 0),
                        stageEntry(recepcion.getId(), 6, 3),
                        stageEntry(validacion.getId(), 13, 10),
                        stageEntry(fork.getId(), 1, 24),
                        stageEntry(inspeccion.getId(), 18, 25),
                        stageEntry(materiales.getId(), 15, 43),
                        stageEntry(revisionLegal.getId(), 38, 58),
                        stageEntry(aprobacion.getId(), 50, 96),
                        stageEntry(instalacion.getId(), 11, 146),
                        stageEntry(fin.getId(), 1, 157)
                ));
        seedProcedure(workflow, "TRM-BN-003", "Conexion domiciliaria 3", aprobacion.getId(), Procedure.Status.IN_PROGRESS,
                List.of(
                        stageEntry(inicio.getId(), 1, 0),
                        stageEntry(recepcion.getId(), 4, 1),
                        stageEntry(validacion.getId(), 10, 7),
                        stageEntry(fork.getId(), 1, 18),
                        stageEntry(inspeccion.getId(), 16, 19),
                        stageEntry(materiales.getId(), 14, 35),
                        stageEntry(revisionLegal.getId(), 36, 49),
                        stageEntry(aprobacion.getId(), 46, 85)
                ));
        seedProcedure(workflow, "TRM-BN-004", "Conexion domiciliaria 4", revisionLegal.getId(), Procedure.Status.IN_PROGRESS,
                List.of(
                        stageEntry(inicio.getId(), 1, 0),
                        stageEntry(recepcion.getId(), 7, 2),
                        stageEntry(validacion.getId(), 12, 9),
                        stageEntry(fork.getId(), 1, 21),
                        stageEntry(inspeccion.getId(), 19, 22),
                        stageEntry(materiales.getId(), 12, 41),
                        stageEntry(revisionLegal.getId(), 40, 53)
                ));
    }

    private Map<String, Object> stageEntry(String stageId, int durationHours, int offsetHours) {
        return Map.of("stageId", stageId, "durationHours", durationHours, "offsetHours", offsetHours);
    }

    private void seedProcedure(Workflow workflow,
                               String code,
                               String title,
                               String currentStageId,
                               Procedure.Status status,
                               List<Map<String, Object>> stageEntries) {
        Procedure procedure = procedureRepository.findByCode(code).orElseGet(Procedure::new);
        procedure.setCode(code);
        procedure.setTitle(title);
        procedure.setDescription(title);
        procedure.setWorkflowId(workflow.getId());
        procedure.setCurrentStageId(currentStageId);
        procedure.setRequestedById(null);
        procedure.setStatus(status);
        procedure.setDeletedAt(null);
        Procedure saved = procedureRepository.save(procedure);

        List<ProcedureHistory> existing = procedureHistoryRepository.findByProcedureIdOrderByChangedAtAsc(saved.getId());
        if (!existing.isEmpty()) {
          return;
        }

        Instant base = Instant.now().minus(20, ChronoUnit.DAYS);
        for (Map<String, Object> entry : stageEntries) {
            ProcedureHistory history = new ProcedureHistory();
            history.setProcedureId(saved.getId());
            history.setFromStageId(null);
            history.setToStageId((String) entry.get("stageId"));
            history.setAction("SEEDED");
            history.setComment("Historial semilla para analisis");
            history.setObservation("Historial semilla para analisis");
            history.setChangedAt(base.plus(((Number) entry.get("offsetHours")).longValue(), ChronoUnit.HOURS));
            history.setDurationInStage(((Number) entry.get("durationHours")).intValue());
            procedureHistoryRepository.save(history);
        }
    }
}
