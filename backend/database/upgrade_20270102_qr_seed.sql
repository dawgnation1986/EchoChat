ALTER TABLE `users` ADD COLUMN `qr_seed` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' AFTER `invite_code`;
