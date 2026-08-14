package com.winsobusiness.urbaniabangalore.controller;

import com.winsobusiness.urbaniabangalore.dto.ApiResponse;
import com.winsobusiness.urbaniabangalore.entity.DBImage;
import com.winsobusiness.urbaniabangalore.repository.ImageRepository;
import com.winsobusiness.urbaniabangalore.service.UserService;
import lombok.AllArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/images")
@AllArgsConstructor
public class ImageController {

    private final ImageRepository imageRepository;
    private final UserService userService;

    @PostMapping("/upload")
    public ResponseEntity<ApiResponse> uploadImage(
            @RequestHeader("X-Admin-Email") String email,
            @RequestHeader("X-Admin-Password") String password,
            @RequestParam("file") MultipartFile file
    ) {
        userService.authenticate(email, password);

        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(ApiResponse.error("File is empty"));
        }

        try {
            DBImage dbImage = DBImage.builder()
                    .name(file.getOriginalFilename())
                    .contentType(file.getContentType())
                    .data(file.getBytes())
                    .build();

            DBImage saved = imageRepository.save(dbImage);
            String imageUrl = "/api/images/" + saved.getId();
            
            return ResponseEntity.ok(ApiResponse.ok("Image uploaded successfully", Map.of("url", imageUrl)));
        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(ApiResponse.error("Failed to upload image: " + e.getMessage()));
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> getImage(@PathVariable Long id) {
        DBImage dbImage = imageRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Image not found with id: " + id));

        MediaType mediaType = MediaType.parseMediaType(dbImage.getContentType());
        
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + dbImage.getName() + "\"")
                .body(dbImage.getData());
    }
}
