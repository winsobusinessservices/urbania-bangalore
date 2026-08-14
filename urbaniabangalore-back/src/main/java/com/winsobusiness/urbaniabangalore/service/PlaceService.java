package com.winsobusiness.urbaniabangalore.service;

import com.winsobusiness.urbaniabangalore.dto.PlaceRequest;
import com.winsobusiness.urbaniabangalore.entity.Place;
import com.winsobusiness.urbaniabangalore.entity.enums.PlaceStatus;
import com.winsobusiness.urbaniabangalore.repository.PlaceRepository;
import lombok.AllArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
@AllArgsConstructor
public class PlaceService {

    private final PlaceRepository placeRepository;

    public List<Place> getAll() {
        return placeRepository.findAll();
    }

    public Place getById(Long id) {
        return placeRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Place not found with id: " + id));
    }

    public Place create(PlaceRequest request) {
        Place place = Place.builder()
                .name(request.name())
                .distance(request.distance())
                .image(request.image())
                .description(request.description())
                .highlights(request.highlights() != null ? new ArrayList<>(request.highlights()) : new ArrayList<>())
                .status(PlaceStatus.valueOf(request.status().toUpperCase()))
                .build();
        return placeRepository.save(place);
    }

    public Place update(Long id, PlaceRequest request) {
        Place place = getById(id);
        place.setName(request.name());
        place.setDistance(request.distance());
        place.setImage(request.image());
        place.setDescription(request.description());
        place.setHighlights(request.highlights() != null ? new ArrayList<>(request.highlights()) : new ArrayList<>());
        place.setStatus(PlaceStatus.valueOf(request.status().toUpperCase()));
        return placeRepository.save(place);
    }

    public void delete(Long id) {
        if (!placeRepository.existsById(id)) {
            throw new RuntimeException("Place not found with id: " + id);
        }
        placeRepository.deleteById(id);
    }
}
