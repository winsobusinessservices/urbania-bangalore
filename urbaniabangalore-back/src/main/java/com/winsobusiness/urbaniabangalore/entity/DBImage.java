package com.winsobusiness.urbaniabangalore.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "db_images")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class DBImage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    private String name;
    private String contentType;
    
    @Lob
    @Column(columnDefinition = "LONGBLOB")
    private byte[] data;
}
