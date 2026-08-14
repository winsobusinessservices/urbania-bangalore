package com.winsobusiness.urbaniabangalore.controller;

import com.winsobusiness.urbaniabangalore.dto.ApiResponse;
import com.winsobusiness.urbaniabangalore.dto.ServiceRequest;
import com.winsobusiness.urbaniabangalore.service.SiteServiceService;
import com.winsobusiness.urbaniabangalore.service.UserService;
import lombok.AllArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/services")
@AllArgsConstructor
public class ServiceController {

    private final SiteServiceService siteServiceService;
    private final UserService userService;

    // GET — Public (no auth needed)
    @GetMapping
    public ResponseEntity<ApiResponse> getAll() {
        List<com.winsobusiness.urbaniabangalore.entity.Service> services = siteServiceService.getAll();
        return ResponseEntity.ok(ApiResponse.ok("Services retrieved", services));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse> getById(@PathVariable Long id) {
        com.winsobusiness.urbaniabangalore.entity.Service service = siteServiceService.getById(id);
        return ResponseEntity.ok(ApiResponse.ok("Service retrieved", service));
    }

    // POST — Admin auth required
    @PostMapping
    public ResponseEntity<ApiResponse> create(
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestBody ServiceRequest request
    ) {
        userService.authenticate(email, password);
        com.winsobusiness.urbaniabangalore.entity.Service service = siteServiceService.create(request);
        return ResponseEntity.ok(ApiResponse.ok("Service created", service));
    }

    // PUT — Admin auth required
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse> update(
            @PathVariable Long id,
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestBody ServiceRequest request
    ) {
        userService.authenticate(email, password);
        com.winsobusiness.urbaniabangalore.entity.Service service = siteServiceService.update(id, request);
        return ResponseEntity.ok(ApiResponse.ok("Service updated", service));
    }

    // DELETE — Admin auth required
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse> delete(
            @PathVariable Long id,
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password
    ) {
        userService.authenticate(email, password);
        siteServiceService.delete(id);
        return ResponseEntity.ok(ApiResponse.ok("Service deleted"));
    }
}
