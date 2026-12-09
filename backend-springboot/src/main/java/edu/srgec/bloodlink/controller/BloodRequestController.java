package edu.srgec.bloodlink.controller;

import edu.srgec.bloodlink.entity.BloodRequest;
import edu.srgec.bloodlink.entity.DonorProfile;
import edu.srgec.bloodlink.repository.BloodRequestRepository;
import edu.srgec.bloodlink.repository.DonorProfileRepository;
import edu.srgec.bloodlink.service.MatchingEngineService;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class BloodRequestController {

    private final BloodRequestRepository requestRepo;
    private final DonorProfileRepository donorRepo;
    private final MatchingEngineService matchingService;

    public BloodRequestController(
            BloodRequestRepository requestRepo,
            DonorProfileRepository donorRepo,
            MatchingEngineService matchingService
    ) {
        this.requestRepo = requestRepo;
        this.donorRepo = donorRepo;
        this.matchingService = matchingService;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP", "service", "BloodLink Spring Boot API");
    }

    @GetMapping("/requests")
    public List<BloodRequest> listRequests() {
        return requestRepo.findAll();
    }

    @PostMapping("/requests")
    public BloodRequest createRequest(@RequestBody BloodRequest req) {
        req.setCurrentRadiusKm(5);
        req.setStatus("SEARCHING_5KM");
        return requestRepo.save(req);
    }

    @PostMapping("/requests/{id}/expand")
    public BloodRequest expandSearch(@PathVariable Long id) {
        BloodRequest req = requestRepo.findById(id).orElseThrow();
        if (req.getCurrentRadiusKm() < 10) {
            req.setCurrentRadiusKm(10);
            req.setStatus("EXPANDED_10KM");
        } else if (req.getCurrentRadiusKm() < 20) {
            req.setCurrentRadiusKm(20);
            req.setStatus("EXPANDED_20KM");
        } else {
            req.setStatus("ESCALATED");
            req.setEscalationReason("Progressive 5km -> 10km -> 20km search exhausted.");
        }
        return requestRepo.save(req);
    }

    @GetMapping("/requests/{id}/candidates")
    public List<Map<String, Object>> rankCandidates(@PathVariable Long id) {
        BloodRequest req = requestRepo.findById(id).orElseThrow();
        List<String> compatible = matchingService.getCompatibleDonorGroups(req.getBloodGroup());
        List<Map<String, Object>> ranked = new ArrayList<>();

        for (DonorProfile d : donorRepo.findByAvailableTrueAndEligibleTrue()) {
            if (!compatible.contains(d.getBloodGroup()) || !matchingService.isEligible(d)) continue;
            double dist = matchingService.haversineKm(req.getLatitude(), req.getLongitude(), d.getLatitude(), d.getLongitude());
            if (dist <= req.getCurrentRadiusKm()) {
                double score = matchingService.computePriorityScore(d, req, dist);
                ranked.add(Map.of(
                    "donorId", d.getId(),
                    "bloodGroup", d.getBloodGroup(),
                    "distanceKm", dist,
                    "priorityScore", score
                ));
            }
        }
        ranked.sort((a, b) -> Double.compare((double) b.get("priorityScore"), (double) a.get("priorityScore")));
        return ranked;
    }
}
