-- CreateEnum
CREATE TYPE "InternshipStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'EXTENDED', 'COMPLETED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "DailyActivityStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESUBMITTED');

-- CreateEnum
CREATE TYPE "ActivityReviewDecision" AS ENUM ('APPROVED', 'REJECTED', 'REVISION_REQUESTED');

-- CreateTable
CREATE TABLE "interns" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "company_membership_id" UUID NOT NULL,
    "branch_id" UUID,
    "intern_code" TEXT NOT NULL,
    "department" TEXT,
    "educational_institution" TEXT,
    "programme" TEXT,
    "phone" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "interns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internships" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "intern_id" UUID NOT NULL,
    "branch_id" UUID,
    "supervisor_membership_id" UUID,
    "internship_type" TEXT NOT NULL DEFAULT 'ACADEMIC',
    "title" TEXT NOT NULL,
    "objectives" JSONB,
    "status" "InternshipStatus" NOT NULL DEFAULT 'ACTIVE',
    "start_date" DATE NOT NULL,
    "expected_end_date" DATE NOT NULL,
    "actual_end_date" DATE,
    "termination_reason" TEXT,
    "completion_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "internships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intern_daily_activities" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "internship_id" UUID NOT NULL,
    "intern_id" UUID NOT NULL,
    "branch_id" UUID,
    "activity_date" DATE NOT NULL,
    "activities_performed" TEXT NOT NULL,
    "skills_acquired" TEXT,
    "challenges" TEXT,
    "solutions" TEXT,
    "remarks" TEXT,
    "status" "DailyActivityStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMPTZ(6),
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "intern_daily_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intern_activity_reviews" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "reviewer_membership_id" UUID NOT NULL,
    "decision" "ActivityReviewDecision" NOT NULL,
    "feedback" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "intern_activity_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intern_evaluations" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "internship_id" UUID NOT NULL,
    "evaluator_membership_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "criteria_scores" JSONB NOT NULL,
    "overall_score" DOUBLE PRECISION,
    "summary_feedback" TEXT NOT NULL,
    "is_final" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "intern_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "interns_intern_code_key" ON "interns"("intern_code");

-- CreateIndex
CREATE INDEX "interns_company_id_branch_id_idx" ON "interns"("company_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "interns_company_id_company_membership_id_key" ON "interns"("company_id", "company_membership_id");

-- CreateIndex
CREATE INDEX "internships_company_id_status_idx" ON "internships"("company_id", "status");

-- CreateIndex
CREATE INDEX "internships_intern_id_idx" ON "internships"("intern_id");

-- CreateIndex
CREATE INDEX "internships_supervisor_membership_id_idx" ON "internships"("supervisor_membership_id");

-- CreateIndex
CREATE INDEX "intern_daily_activities_company_id_internship_id_activity_d_idx" ON "intern_daily_activities"("company_id", "internship_id", "activity_date");

-- CreateIndex
CREATE INDEX "intern_activity_reviews_activity_id_created_at_idx" ON "intern_activity_reviews"("activity_id", "created_at");

-- CreateIndex
CREATE INDEX "intern_evaluations_company_id_internship_id_idx" ON "intern_evaluations"("company_id", "internship_id");

-- AddForeignKey
ALTER TABLE "interns" ADD CONSTRAINT "interns_branch_id_company_id_fkey" FOREIGN KEY ("branch_id", "company_id") REFERENCES "branches"("id", "company_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_intern_id_fkey" FOREIGN KEY ("intern_id") REFERENCES "interns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intern_daily_activities" ADD CONSTRAINT "intern_daily_activities_internship_id_fkey" FOREIGN KEY ("internship_id") REFERENCES "internships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intern_daily_activities" ADD CONSTRAINT "intern_daily_activities_intern_id_fkey" FOREIGN KEY ("intern_id") REFERENCES "interns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intern_activity_reviews" ADD CONSTRAINT "intern_activity_reviews_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "intern_daily_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intern_evaluations" ADD CONSTRAINT "intern_evaluations_internship_id_fkey" FOREIGN KEY ("internship_id") REFERENCES "internships"("id") ON DELETE CASCADE ON UPDATE CASCADE;
