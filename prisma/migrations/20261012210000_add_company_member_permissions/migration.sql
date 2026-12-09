-- AlterTable
ALTER TABLE `CompanyMember` ADD COLUMN `canMarkConfidential` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canReallocateTasks` BOOLEAN NOT NULL DEFAULT false;

-- Migrate TEAM_LEADER users to STAFF
UPDATE `User` SET `role` = 'STAFF' WHERE `role` = 'TEAM_LEADER';
UPDATE `CompanyMember` SET `role` = 'STAFF' WHERE `role` = 'TEAM_LEADER';

-- Backfill MANAGER and COMPANY_ADMIN members with automatic permissions
UPDATE `CompanyMember` SET `canMarkConfidential` = true, `canReallocateTasks` = true
WHERE `role` IN ('MANAGER', 'COMPANY_ADMIN');
