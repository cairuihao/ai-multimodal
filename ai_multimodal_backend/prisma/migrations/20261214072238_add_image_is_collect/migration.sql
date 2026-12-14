-- AlterTable
ALTER TABLE `image_generation` ADD COLUMN `is_collect` INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX `image_generation_user_id_is_collect_idx` ON `image_generation`(`user_id`, `is_collect`);
