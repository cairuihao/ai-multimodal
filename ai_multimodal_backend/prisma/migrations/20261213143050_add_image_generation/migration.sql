-- CreateTable
CREATE TABLE `image_generation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(30) NOT NULL,
    `session_id` VARCHAR(50) NOT NULL,
    `generation_id` VARCHAR(100) NOT NULL,
    `prompt` TEXT NOT NULL,
    `image_num` INTEGER NOT NULL DEFAULT 1,
    `size` VARCHAR(50) NOT NULL,
    `image_url` JSON NULL,
    `style` VARCHAR(50) NULL,
    `model` VARCHAR(100) NULL,
    `created_time` BIGINT NOT NULL DEFAULT 1700000000000,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `image_generation_generation_id_key`(`generation_id`),
    INDEX `image_generation_user_id_idx`(`user_id`),
    INDEX `image_generation_session_id_idx`(`session_id`),
    INDEX `image_generation_created_time_idx`(`created_time`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `image_generation` ADD CONSTRAINT `image_generation_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `image_generation` ADD CONSTRAINT `image_generation_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`session_id`) ON DELETE CASCADE ON UPDATE CASCADE;
