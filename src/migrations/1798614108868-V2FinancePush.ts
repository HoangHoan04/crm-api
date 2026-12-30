import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2FinancePush1798614108868 implements MigrationInterface {
  name = 'V2FinancePush1798614108868';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "web_push_subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "userId" uuid NOT NULL, "endpoint" character varying(1000) NOT NULL, "p256dh" character varying(200) NOT NULL, "auth" character varying(100) NOT NULL, CONSTRAINT "CHK_89c930f89c4ec4ea308ae6057f" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_8fdd353125d839be247dfdd8caa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_97909e2bd97a5d500aea9221a7" ON "web_push_subscriptions"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_web_push_user" ON "web_push_subscriptions"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_web_push_endpoint" ON "web_push_subscriptions"  ("endpoint") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(`ALTER TABLE "invoices" ADD "adjustmentType" character varying(20)`);
    await queryRunner.query(`ALTER TABLE "invoices" ADD "adjustmentReason" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "invoices" ADD "replacedById" uuid`);
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "CHK_821c3ee9a34906b683da438526" CHECK ("adjustmentType" IS NULL OR "originalInvoiceId" IS NOT NULL)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "CHK_821c3ee9a34906b683da438526"`,
    );
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "replacedById"`);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "adjustmentReason"`);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "adjustmentType"`);
    await queryRunner.query(`DROP INDEX "public"."ux_web_push_endpoint"`);
    await queryRunner.query(`DROP INDEX "public"."ix_web_push_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_97909e2bd97a5d500aea9221a7"`);
    await queryRunner.query(`DROP TABLE "web_push_subscriptions"`);
  }
}
