-- CreateTable
CREATE TABLE `SuperAdmin` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `profileImage` VARCHAR(191) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `SuperAdmin_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migrate existing SUPER_ADMIN users to SuperAdmin table (if any)
INSERT IGNORE INTO `SuperAdmin` (`id`, `email`, `name`, `profileImage`, `lastLoginAt`, `createdAt`, `updatedAt`)
SELECT `id`, `email`, `name`, `profileImage`, `lastLoginAt`, `createdAt`, `updatedAt`
FROM `User`
WHERE `role` = 'SUPER_ADMIN';

-- AlterTable TeamMember: add isLeader
ALTER TABLE `TeamMember` ADD COLUMN `isLeader` BOOLEAN NOT NULL DEFAULT false;

-- Migrate existing Team.managerId to TeamMember with isLeader = true
INSERT INTO `TeamMember` (`userId`, `teamId`, `isLeader`)
SELECT `managerId`, `id`, true
FROM `Team`
WHERE `managerId` IS NOT NULL
ON DUPLICATE KEY UPDATE `isLeader` = true;

-- DropForeignKey from Team
ALTER TABLE `Team` DROP FOREIGN KEY `Team_managerId_fkey`;

-- DropColumn managerId from Team
ALTER TABLE `Team` DROP COLUMN `managerId`;

-- Migrate roles STAFF / ADMIN to USER in User and CompanyMember
UPDATE `User` SET `role` = 'USER' WHERE `role` IN ('STAFF', 'ADMIN');
UPDATE `CompanyMember` SET `role` = 'USER' WHERE `role` IN ('STAFF', 'ADMIN');
ALTER TABLE `CompanyMember` MODIFY `role` VARCHAR(191) NOT NULL DEFAULT 'USER';
