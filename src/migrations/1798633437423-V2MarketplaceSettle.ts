import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2MarketplaceSettle1798633437423 implements MigrationInterface {
  name = 'V2MarketplaceSettle1798633437423';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "marketplace_connections" ADD "autoSettle" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_connections" ADD "lastSettleAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_connections" ADD "settleError" character varying(500)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "marketplace_connections" DROP COLUMN "settleError"`);
    await queryRunner.query(`ALTER TABLE "marketplace_connections" DROP COLUMN "lastSettleAt"`);
    await queryRunner.query(`ALTER TABLE "marketplace_connections" DROP COLUMN "autoSettle"`);
  }
}
