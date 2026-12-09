-- BloodLink MySQL Relational Schema (SRGEC Batch D13)
CREATE DATABASE IF NOT EXISTS bloodlink_db;
USE bloodlink_db;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  role ENUM('DONOR', 'REQUESTER', 'ADMIN') NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  city VARCHAR(80) NOT NULL DEFAULT 'Gudlavalleru',
  hospital_name VARCHAR(160),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS donor_profiles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  blood_group VARCHAR(5) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  address VARCHAR(255) NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  age INT NOT NULL DEFAULT 24,
  weight_kg DOUBLE NOT NULL DEFAULT 65.0,
  hemoglobin_g_dl DOUBLE NOT NULL DEFAULT 13.8,
  last_donation_date DATE,
  total_donations INT NOT NULL DEFAULT 0,
  response_rate DOUBLE NOT NULL DEFAULT 0.92,
  avg_response_minutes INT NOT NULL DEFAULT 8,
  CONSTRAINT fk_donor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS blood_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  requester_id BIGINT NOT NULL,
  patient_name VARCHAR(120) NOT NULL,
  blood_group VARCHAR(5) NOT NULL,
  units_required INT NOT NULL DEFAULT 1,
  units_fulfilled INT NOT NULL DEFAULT 0,
  urgency ENUM('CRITICAL', 'URGENT', 'NORMAL') NOT NULL,
  hospital_name VARCHAR(160) NOT NULL,
  location_name VARCHAR(160) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  contact_phone VARCHAR(32) NOT NULL,
  notes TEXT,
  current_radius_km INT NOT NULL DEFAULT 5,
  status VARCHAR(32) NOT NULL DEFAULT 'SEARCHING_5KM',
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  escalated_at TIMESTAMP NULL,
  escalation_reason TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_req_user FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS match_notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT NOT NULL,
  donor_id BIGINT NOT NULL,
  radius_wave_km INT NOT NULL,
  distance_km DOUBLE NOT NULL,
  priority_score DOUBLE NOT NULL,
  status ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
  notified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  responded_at TIMESTAMP NULL,
  UNIQUE KEY uq_request_donor (request_id, donor_id),
  CONSTRAINT fk_notif_req FOREIGN KEY (request_id) REFERENCES blood_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_donor FOREIGN KEY (donor_id) REFERENCES donor_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS donations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT NOT NULL,
  donor_id BIGINT NOT NULL,
  hospital_name VARCHAR(160) NOT NULL,
  units_donated INT NOT NULL DEFAULT 1,
  verification_code VARCHAR(32) NOT NULL,
  status ENUM('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  scheduled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_don_req FOREIGN KEY (request_id) REFERENCES blood_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_don_donor FOREIGN KEY (donor_id) REFERENCES donor_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS escalations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT NOT NULL UNIQUE,
  reason TEXT NOT NULL,
  notified_donors_count INT NOT NULL DEFAULT 0,
  rejected_count INT NOT NULL DEFAULT 0,
  status ENUM('OPEN', 'IN_REVIEW', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
  admin_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  CONSTRAINT fk_esc_req FOREIGN KEY (request_id) REFERENCES blood_requests(id) ON DELETE CASCADE
);
