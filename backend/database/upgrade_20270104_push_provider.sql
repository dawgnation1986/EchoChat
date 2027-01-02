ALTER TABLE `push_tokens` ADD COLUMN `provider` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'fcm' AFTER `platform`;
