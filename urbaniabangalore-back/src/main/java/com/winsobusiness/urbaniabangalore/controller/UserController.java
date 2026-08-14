package com.winsobusiness.urbaniabangalore.controller;

import com.winsobusiness.urbaniabangalore.dto.ApiResponse;
import com.winsobusiness.urbaniabangalore.dto.UserRequest;
import com.winsobusiness.urbaniabangalore.entity.User;
import com.winsobusiness.urbaniabangalore.service.UserService;
import lombok.AllArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users")
@AllArgsConstructor
public class UserController {

    private final UserService userService;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse> register(@RequestBody UserRequest request) {
        User user = userService.register(request);
        return ResponseEntity.ok(ApiResponse.ok(
                "User registered successfully",
                Map.of("id", user.getId(), "email", user.getEmail())
        ));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse> login(@RequestBody UserRequest request) {
        userService.authenticate(request.email(), request.password());
        return ResponseEntity.ok(ApiResponse.ok("Login successful"));
    }
}
