import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { raw } from "express";
import { ConfigModule } from "../../_config/config.module";
import { AnecdoteEntity } from "../../_database/entities/anecdote.entity";
import { CategoryEntity } from "../../_database/entities/category.entity";
import { QuestionEntity } from "../../_database/entities/question.entity";
import { ThemeEntity } from "../../_database/entities/theme.entity";
import { ThemeObjectEntity } from "../../_database/entities/theme-object.entity";
import { AdminAnecdotesController } from "../controllers/admin-anecdotes.controller";
import { AdminCategoriesController } from "../controllers/admin-categories.controller";
import { AdminQuestionsController } from "../controllers/admin-questions.controller";
import { AdminThemeObjectsController } from "../controllers/admin-theme-objects.controller";
import { AdminThemesController } from "../controllers/admin-themes.controller";
import { CurationRepository } from "../repositories/curation.repository";
import { AnecdoteImageService } from "../services/anecdote-image.service";
import { CurationService } from "../services/curation.service";
import { ThemeImageService } from "../services/theme-image.service";
import { ThemeObjectService } from "../services/theme-object.service";

export const ANECDOTE_IMAGE_BODY_LIMIT = 204_800;
// 4 MiB, because Vercel refuses a request above about 4.5 MB.
export const THEME_OBJECT_BODY_LIMIT = 4_194_304;

// An image route reads raw bytes, whatever their label: the file's own header decides.
const rawImage = (limit: number) => raw({ type: () => true, limit });

// Catalog curation — the /admin surface, EditorGuard-bound on every route.
@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      AnecdoteEntity,
      CategoryEntity,
      QuestionEntity,
      ThemeEntity,
      ThemeObjectEntity,
    ]),
  ],
  controllers: [
    AdminAnecdotesController,
    AdminCategoriesController,
    AdminQuestionsController,
    AdminThemeObjectsController,
    AdminThemesController,
  ],
  providers: [
    AnecdoteImageService,
    CurationRepository,
    CurationService,
    ThemeImageService,
    ThemeObjectService,
  ],
})
export class CurationModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(rawImage(ANECDOTE_IMAGE_BODY_LIMIT))
      .forRoutes({ path: "admin/anecdotes/:id/image", method: RequestMethod.PUT });
    consumer
      .apply(rawImage(THEME_OBJECT_BODY_LIMIT))
      .forRoutes({ path: "admin/theme-objects", method: RequestMethod.POST });
  }
}
