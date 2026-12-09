@echo off
title BloodLink - AI Smart Blood Donor Matching System
echo Building BloodLink frontend...
call npm --prefix frontend run build
echo Starting BloodLink server at http://localhost:8080 ...
start "" http://localhost:8080
node backend/src/server.js
