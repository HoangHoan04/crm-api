import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2QuotationLink1798631487808 implements MigrationInterface {
  name = 'V2QuotationLink1798631487808';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "quotation_links" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "quotationId" uuid NOT NULL, "token" character varying(64) NOT NULL, "viewCount" integer NOT NULL DEFAULT '0', "firstViewedAt" TIMESTAMP WITH TIME ZONE, "lastViewedAt" TIMESTAMP WITH TIME ZONE, "decision" character varying(10), "decidedAt" TIMESTAMP WITH TIME ZONE, "decidedName" character varying(255), "decidedFrom" character varying(500), CONSTRAINT "CHK_02ce7bf8466e49af017dc3e78c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_9d3cb2e2ed3ecef1ea4c6a4684e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ca2e63cba4d53f6db13c5d82fd" ON "quotation_links"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_quotation_links_quotation" ON "quotation_links"  ("quotationId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_quotation_links_token" ON "quotation_links"  ("token") `,
    );
    await queryRunner.query(
      `CREATE TABLE "quotation_comments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "quotationId" uuid NOT NULL, "side" character varying(10) NOT NULL, "authorName" character varying(255) NOT NULL, "text" text NOT NULL, CONSTRAINT "CHK_730c2688e92f707f6e3535c855" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_60682aab71204a648535c245fe" CHECK ("side" IN ('customer','staff')), CONSTRAINT "PK_130f57aea9549e038fa251cf1ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f18e0126d8755d0033143e6eeb" ON "quotation_comments"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_quotation_comments_quotation" ON "quotation_comments"  ("quotationId", "createdDate") `,
    );
    await queryRunner.query(
      `ALTER TABLE "quotation_links" ADD CONSTRAINT "FK_76d0463ed167fabdd9e60629e3d" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "quotation_links" DROP CONSTRAINT "FK_76d0463ed167fabdd9e60629e3d"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_quotation_comments_quotation"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f18e0126d8755d0033143e6eeb"`);
    await queryRunner.query(`DROP TABLE "quotation_comments"`);
    await queryRunner.query(`DROP INDEX "public"."ux_quotation_links_token"`);
    await queryRunner.query(`DROP INDEX "public"."ux_quotation_links_quotation"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ca2e63cba4d53f6db13c5d82fd"`);
    await queryRunner.query(`DROP TABLE "quotation_links"`);
  }
}
