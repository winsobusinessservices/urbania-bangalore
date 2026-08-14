package com.winsobusiness.urbaniabangalore.controller;

import com.winsobusiness.urbaniabangalore.dto.ApiResponse;
import com.winsobusiness.urbaniabangalore.dto.PlaceRequest;
import com.winsobusiness.urbaniabangalore.entity.Place;
import com.winsobusiness.urbaniabangalore.service.PlaceService;
import com.winsobusiness.urbaniabangalore.service.UserService;
import lombok.AllArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/places")
@AllArgsConstructor
public class PlaceController {

    private final PlaceService placeService;
    private final UserService userService;

    // GET — Public (no auth needed)
    @GetMapping
    public ResponseEntity<ApiResponse> getAll() {
        List<Place> places = placeService.getAll();
        return ResponseEntity.ok(ApiResponse.ok("Places retrieved", places));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse> getById(@PathVariable Long id) {
        Place place = placeService.getById(id);
        return ResponseEntity.ok(ApiResponse.ok("Place retrieved", place));
    }

    // POST — Admin auth required
    @PostMapping
    public ResponseEntity<ApiResponse> create(
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestBody PlaceRequest request
    ) {
        userService.authenticate(email, password);
        Place place = placeService.create(request);
        return ResponseEntity.ok(ApiResponse.ok("Place created", place));
    }

    // PUT — Admin auth required
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse> update(
            @PathVariable Long id,
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestBody PlaceRequest request
    ) {
        userService.authenticate(email, password);
        Place place = placeService.update(id, request);
        return ResponseEntity.ok(ApiResponse.ok("Place updated", place));
    }

    // DELETE — Admin auth required
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse> delete(
            @PathVariable Long id,
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password
    ) {
        userService.authenticate(email, password);
        placeService.delete(id);
        return ResponseEntity.ok(ApiResponse.ok("Place deleted"));
    }
}
