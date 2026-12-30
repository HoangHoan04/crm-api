import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2Calendar1798632348646 implements MigrationInterface {
  name = 'V2Calendar1798632348646';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "calendar_accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "employeeId" uuid NOT NULL, "provider" character varying(10) NOT NULL, "email" character varying(255) NOT NULL DEFAULT '', "credentials" text, "activityTypes" jsonb NOT NULL DEFAULT '["meeting","visit","call"]', "status" character varying(10) NOT NULL DEFAULT 'connected', "lastError" character varying(500), "lastPullAt" TIMESTAMP WITH TIME ZONE, "lastSyncAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_1a9f1dbccd7c2f384943e11d90" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_4e3b6b859612c0372dfd0e2fab" CHECK ("provider" IN ('google','outlook')), CONSTRAINT "PK_982e199babbc2c4304722ca279e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_541d60cd816e48c5dd4bcdf149" ON "calendar_accounts"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_calendar_accounts_employee" ON "calendar_accounts"  ("employeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "calendar_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "accountId" uuid NOT NULL, "activityId" uuid NOT NULL, "externalId" character varying(500), "hash" character varying(64) NOT NULL DEFAULT '', "startAt" TIMESTAMP WITH TIME ZONE, "endAt" TIMESTAMP WITH TIME ZONE, "removed" boolean NOT NULL DEFAULT false, CONSTRAINT "CHK_17bd73f98fc0eb413bdf3a217b" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_faf5391d232322a87cdd1c6f30c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6932539d8163713543384b5fea" ON "calendar_events"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_calendar_events_external" ON "calendar_events"  ("accountId", "externalId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_calendar_events_activity" ON "calendar_events"  ("accountId", "activityId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "calendar_accounts" ADD CONSTRAINT "FK_f74fbef757bc368d19e36bf84b3" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "calendar_accounts" DROP CONSTRAINT "FK_f74fbef757bc368d19e36bf84b3"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_calendar_events_activity"`);
    await queryRunner.query(`DROP INDEX "public"."ix_calendar_events_external"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6932539d8163713543384b5fea"`);
    await queryRunner.query(`DROP TABLE "calendar_events"`);
    await queryRunner.query(`DROP INDEX "public"."ux_calendar_accounts_employee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_541d60cd816e48c5dd4bcdf149"`);
    await queryRunner.query(`DROP TABLE "calendar_accounts"`);
  }
}
