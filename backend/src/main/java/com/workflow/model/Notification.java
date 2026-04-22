package com.workflow.model;

import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

@Data
@NoArgsConstructor
@Document(collection = "notifications")
@CompoundIndex(name = "user_read", def = "{'userId': 1, 'isRead': 1, 'createdAt': -1}")
public class Notification {

    @Id
    private String id;

    private String userId;
    private String title;
    private String message;
    private Type type;
    private boolean isRead = false;
    private String entityId;

    @CreatedDate
    private Instant createdAt;

    @LastModifiedDate
    private Instant updatedAt;

    public enum Type {
        NUEVA_ACTIVIDAD, CAMBIO_ESTADO, TRAMITE_OBSERVADO, TRAMITE_APROBADO, TRAMITE_RECHAZADO
    }
}
