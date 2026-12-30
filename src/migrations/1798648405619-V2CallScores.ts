import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2CallScores1798648405619 implements MigrationInterface {
  name = 'V2CallScores1798648405619';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "call_scores" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "callId" uuid NOT NULL, "status" character varying(10) NOT NULL, "source" character varying(10) NOT NULL, "score" integer, "criteria" jsonb, "summary" text, "advice" jsonb, "sentiment" character varying(10), "transcript" text, "error" character varying(500), "attempts" integer NOT NULL DEFAULT '1', CONSTRAINT "CHK_6d1ee687baf81a228e6fc84804" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_86d851ca1dcab97eafa2e5cc549" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7bdc9109ce8aab0261b21fc1fd" ON "call_scores"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_call_scores_call" ON "call_scores"  ("callId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "call_scores" ADD CONSTRAINT "FK_4626261ba3b8cfb63702d64086f" FOREIGN KEY ("callId") REFERENCES "calls"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "call_scores" DROP CONSTRAINT "FK_4626261ba3b8cfb63702d64086f"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_call_scores_call"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7bdc9109ce8aab0261b21fc1fd"`);
    await queryRunner.query(`DROP TABLE "call_scores"`);
  }
}
