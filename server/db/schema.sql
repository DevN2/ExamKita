-- =======================================================
-- Database Schema untuk Edulock (ExamKita)
-- Sesuai SRS Kelompok 3 RPL UPI Kampus di Cibiru
-- =======================================================

CREATE DATABASE IF NOT EXISTS `examkita` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `examkita`;

-- 1. Tabel Users & Role (FR-01)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('ADMIN', 'PENYELENGGARA', 'PESERTA') NOT NULL DEFAULT 'PESERTA',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel Exams (FR-02)
CREATE TABLE IF NOT EXISTS `exams` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  `duration_minutes` INT NOT NULL DEFAULT 60,
  `start_time` DATETIME NOT NULL,
  `end_time` DATETIME NOT NULL,
  `shuffle_questions` TINYINT(1) DEFAULT 0,
  `created_by` INT NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 3. Tabel Questions (FR-02)
CREATE TABLE IF NOT EXISTS `questions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `exam_id` INT NOT NULL,
  `question_text` TEXT NOT NULL,
  `question_type` ENUM('MULTIPLE_CHOICE', 'ESSAY') NOT NULL DEFAULT 'MULTIPLE_CHOICE',
  `media_url` VARCHAR(255) NULL,
  `media_type` VARCHAR(50) NULL,
  `weight` INT NOT NULL DEFAULT 10,
  `choices` JSON NULL,
  `correct_answer` TEXT NULL,
  `order_index` INT DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Tabel ExamSessions Lifecycle P9 (FR-03)
-- State: SCHEDULED -> IN_PROGRESS -> SUBMITTED -> UNDER_REVIEW -> GRADED / CANCELLED
CREATE TABLE IF NOT EXISTS `exam_sessions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `exam_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `status` ENUM('SCHEDULED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  `started_at` DATETIME NULL,
  `submitted_at` DATETIME NULL,
  `final_score` DECIMAL(5,2) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `unique_user_exam` (`exam_id`, `user_id`),
  FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. Tabel Answers (FR-03 & FR-05)
CREATE TABLE IF NOT EXISTS `answers` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `session_id` INT NOT NULL,
  `question_id` INT NOT NULL,
  `student_answer` TEXT NULL,
  `is_correct` TINYINT(1) NULL,
  `essay_score` DECIMAL(5,2) NULL,
  `graded_by` INT NULL,
  `graded_at` DATETIME NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `unique_session_question` (`session_id`, `question_id`),
  FOREIGN KEY (`session_id`) REFERENCES `exam_sessions`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`graded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 6. Tabel Violations / Flags (FR-04)
CREATE TABLE IF NOT EXISTS `violations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `session_id` INT NOT NULL,
  `violation_type` VARCHAR(50) NOT NULL, -- TAB_LEFT, WINDOW_BLUR, FULLSCREEN_EXIT, FACE_NOT_DETECTED
  `occurred_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `notes` TEXT NULL,
  FOREIGN KEY (`session_id`) REFERENCES `exam_sessions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. Tabel Captures WebCam / Screenshot (FR-04)
CREATE TABLE IF NOT EXISTS `captures` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `session_id` INT NOT NULL,
  `capture_type` VARCHAR(50) NOT NULL DEFAULT 'WEBCAM',
  `image_url` VARCHAR(255) NOT NULL,
  `captured_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`session_id`) REFERENCES `exam_sessions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Tabel System Settings (UC-06)
CREATE TABLE IF NOT EXISTS `system_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `key_name` VARCHAR(100) UNIQUE NOT NULL,
  `value` VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

-- Default Settings
INSERT INTO `system_settings` (`key_name`, `value`) VALUES
('AUTOSAVE_INTERVAL_SEC', '10'),
('CAPTURE_INTERVAL_SEC', '15'),
('MAX_CONCURRENT_STUDENTS', '100')
ON DUPLICATE KEY UPDATE `value`=`value`;
