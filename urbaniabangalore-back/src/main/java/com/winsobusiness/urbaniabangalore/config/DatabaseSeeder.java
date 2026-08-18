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
                        placeRepository.save(Place.builder()
                                        .name("Mysore")
                                        .distance("145 km · 3 hr 15 min")
                                        .image("https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=800&q=85")
                                        .description("The cultural capital of Karnataka, famous for Mysore Palace, Chamundi Hills, bustling markets, and Brindavan Gardens.")
                                        .highlights(new ArrayList<>(List.of("Mysore Palace", "Chamundi Hills",
                                                        "Brindavan Gardens")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Coorg")
                                        .distance("265 km · 5 hr 45 min")
                                        .image("https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=85")
                                        .description("Known as the Scotland of India, Coorg is renowned for coffee plantations, waterfalls, and scenic hill views.")
                                        .highlights(new ArrayList<>(
                                                        List.of("Abbey Falls", "Raja's Seat", "Coffee Estates")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Chikmagalur")
                                        .distance("245 km · 5 hr")
                                        .image("https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=800&q=85")
                                        .description("A picturesque hill station surrounded by coffee plantations and home to Karnataka's highest peaks.")
                                        .highlights(new ArrayList<>(List.of("Mullayanagiri", "Baba Budangiri",
                                                        "Coffee Plantations")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Ooty")
                                        .distance("270 km · 6 hr")
                                        .image("https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=85")
                                        .description("A charming hill station in the Nilgiris featuring tea estates, botanical gardens, and the famous toy train.")
                                        .highlights(new ArrayList<>(
                                                        List.of("Botanical Garden", "Ooty Lake", "Toy Train")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Wayanad")
                                        .distance("275 km · 6 hr")
                                        .image("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=85")
                                        .description("Kerala's lush hill district known for caves, waterfalls, wildlife sanctuaries, and spice plantations.")
                                        .highlights(new ArrayList<>(List.of("Edakkal Caves", "Soochipara Falls",
                                                        "Banasura Sagar Dam")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Sakleshpur")
                                        .distance("220 km · 4 hr 45 min")
                                        .image("https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=800&q=85")
                                        .description("A peaceful hill retreat surrounded by coffee plantations, rolling hills, and trekking trails.")
                                        .highlights(new ArrayList<>(
                                                        List.of("Manjarabad Fort", "Bisle Ghat", "Coffee Estates")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Kabini")
                                        .distance("215 km · 4 hr 45 min")
                                        .image("https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=800&q=85")
                                        .description("A premier wildlife destination offering river safaris, jungle lodges, and sightings of elephants and tigers.")
                                        .highlights(new ArrayList<>(List.of("Kabini Safari", "Nagarhole National Park",
                                                        "Boat Safari")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Nandi Hills")
                                        .distance("60 km · 1 hr 30 min")
                                        .image("https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=800&q=85")
                                        .description("A favorite sunrise destination near Bangalore offering panoramic views, cycling routes, and pleasant weather.")
                                        .highlights(new ArrayList<>(List.of("Sunrise Point", "Tipu's Drop", "Cycling")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Hampi")
                                        .distance("340 km · 6 hr 45 min")
                                        .image("https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=800&q=85")
                                        .description("A UNESCO World Heritage Site featuring magnificent Vijayanagara ruins, temples, and giant boulder landscapes.")
                                        .highlights(new ArrayList<>(
                                                        List.of("Virupaksha Temple", "Stone Chariot", "Matanga Hill")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Yelagiri")
                                        .distance("160 km · 3 hr 30 min")
                                        .image("https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=800&q=85")
                                        .description("A quiet hill station in Tamil Nadu ideal for trekking, boating, and family getaways.")
                                        .highlights(new ArrayList<>(
                                                        List.of("Punganoor Lake", "Swamimalai Trek", "Nature Park")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Yercaud")
                                        .distance("230 km · 4 hr 45 min")
                                        .image("https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=800&q=85")
                                        .description("A serene hill station in the Shevaroy Hills known for coffee plantations and scenic viewpoints.")
                                        .highlights(new ArrayList<>(
                                                        List.of("Yercaud Lake", "Lady's Seat", "Pagoda Point")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Lepakshi")
                                        .distance("125 km · 2 hr 30 min")
                                        .image("https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=800&q=85")
                                        .description("A historic temple town famous for its hanging pillar, exquisite Vijayanagara architecture, and giant Nandi statue.")
                                        .highlights(new ArrayList<>(List.of("Veerabhadra Temple", "Hanging Pillar",
                                                        "Monolithic Nandi")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Shivanasamudra")
                                        .distance("135 km · 3 hr")
                                        .image("https://images.unsplash.com/photo-1502082553048-f009c37129b9?auto=format&fit=crop&w=800&q=85")
                                        .description("Home to the spectacular Gaganachukki and Bharachukki waterfalls on the River Kaveri.")
                                        .highlights(new ArrayList<>(List.of("Gaganachukki Falls", "Bharachukki Falls",
                                                        "Viewpoints")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("BR Hills")
                                        .distance("180 km · 4 hr")
                                        .image("https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=85")
                                        .description("A scenic wildlife and pilgrimage destination where the Western and Eastern Ghats meet.")
                                        .highlights(new ArrayList<>(
                                                        List.of("BRT Wildlife Sanctuary", "Temple", "Nature Trails")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        placeRepository.save(Place.builder()
                                        .name("Horsley Hills")
                                        .distance("155 km · 3 hr 30 min")
                                        .image("https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=800&q=85")
                                        .description("A tranquil hill station in Andhra Pradesh offering cool weather, viewpoints, and adventure activities.")
                                        .highlights(new ArrayList<>(
                                                        List.of("View Point", "Gali Bandalu", "Adventure Park")))
                                        .status(PlaceStatus.ACTIVE)
                                        .build());

                        System.out.println(">>> Seeded initial places");
                }
        }
}
