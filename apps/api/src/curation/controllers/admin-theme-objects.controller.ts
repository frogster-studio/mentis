import {
  type AdminThemeObjectImportQuery,
  type AdminThemeObjectListResponse,
  type AdminThemeObjectResponse,
  adminThemeObjectIdSchema,
  adminThemeObjectImportQuerySchema,
} from "@mentis/contracts/admin";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { EditorGuard } from "../../auth/editor.guard";
import { AuthenticatedThrottlerGuard } from "../../common/rate-limit.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { ThemeObjectService } from "../services/theme-object.service";

@Controller("admin/theme-objects")
@UseGuards(EditorGuard, AuthenticatedThrottlerGuard)
export class AdminThemeObjectsController {
  constructor(private readonly themeObjectService: ThemeObjectService) {}

  @Get()
  list(): Promise<AdminThemeObjectListResponse> {
    return this.themeObjectService.listThemeObjects();
  }

  // The body is the raw file, read by the parser CurationModule scopes to this route.
  @Post()
  importFile(
    @Query(new ZodValidationPipe(adminThemeObjectImportQuerySchema))
    { name }: AdminThemeObjectImportQuery,
    @Body() file: unknown,
  ): Promise<AdminThemeObjectResponse> {
    return this.themeObjectService.importThemeObject(name, file);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("id", new ZodValidationPipe(adminThemeObjectIdSchema)) id: string): Promise<void> {
    return this.themeObjectService.deleteThemeObject(id);
  }
}
