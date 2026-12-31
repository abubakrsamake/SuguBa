-- The hybrid delivery confirmation flow replaces customer OTP entirely.
ALTER TABLE "orders"
  DROP COLUMN IF EXISTS "deliveryOtpHash",
  DROP COLUMN IF EXISTS "deliveryOtpExpiresAt",
  DROP COLUMN IF EXISTS "deliveryOtpRequestedAt",
  DROP COLUMN IF EXISTS "deliveryOtpAttempts",
  DROP COLUMN IF EXISTS "deliveryOtpVerifiedAt",
  DROP COLUMN IF EXISTS "deliveryConfirmationMethod";

DROP TYPE IF EXISTS "DeliveryConfirmationMethod";
