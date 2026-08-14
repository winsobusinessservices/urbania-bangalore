package com.winsobusiness.urbaniabangalore.service;

import com.winsobusiness.urbaniabangalore.dto.VehicleRequest;
import com.winsobusiness.urbaniabangalore.entity.Vehicle;
import com.winsobusiness.urbaniabangalore.entity.enums.VehicleType;
import com.winsobusiness.urbaniabangalore.repository.VehicleRepository;
import lombok.AllArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
@AllArgsConstructor
public class VehicleService {

    private final VehicleRepository vehicleRepository;

    public List<Vehicle> getAll() {
        return vehicleRepository.findAll();
    }

    public Vehicle getById(Long id) {
        return vehicleRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Vehicle not found with id: " + id));
    }

    public Vehicle create(VehicleRequest request) {
        Vehicle vehicle = Vehicle.builder()
                .name(request.name())
                .type(VehicleType.valueOf(request.type().toUpperCase()))
                .seats(request.seats())
                .phone(request.phone())
                .description(request.description())
                .images(request.images() != null ? new ArrayList<>(request.images()) : new ArrayList<>())
                .services(request.services() != null ? new ArrayList<>(request.services()) : new ArrayList<>())
                .badge(request.badge())
                .build();
        return vehicleRepository.save(vehicle);
    }

    public Vehicle update(Long id, VehicleRequest request) {
        Vehicle vehicle = getById(id);
        vehicle.setName(request.name());
        vehicle.setType(VehicleType.valueOf(request.type().toUpperCase()));
        vehicle.setSeats(request.seats());
        vehicle.setPhone(request.phone());
        vehicle.setDescription(request.description());
        vehicle.setImages(request.images() != null ? new ArrayList<>(request.images()) : new ArrayList<>());
        vehicle.setServices(request.services() != null ? new ArrayList<>(request.services()) : new ArrayList<>());
        vehicle.setBadge(request.badge());
        return vehicleRepository.save(vehicle);
    }

    public void delete(Long id) {
        if (!vehicleRepository.existsById(id)) {
            throw new RuntimeException("Vehicle not found with id: " + id);
        }
        vehicleRepository.deleteById(id);
    }
}
