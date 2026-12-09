# BloodLink — AI-Driven Smart Blood Donor Matching & Emergency Response System

**Final B.Tech Project • Batch D13 (2026–2027)**  
Department of Information Technology  
Seshadri Rao Gudlavalleru Engineering College, Gudlavalleru  
**Team:** V. Hemaja (23481A12P0), V. Hema Latha Kumari (23481A12P3), S. Madhu Pavan (23481A12M1), Y. Keerthi Sai (23481A12P5)  
**Project Guide:** Mrs. M. Swathi, M.Tech (Assistant Professor, Dept. of IT)

---

## Quick Start (Instant Full-Stack Demo)

This repository includes a self-contained runnable full-stack application (`frontend/` + `backend/` with persistent SQLite database) plus the complete Java Spring Boot + MySQL reference backend (`backend-springboot/`).

### 1. Build the React Frontend
```powershell
cd frontend
npm install
npm run build
```

### 2. Start BloodLink Full-Stack Server (UI + REST API)
```powershell
node backend/src/server.js
```
Open **http://localhost:8080** in your browser.

### Demo Accounts (or use 1-Click Role Buttons on the Login Screen)
- **Hospital Admin:** `admin@bloodlink.org` / `BloodLink@2026`
- **Requester:** `requester@bloodlink.org` / `BloodLink@2026`
- **Donor (O-):** `donor@bloodlink.org` / `BloodLink@2026`

Click **Run Quick Demo** in the top bar to watch a live `CRITICAL` request run through the **5 km → 10 km → 20 km progressive geo-radar** automatically!

---

## Java Spring Boot + MySQL Reference Backend
Located in `backend-springboot/`:
- `pom.xml` (Spring Boot 3.3.5, Spring Data JPA, MySQL Driver)
- `src/main/resources/schema.sql` (MySQL DDL)
- `src/main/java/edu/srgec/bloodlink/` (Entities, Repositories, `MatchingEngineService`, `BloodRequestController`)

Run when JDK 17+, Maven, and MySQL 8+ are installed:
```powershell
cd backend-springboot
mvn spring-boot:run
```
