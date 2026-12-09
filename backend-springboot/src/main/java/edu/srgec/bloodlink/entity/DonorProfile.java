package edu.srgec.bloodlink.entity;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "donor_profiles")
public class DonorProfile {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, unique = true)
    private Long userId;

    @Column(name = "blood_group", nullable = false, length = 5)
    private String bloodGroup;

    private double latitude;
    private double longitude;
    private String address;

    @Column(name = "is_available")
    private boolean available = true;

    @Column(name = "is_eligible")
    private boolean eligible = true;

    private int age = 24;
    private double weightKg = 65.0;
    private double hemoglobinGDl = 13.8;
    private LocalDate lastDonationDate;
    private int totalDonations = 0;
    private double responseRate = 0.92;
    private int avgResponseMinutes = 8;

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getBloodGroup() { return bloodGroup; }
    public void setBloodGroup(String bloodGroup) { this.bloodGroup = bloodGroup; }
    public double getLatitude() { return latitude; }
    public void setLatitude(double latitude) { this.latitude = latitude; }
    public double getLongitude() { return longitude; }
    public void setLongitude(double longitude) { this.longitude = longitude; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public boolean isAvailable() { return available; }
    public void setAvailable(boolean available) { this.available = available; }
    public boolean isEligible() { return eligible; }
    public void setEligible(boolean eligible) { this.eligible = eligible; }
    public int getAge() { return age; }
    public void setAge(int age) { this.age = age; }
    public double getWeightKg() { return weightKg; }
    public void setWeightKg(double weightKg) { this.weightKg = weightKg; }
    public double getHemoglobinGDl() { return hemoglobinGDl; }
    public void setHemoglobinGDl(double hemoglobinGDl) { this.hemoglobinGDl = hemoglobinGDl; }
    public LocalDate getLastDonationDate() { return lastDonationDate; }
    public void setLastDonationDate(LocalDate lastDonationDate) { this.lastDonationDate = lastDonationDate; }
    public int getTotalDonations() { return totalDonations; }
    public void setTotalDonations(int totalDonations) { this.totalDonations = totalDonations; }
    public double getResponseRate() { return responseRate; }
    public void setResponseRate(double responseRate) { this.responseRate = responseRate; }
    public int getAvgResponseMinutes() { return avgResponseMinutes; }
    public void setAvgResponseMinutes(int avgResponseMinutes) { this.avgResponseMinutes = avgResponseMinutes; }
}
