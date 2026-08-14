package com.winsobusiness.urbaniabangalore.entity;

import com.winsobusiness.urbaniabangalore.entity.enums.PlaceStatus;
import jakarta.persistence.*;
import lombok.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "places")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class Place {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false)
    private String name;
    private String distance;
    @Column(length = 500)
    private String image;
    @Column(length = 1000)
    private String description;
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "place_highlights", joinColumns = @JoinColumn(name = "place_id"))
    @Column(name = "highlight")
    @Builder.Default
    private List<String> highlights = new ArrayList<>();
    @Enumerated(EnumType.STRING)
    private PlaceStatus status;
}
