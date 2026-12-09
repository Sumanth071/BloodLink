package edu.srgec.bloodlink.service;

import edu.srgec.bloodlink.entity.BloodRequest;
import edu.srgec.bloodlink.entity.DonorProfile;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class MatchingEngineService {

    private static final double EARTH_RADIUS_KM = 6371.0;

    private static final Map<String, List<String>> COMPATIBILITY_MAP = Map.of(
        "O-", List.of("O-"),
        "O+", List.of("O-", "O+"),
        "A-", List.of("O-", "A-"),
        "A+", List.of("O-", "O+", "A-", "A+"),
        "B-", List.of("O-", "B-"),
        "B+", List.of("O-", "O+", "B-", "B+"),
        "AB-", List.of("O-", "A-", "B-", "AB-"),
        "AB+", List.of("O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+")
    );

    public double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(EARTH_RADIUS_KM * c * 100.0) / 100.0;
    }

    public boolean isEligible(DonorProfile donor) {
        if (!donor.isAvailable() || !donor.isEligible()) return false;
        if (donor.getAge() < 18 || donor.getAge() > 65 || donor.getWeightKg() < 50.0 || donor.getHemoglobinGDl() < 12.5) {
            return false;
        }
        if (donor.getLastDonationDate() == null) return true;
        return ChronoUnit.DAYS.between(donor.getLastDonationDate(), LocalDate.now()) >= 90;
    }

    public double computePriorityScore(DonorProfile donor, BloodRequest request, double distanceKm) {
        double distanceScore = 40.0 * Math.max(0.0, 1.0 - distanceKm / 25.0);
        double compatibilityScore = donor.getBloodGroup().equals(request.getBloodGroup()) ? 25.0
                : donor.getBloodGroup().equals("O-") ? 20.0 : 17.5;
        double reliabilityScore = Math.min(1.0, donor.getResponseRate()) * 15.0
                + Math.min(donor.getTotalDonations(), 10) * 0.5;
        double urgencyBoost = "CRITICAL".equals(request.getUrgency()) ? 5.0
                : "URGENT".equals(request.getUrgency()) ? 3.5 : 2.0;
        double readinessScore = Math.max(0.0, 10.0 - donor.getAvgResponseMinutes() * 0.5) + urgencyBoost;
        return Math.round((distanceScore + compatibilityScore + reliabilityScore + readinessScore) * 10.0) / 10.0;
    }

    public List<String> getCompatibleDonorGroups(String recipientGroup) {
        return COMPATIBILITY_MAP.getOrDefault(recipientGroup, List.of(recipientGroup));
    }
}
