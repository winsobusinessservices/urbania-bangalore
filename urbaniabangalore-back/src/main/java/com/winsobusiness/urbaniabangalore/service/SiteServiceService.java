package com.winsobusiness.urbaniabangalore.service;

import com.winsobusiness.urbaniabangalore.dto.ServiceRequest;
import com.winsobusiness.urbaniabangalore.repository.ServiceRepository;
import lombok.AllArgsConstructor;

import java.util.List;

@org.springframework.stereotype.Service
@AllArgsConstructor
public class SiteServiceService {

    private final ServiceRepository serviceRepository;

    public List<com.winsobusiness.urbaniabangalore.entity.Service> getAll() {
        return serviceRepository.findAll();
    }

    public com.winsobusiness.urbaniabangalore.entity.Service getById(Long id) {
        return serviceRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Service not found with id: " + id));
    }

    public com.winsobusiness.urbaniabangalore.entity.Service create(ServiceRequest request) {
        com.winsobusiness.urbaniabangalore.entity.Service service =
                com.winsobusiness.urbaniabangalore.entity.Service.builder()
                        .title(request.title())
                        .description(request.description())
                        .icon(request.icon())
                        .build();
        return serviceRepository.save(service);
    }

    public com.winsobusiness.urbaniabangalore.entity.Service update(Long id, ServiceRequest request) {
        com.winsobusiness.urbaniabangalore.entity.Service service = getById(id);
        service.setTitle(request.title());
        service.setDescription(request.description());
        service.setIcon(request.icon());
        return serviceRepository.save(service);
    }

    public void delete(Long id) {
        if (!serviceRepository.existsById(id)) {
            throw new RuntimeException("Service not found with id: " + id);
        }
        serviceRepository.deleteById(id);
    }
}
