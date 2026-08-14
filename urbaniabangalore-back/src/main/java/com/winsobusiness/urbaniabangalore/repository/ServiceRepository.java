package com.winsobusiness.urbaniabangalore.repository;

import org.springframework.data.jpa.repository.JpaRepository;

@SuppressWarnings("SpringDataRepositoryMethodReturnTypeInspection")
public interface ServiceRepository extends JpaRepository<com.winsobusiness.urbaniabangalore.entity.Service, Long> {
}
