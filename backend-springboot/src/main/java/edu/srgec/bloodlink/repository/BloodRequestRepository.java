package edu.srgec.bloodlink.repository;

import edu.srgec.bloodlink.entity.BloodRequest;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BloodRequestRepository extends JpaRepository<BloodRequest, Long> {
}
