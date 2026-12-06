import { MigrationInterface, QueryRunner } from "typeorm";

export class AddWideImageToThemes1796462190261 implements MigrationInterface {
  name = "AddWideImageToThemes1796462190261";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "themes" ADD "wide_image" character varying(255)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "themes" DROP COLUMN "wide_image"`);
  }
}
