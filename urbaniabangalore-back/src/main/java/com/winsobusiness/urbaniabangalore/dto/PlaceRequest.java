package com.winsobusiness.urbaniabangalore.dto;

import java.util.List;

public record PlaceRequest(
        String name,
        String distance,
        String image,
        String description,
        List<String> highlights,
        String status
) {}
