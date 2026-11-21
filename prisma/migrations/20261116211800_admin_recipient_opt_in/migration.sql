-- Existing recipient values are not treated as owner-approved configuration.
ALTER TABLE "PlatformConfig"
ADD COLUMN "recipientConfiguredByAdmin" BOOLEAN NOT NULL DEFAULT false;
