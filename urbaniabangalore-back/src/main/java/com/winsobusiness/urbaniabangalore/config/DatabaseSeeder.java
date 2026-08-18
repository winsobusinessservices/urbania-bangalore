package com.winsobusiness.urbaniabangalore.config;

import com.winsobusiness.urbaniabangalore.entity.*;
import com.winsobusiness.urbaniabangalore.entity.enums.PlaceStatus;
import com.winsobusiness.urbaniabangalore.entity.enums.VehicleType;
import com.winsobusiness.urbaniabangalore.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
@RequiredArgsConstructor
public class DatabaseSeeder implements CommandLineRunner {

        private final UserRepository userRepository;
        private final VehicleRepository vehicleRepository;
        private final PlaceRepository placeRepository;
        private final ServiceRepository serviceRepository;
        private final BCryptPasswordEncoder passwordEncoder;

        @Value("${urbania.userEmail}")
        private String USER_EMAIL;

        @Value("${urbania.password}")
        private String USER_PASSWORD;

        @Override
        public void run(String... args) throws Exception {
                // 1. Seed Default Admin if no users exist
                if (userRepository.count() == 0) {
                        User defaultAdmin = User.builder()
                                        .email(USER_EMAIL)
                                        .password(passwordEncoder.encode(USER_PASSWORD))
                                        .build();
                        userRepository.save(defaultAdmin);
                        System.out.println(
                                        ">>> Seeded default admin user (Email: admin@urbaniabangalore.in, Password: admin123)");
                }

                // 2. Seed Default Services
                if (serviceRepository.count() == 0) {
                        serviceRepository.save(Service.builder().title("Airport Transfers").description(
                                        "Seamless KIA pickups & drops — real-time flight tracking, zero wait time.")
                                        .icon("Plane").build());
                        serviceRepository.save(Service.builder().title("Corporate Travel").description(
                                        "GST invoicing, dedicated manager, verified pilots for executive delegations.")
                                        .icon("Building2").build());
                        serviceRepository.save(Service.builder().title("Wedding Transport")
                                        .description("Elegant transport for bridal parties — decorated on request.")
                                        .icon("Heart").build());
                        serviceRepository.save(Service.builder().title("Outstation Tours")
                                        .description("Coorg, Ooty, Mysore, Wayanad & beyond — highway experts.")
                                        .icon("Route").build());
                        System.out.println(">>> Seeded initial services");
                }

                // 3. Seed Default Vehicles
                if (vehicleRepository.count() == 0) {
                        vehicleRepository.save(Vehicle.builder()
                                        .name("Innova Crysta 7 Seater")
                                        .type(VehicleType.PREMIUM)
                                        .seats(7)
                                        .phone("+91 97403 71016")
                                        .description("Spacious, comfortable, and perfect for family & business travel.")
                                        .badge("PREMIUM COMFORT")
                                        .images(new ArrayList<>(List.of(
                                                        "/7-seater-ic/1.avif")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        vehicleRepository.save(Vehicle.builder()
                                        .name("Urbania Recliner 9 Seater")
                                        .type(VehicleType.LUXURY)
                                        .seats(9)
                                        .phone("+91 97403 71016")
                                        .description("Premium reclining seats with extra space for luxurious group travel.")
                                        .badge("LUXURY TRAVEL")
                                        .images(new ArrayList<>(List.of(
                                                        "/9-seater-ur/1.jpeg")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        vehicleRepository.save(Vehicle.builder()
                                        .name("Tempo Traveller 9 Seater")
                                        .type(VehicleType.LUXURY)
                                        .seats(9)
                                        .phone("+91 97403 71016")
                                        .description("Captain seats, panoramic windows, whisper-quiet cabin.")
                                        .badge("Most Popular")
                                        .images(new ArrayList<>(List.of(
                                                        "/9-seater-tt/1.jpeg",
                                                        "/9-seater-tt/2.jpeg",
                                                        "/9-seater-tt/3.jpeg",
                                                        "/9-seater-tt/4.jpeg",
                                                        "/9-seater-tt/5.jpeg",
                                                        "/9-seater-tt/6.jpeg")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        vehicleRepository.save(Vehicle.builder()
                                        .name("Force Urbania 10 Seater")
                                        .type(VehicleType.PREMIUM)
                                        .seats(10)
                                        .phone("+91 97403 71016")
                                        .description("Custom interiors, glowing LED ambience, hotel-class comfort.")
                                        .badge("Business Class")
                                        .images(new ArrayList<>(List.of(
                                                        "/10-seater-ub/1.jpeg",
                                                        "/10-seater-ub/2.jpeg",
                                                        "/10-seater-ub/3.jpeg",
                                                        "/10-seater-ub/4.jpeg",
                                                        "/10-seater-ub/5.jpeg",
                                                        "/10-seater-ub/6.jpeg")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        vehicleRepository.save(Vehicle.builder()
                                        .name("Tempo Traveller 12 Seater")
                                        .type(VehicleType.STANDARD)
                                        .seats(12)
                                        .phone("+91 97403 71016")
                                        .description("Spacious captain seats, full AC, generous legroom.")
                                        .badge("Family Favourite")
                                        .images(new ArrayList<>(List.of(
                                                        "/12-seater-tt/1.jpeg",
                                                        "/12-seater-tt/2.jpeg",
                                                        "/12-seater-tt/3.jpeg",
                                                        "/12-seater-tt/4.jpeg",
                                                        "/12-seater-tt/5.jpeg")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        vehicleRepository.save(Vehicle.builder()
                                        .name("Force Urbania 12 Seater")
                                        .type(VehicleType.STANDARD)
                                        .seats(12)
                                        .phone("+91 97403 71016")
                                        .description("Dark-edition Urbania — bold executive presence, tan leather seats.")
                                        .badge("Grand Group")
                                        .images(new ArrayList<>(List.of(
                                                        "/12-seater-ub/2.jpeg",
                                                        "/12-seater-ub/3.jpeg",
                                                        "/12-seater-ub/4.jpeg")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        vehicleRepository.save(Vehicle.builder()
                                        .name("Force Urbania 16 Seater")
                                        .type(VehicleType.PREMIUM)
                                        .seats(16)
                                        .phone("+91 97403 71016")
                                        .description("Custom interiors, glowing LED ambience, hotel-class comfort.")
                                        .badge("Business Class")
                                        .images(new ArrayList<>(List.of(
                                                        "/16-seater-ub/1.jpeg",
                                                        "/16-seater-ub/2.jpeg",
                                                        "/16-seater-ub/3.jpeg",
                                                        "/16-seater-ub/4.jpeg")))
                                        .services(new ArrayList<>(List.of(
                                                        "Airport Pick & Drop",
                                                        "8 Hour Package",
                                                        "Quotation All Over India",
                                                        "Availability")))
                                        .build());

                        System.out.println(">>> Seeded initial vehicles");
                }

                // 4. Seed Default Places
                if (placeRepository.count() == 0) {
                        // Karnataka
                        placeRepository.save(Place.builder().name("Coorg").description("The Scotland of India").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/0/02/Raja%27s_Seat_View_Point.jpg/960px-Raja%27s_Seat_View_Point.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Mysore").description("City of Palaces").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Mysore_Palace_Morning.jpg/960px-Mysore_Palace_Morning.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Hampi").description("UNESCO World Heritage Site").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/d/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/960px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Chikmagalur").description("Coffee Land of Karnataka").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Chikmagalur%2C_India._%287793316622%29.jpg/960px-Chikmagalur%2C_India._%287793316622%29.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Gokarna").description("Pristine Beaches & Temples").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/d/dd/Delight_india.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Kabini").description("Wildlife Safari & Nature").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Kabani_River.jpg/960px-Kabani_River.jpg").status(PlaceStatus.ACTIVE).build());

                        // Tamil Nadu
                        placeRepository.save(Place.builder().name("Ooty").description("Queen of Hill Stations").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Ooty_lake.jpg/960px-Ooty_lake.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Kodaikanal").description("Princess of Hill Stations").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/Boating_in_Kodaikanal_Lake_with_Mist.jpg/960px-Boating_in_Kodaikanal_Lake_with_Mist.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Mahabalipuram").description("Ancient Temples & Beaches").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/f/f2/Mamallapuram_view.jpg/960px-Mamallapuram_view.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Madurai").description("The Temple City").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/An_aerial_view_of_Madurai_city_from_atop_of_Meenakshi_Amman_temple.jpg/960px-An_aerial_view_of_Madurai_city_from_atop_of_Meenakshi_Amman_temple.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Rameswaram").description("Sacred Island").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Ramanathaswamy_temple7.JPG/960px-Ramanathaswamy_temple7.JPG").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Kanyakumari").description("Southernmost Tip of India").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/b/b6/RockMemorial.jpg/960px-RockMemorial.jpg").status(PlaceStatus.ACTIVE).build());

                        // Kerala
                        placeRepository.save(Place.builder().name("Munnar").description("Tea Gardens & Hills").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/b/b9/Munnar_Overview.jpg/960px-Munnar_Overview.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Alleppey").description("Backwaters & Houseboats").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/960px-Alappuzha_Boat_Beauty_W.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Wayanad").description("Nature & Waterfalls").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Blue%2C_Green_%26_White.jpg/960px-Blue%2C_Green_%26_White.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Kochi").description("Queen of the Arabian Sea").distance("").highlights(new ArrayList<>()).image("https://dynamic-media-cdn.tripadvisor.com/media/photo-o/0d/de/f0/eb/backwater-tourism.jpg?w=700&h=-1&s=1").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Thekkady").description("Periyar National Park").distance("").highlights(new ArrayList<>()).image("https://www.indiacinehub.gov.in/sites/default/files/styles/flexslider_full/public/2024-03/thekkady.jpg?itok=i7OdVLu-").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Varkala").description("Cliffs & Beaches").distance("").highlights(new ArrayList<>()).image("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcShsjK3_dufuSOZZV84ggbs7LdUg8hPH8KXH3zGeUUKqw&s=10").status(PlaceStatus.ACTIVE).build());

                        // Andhra Pradesh
                        placeRepository.save(Place.builder().name("Tirupati").description("Spiritual Capital").distance("").highlights(new ArrayList<>()).image("https://s7ap1.scene7.com/is/image/incredibleindia/2-sri-venkateswara-swamy-vaari-temple-2-attr-hero?qlt=82&ts=1742151008949").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Araku Valley").description("Scenic Hill Station").distance("").highlights(new ArrayList<>()).image("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTdtTr4LXR0tx_21cFbVS6gE9KRaba_Mm2IOt7RZ-kBCA&s=10").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Visakhapatnam").description("City of Destiny & Beaches").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/What_is_Shipyard.jpg/960px-What_is_Shipyard.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Srisailam").description("Jyotirlinga & Nature").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/Srisailam.jpg/960px-Srisailam.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Gandikota").description("The Grand Canyon of India").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Indian_Grand_Canyon_Sudhakar_Bichali.jpg/960px-Indian_Grand_Canyon_Sudhakar_Bichali.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Papikondalu").description("Godavari River Gorge").distance("").highlights(new ArrayList<>()).image("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTdkMYfPCPJtJmkXACiTlsGVZXVxWedz2-1y3Z52NA8pg&s=10").status(PlaceStatus.ACTIVE).build());

                        // Goa
                        placeRepository.save(Place.builder().name("North Goa Beaches").description("Baga, Calangute, Anjuna").distance("").highlights(new ArrayList<>()).image("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS7oLyNb68-jZP4R8U55LnP9FuZYZ7prY6E7eEVR7iSyw&s=10").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("South Goa Beaches").description("Palolem, Colva, Benaulim").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/9/9c/Palolem_Beach%2C_South_Goa.jpg/960px-Palolem_Beach%2C_South_Goa.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Dudhsagar").description("Majestic Cascades").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Doodhsagar_Fall.jpg/960px-Doodhsagar_Fall.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Old Goa").description("Historic Churches & Architecture").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Front_Elevation_of_Basilica_of_Bom_Jesus.jpg/960px-Front_Elevation_of_Basilica_of_Bom_Jesus.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Fort Aguada").description("17th-Century Portuguese Fort").distance("").highlights(new ArrayList<>()).image("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/Fort_aguada.jpg/960px-Fort_aguada.jpg").status(PlaceStatus.ACTIVE).build());
                        placeRepository.save(Place.builder().name("Spice Plantations").description("Nature & Culture Tour").distance("").highlights(new ArrayList<>()).image("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSDG_KRk-dTezsylFUqEmdboxbVnj8AT_hhmhf5JOeGlQ&s=10").status(PlaceStatus.ACTIVE).build());

                        System.out.println(">>> Seeded initial places");
                }
        }
}
