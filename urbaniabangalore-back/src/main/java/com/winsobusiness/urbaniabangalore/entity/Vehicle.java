package com.winsobusiness.urbaniabangalore.entity;

import com.winsobusiness.urbaniabangalore.entity.enums.VehicleType;
import jakarta.persistence.*;
import lombok.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "vehicles")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class Vehicle {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String name;
    @Enumerated(EnumType.STRING)
    private VehicleType type;
    private int seats;
    private String phone;
    @Column(length = 1000)
    private String description;
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "vehicle_images", joinColumns = @JoinColumn(name = "vehicle_id"))
    @Column(name = "image_url", length = 500)
    @Builder.Default
    private List<String> images = new ArrayList<>();
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "vehicle_services", joinColumns = @JoinColumn(name = "vehicle_id"))
    @Column(name = "service_name")
    @Builder.Default
    private List<String> services = new ArrayList<>();
    private String badge;
}
