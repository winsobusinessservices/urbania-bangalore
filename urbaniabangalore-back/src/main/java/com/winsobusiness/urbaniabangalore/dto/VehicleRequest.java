package com.winsobusiness.urbaniabangalore.dto;

import java.util.List;

public record VehicleRequest(
        String name,
        String type,
        int seats,
        String phone,
        String description,
        List<String> images,
        List<String> services,
        String badge
) {}
