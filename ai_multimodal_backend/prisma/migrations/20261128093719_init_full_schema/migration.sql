-- CreateTable
CREATE TABLE `users` (
    `user_id` VARCHAR(30) NOT NULL,
    `username` VARCHAR(50) NOT NULL,
    `password` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NULL,
    `role` VARCHAR(20) NOT NULL DEFAULT 'user',
    `avatar` VARCHAR(255) NULL,
    `created_time` BIGINT NOT NULL,
    `last_login_time` BIGINT NULL,
    `login_count` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `preferences` JSON NULL,
    `deleted_at` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `users_username_key`(`username`),
    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_status_idx`(`status`),
    INDEX `users_deleted_at_idx`(`deleted_at`),
    INDEX `users_created_time_idx`(`created_time`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(30) NOT NULL,
    `session_id` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `model` VARCHAR(100) NOT NULL DEFAULT 'doubao-seed-1-6-flash',
    `session_type` ENUM('chat', 'note', 'image') NOT NULL,
    `create_time` BIGINT NOT NULL,

    UNIQUE INDEX `sessions_session_id_key`(`session_id`),
    INDEX `sessions_user_id_idx`(`user_id`),
    INDEX `sessions_session_type_idx`(`session_type`),
    INDEX `sessions_user_id_session_type_idx`(`user_id`, `session_type`),
    INDEX `sessions_create_time_idx`(`create_time`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_data` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(30) NOT NULL,
    `session_id` VARCHAR(50) NOT NULL,
    `request_text` MEDIUMTEXT NOT NULL,
    `response_text` MEDIUMTEXT NOT NULL,
    `model` VARCHAR(100) NULL,
    `response_id` VARCHAR(100) NULL,
    `is_collect` BOOLEAN NOT NULL DEFAULT false,
    `collection_time` BIGINT NULL,
    `create_time` BIGINT NOT NULL,

    UNIQUE INDEX `chat_data_response_id_key`(`response_id`),
    INDEX `chat_data_user_id_idx`(`user_id`),
    INDEX `chat_data_session_id_idx`(`session_id`),
    INDEX `chat_data_create_time_idx`(`create_time`),
    INDEX `chat_data_session_id_create_time_idx`(`session_id`, `create_time`),
    INDEX `chat_data_user_id_is_collect_idx`(`user_id`, `is_collect`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `prompt_type` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(30) NOT NULL,
    `type_name` VARCHAR(255) NOT NULL,
    `prompt_type_id` VARCHAR(255) NOT NULL,
    `create_time` BIGINT NULL,

    UNIQUE INDEX `prompt_type_prompt_type_id_key`(`prompt_type_id`),
    INDEX `prompt_type_user_id_idx`(`user_id`),
    UNIQUE INDEX `prompt_type_user_id_type_name_key`(`user_id`, `type_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `my_prompt` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(30) NOT NULL,
    `prompt_type_id` VARCHAR(255) NOT NULL,
    `prompt_id` VARCHAR(255) NOT NULL,
    `title` TEXT NOT NULL,
    `prompt` TEXT NOT NULL,
    `create_time` BIGINT NOT NULL,
    `usage_count` INTEGER NOT NULL DEFAULT 0,
    `last_used_time` BIGINT NULL,

    UNIQUE INDEX `my_prompt_prompt_id_key`(`prompt_id`),
    INDEX `my_prompt_user_id_idx`(`user_id`),
    INDEX `my_prompt_prompt_type_id_idx`(`prompt_type_id`),
    INDEX `my_prompt_create_time_idx`(`create_time`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(30) NOT NULL,
    `note_id` VARCHAR(255) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `content` LONGTEXT NULL,
    `session_id` VARCHAR(50) NOT NULL,
    `created_time` BIGINT NOT NULL,
    `updated_time` BIGINT NOT NULL,
    `is_deleted` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `notes_note_id_key`(`note_id`),
    INDEX `notes_user_id_idx`(`user_id`),
    INDEX `notes_session_id_idx`(`session_id`),
    INDEX `notes_is_deleted_idx`(`is_deleted`),
    INDEX `notes_user_id_is_deleted_idx`(`user_id`, `is_deleted`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_data` ADD CONSTRAINT `chat_data_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_data` ADD CONSTRAINT `chat_data_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`session_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `prompt_type` ADD CONSTRAINT `prompt_type_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `my_prompt` ADD CONSTRAINT `my_prompt_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `my_prompt` ADD CONSTRAINT `my_prompt_prompt_type_id_fkey` FOREIGN KEY (`prompt_type_id`) REFERENCES `prompt_type`(`prompt_type_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notes` ADD CONSTRAINT `notes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notes` ADD CONSTRAINT `notes_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`session_id`) ON DELETE CASCADE ON UPDATE CASCADE;
