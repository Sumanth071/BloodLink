package edu.srgec.bloodlink.repository;

import edu.srgec.bloodlink.entity.DonorProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DonorProfileRepository extends JpaRepository<DonorProfile, Long> {
    List<DonorProfile> findByAvailableTrueAndEligibleTrue();
}
