package com.winsobusiness.urbaniabangalore.controller;

import com.winsobusiness.urbaniabangalore.dto.ApiResponse;
import com.winsobusiness.urbaniabangalore.dto.VehicleRequest;
import com.winsobusiness.urbaniabangalore.entity.Vehicle;
import com.winsobusiness.urbaniabangalore.service.UserService;
import com.winsobusiness.urbaniabangalore.service.VehicleService;
import lombok.AllArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/vehicles")
@AllArgsConstructor
public class VehicleController {

    private final VehicleService vehicleService;
    private final UserService userService;

    // GET — Public (no auth needed)
    @GetMapping
    public ResponseEntity<ApiResponse> getAll() {
        List<Vehicle> vehicles = vehicleService.getAll();
        return ResponseEntity.ok(ApiResponse.ok("Vehicles retrieved", vehicles));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse> getById(@PathVariable Long id) {
        Vehicle vehicle = vehicleService.getById(id);
        return ResponseEntity.ok(ApiResponse.ok("Vehicle retrieved", vehicle));
    }

    // POST — Admin auth required
    @PostMapping
    public ResponseEntity<ApiResponse> create(
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestBody VehicleRequest request
    ) {
        userService.authenticate(email, password);
        Vehicle vehicle = vehicleService.create(request);
        return ResponseEntity.ok(ApiResponse.ok("Vehicle created", vehicle));
    }

    // PUT — Admin auth required
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse> update(
            @PathVariable Long id,
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestBody VehicleRequest request
    ) {
        userService.authenticate(email, password);
        Vehicle vehicle = vehicleService.update(id, request);
        return ResponseEntity.ok(ApiResponse.ok("Vehicle updated", vehicle));
    }

    // DELETE — Admin auth required
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse> delete(
            @PathVariable Long id,
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password
    ) {
        userService.authenticate(email, password);
        vehicleService.delete(id);
        return ResponseEntity.ok(ApiResponse.ok("Vehicle deleted"));
    }
}
