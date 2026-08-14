package com.winsobusiness.urbaniabangalore.service;

import com.winsobusiness.urbaniabangalore.dto.UserRequest;
import com.winsobusiness.urbaniabangalore.entity.User;
import com.winsobusiness.urbaniabangalore.repository.UserRepository;
import lombok.AllArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@AllArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final BCryptPasswordEncoder passwordEncoder;

    public User register(UserRequest request) {
        if (userRepository.existsByEmail(request.email())) {
            throw new RuntimeException("Email already registered");
        }
        User user = User.builder()
                .email(request.email())
                .password(passwordEncoder.encode(request.password()))
                .build();
        return userRepository.save(user);
    }

    /**
     * Authenticates an admin by email and password.
     * Returns true if credentials are valid, throws RuntimeException otherwise.
     */
    public boolean authenticate(String email, String password) {
        if (email == null || password == null) {
            throw new RuntimeException("Admin credentials required. Provide X-Admin-Email and X-Admin-Password headers.");
        }
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Invalid admin credentials"));
        if (!passwordEncoder.matches(password, user.getPassword())) {
            throw new RuntimeException("Invalid admin credentials");
        }
        return true;
    }
}
