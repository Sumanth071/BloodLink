package edu.srgec.bloodlink.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "blood_requests")
public class BloodRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long requesterId;
    private String patientName;
    private String bloodGroup;
    private int unitsRequired = 1;
    private int unitsFulfilled = 0;
    private String urgency = "CRITICAL";
    private String hospitalName;
    private String locationName;
    private double latitude;
    private double longitude;
    private String contactPhone;
    private int currentRadiusKm = 5;
    private String status = "SEARCHING_5KM";
    private String escalationReason;
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public Long getRequesterId() { return requesterId; }
    public void setRequesterId(Long requesterId) { this.requesterId = requesterId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getBloodGroup() { return bloodGroup; }
    public void setBloodGroup(String bloodGroup) { this.bloodGroup = bloodGroup; }
    public int getUnitsRequired() { return unitsRequired; }
    public void setUnitsRequired(int unitsRequired) { this.unitsRequired = unitsRequired; }
    public int getUnitsFulfilled() { return unitsFulfilled; }
    public void setUnitsFulfilled(int unitsFulfilled) { this.unitsFulfilled = unitsFulfilled; }
    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }
    public String getHospitalName() { return hospitalName; }
    public void setHospitalName(String hospitalName) { this.hospitalName = hospitalName; }
    public String getLocationName() { return locationName; }
    public void setLocationName(String locationName) { this.locationName = locationName; }
    public double getLatitude() { return latitude; }
    public void setLatitude(double latitude) { this.latitude = latitude; }
    public double getLongitude() { return longitude; }
    public void setLongitude(double longitude) { this.longitude = longitude; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String contactPhone) { this.contactPhone = contactPhone; }
    public int getCurrentRadiusKm() { return currentRadiusKm; }
    public void setCurrentRadiusKm(int currentRadiusKm) { this.currentRadiusKm = currentRadiusKm; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getEscalationReason() { return escalationReason; }
    public void setEscalationReason(String escalationReason) { this.escalationReason = escalationReason; }
    public Instant getCreatedAt() { return createdAt; }
}
