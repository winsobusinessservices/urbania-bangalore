package com.winsobusiness.urbaniabangalore.repository;

import com.winsobusiness.urbaniabangalore.entity.DBImage;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ImageRepository extends JpaRepository<DBImage, Long> {
}
