-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "address" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "working_schedule" JSONB;

-- CreateTable
CREATE TABLE "branch_locations" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "geofence_radius_meters" INTEGER NOT NULL DEFAULT 100,
    "timezone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "branch_locations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "branch_locations_company_id_branch_id_idx" ON "branch_locations"("company_id", "branch_id");

-- AddForeignKey
ALTER TABLE "branch_locations" ADD CONSTRAINT "branch_locations_branch_id_company_id_fkey" FOREIGN KEY ("branch_id", "company_id") REFERENCES "branches"("id", "company_id") ON DELETE CASCADE ON UPDATE CASCADE;
