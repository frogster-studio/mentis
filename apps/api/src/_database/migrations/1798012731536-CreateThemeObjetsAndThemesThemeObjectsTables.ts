import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateThemeObjetsAndThemesThemeObjectsTables1798012731536
  implements MigrationInterface
{
  name = "CreateThemeObjetsAndThemesThemeObjectsTables1798012731536";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "theme_objects" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(255) NOT NULL, "image" character varying(255) NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_98f64c1b56ba9272ca2ca5c037a" UNIQUE ("name"), CONSTRAINT "PK_54aa964c63dbe9f00efffd2ad5a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "themes_theme_objects" ("theme_id" uuid NOT NULL, "theme_object_id" uuid NOT NULL, CONSTRAINT "PK_de663a5dfc191df15e4d524581d" PRIMARY KEY ("theme_id", "theme_object_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ce0dc7376decdaab19e7a11b29" ON "themes_theme_objects"  ("theme_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_56614c9a52a94cec5b41508613" ON "themes_theme_objects"  ("theme_object_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "themes_theme_objects" ADD CONSTRAINT "FK_ce0dc7376decdaab19e7a11b290" FOREIGN KEY ("theme_id") REFERENCES "themes"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "themes_theme_objects" ADD CONSTRAINT "FK_56614c9a52a94cec5b415086133" FOREIGN KEY ("theme_object_id") REFERENCES "theme_objects"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "themes_theme_objects" DROP CONSTRAINT "FK_56614c9a52a94cec5b415086133"`,
    );
    await queryRunner.query(
      `ALTER TABLE "themes_theme_objects" DROP CONSTRAINT "FK_ce0dc7376decdaab19e7a11b290"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_56614c9a52a94cec5b41508613"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ce0dc7376decdaab19e7a11b29"`);
    await queryRunner.query(`DROP TABLE "themes_theme_objects"`);
    await queryRunner.query(`DROP TABLE "theme_objects"`);
  }
}
