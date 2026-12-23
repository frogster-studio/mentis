import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { type DeepPartial, In, Repository } from "typeorm";
import { AnecdoteEntity } from "../../_database/entities/anecdote.entity";
import { CategoryEntity } from "../../_database/entities/category.entity";
import { QuestionEntity } from "../../_database/entities/question.entity";
import { ThemeEntity } from "../../_database/entities/theme.entity";
import { ThemeObjectEntity } from "../../_database/entities/theme-object.entity";

// An aggregate composes its entity rather than restating it: only the computed columns are named.
export interface CuratedTheme {
  entity: ThemeEntity;
  questionCount: number;
  readyQuestionCount: number;
}

@Injectable()
export class CurationRepository {
  constructor(
    @InjectRepository(CategoryEntity) private readonly categories: Repository<CategoryEntity>,
    @InjectRepository(ThemeEntity) private readonly themes: Repository<ThemeEntity>,
    @InjectRepository(QuestionEntity) private readonly questions: Repository<QuestionEntity>,
    @InjectRepository(AnecdoteEntity) private readonly anecdotes: Repository<AnecdoteEntity>,
    @InjectRepository(ThemeObjectEntity)
    private readonly themeObjects: Repository<ThemeObjectEntity>,
  ) {}

  listCategories(): Promise<CategoryEntity[]> {
    return this.categories.find({ order: { createdAt: "DESC", id: "DESC" } });
  }

  // Curation reads the Catalog whole, staged or not — both counts feed the dashboard's modals.
  async listThemes(): Promise<CuratedTheme[]> {
    const themes = await this.themes.find({
      relations: { themeObjects: true },
      order: { createdAt: "DESC", id: "DESC" },
    });
    // Counted apart: joining the Theme Objects here would count each Question once per association.
    const counts = await this.questions
      .createQueryBuilder("question")
      .select("question.themeId", "themeId")
      .addSelect("count(*)", "questionCount")
      .addSelect("count(*) filter (where question.readyToBePublished)", "readyQuestionCount")
      .groupBy("question.themeId")
      .getRawMany<{ themeId: string; questionCount: string; readyQuestionCount: string }>();
    const countsByTheme = new Map(counts.map((count) => [count.themeId, count]));

    return themes.map((entity) => ({
      entity,
      questionCount: Number(countsByTheme.get(entity.id)?.questionCount ?? 0),
      readyQuestionCount: Number(countsByTheme.get(entity.id)?.readyQuestionCount ?? 0),
    }));
  }

  async createCategory(category: DeepPartial<CategoryEntity>): Promise<CategoryEntity> {
    const created = this.categories.create(category);
    // Two names slugify to one key often enough that the collision is the Editor's, not a crash.
    const alreadyExists = await this.categories.existsBy({ slug: created.slug });

    if (alreadyExists) {
      throw new ConflictException({ message: `A Category is already named ${created.name}` });
    }

    return this.categories.save(created);
  }

  async updateCategory(category: DeepPartial<CategoryEntity>): Promise<CategoryEntity | null> {
    const merged = await this.categories.preload(category);
    return merged === undefined ? null : this.categories.save(merged);
  }

  // Postgres RESTRICT is the backstop; asking first is what makes an orphaning delete a 409.
  async deleteCategory(id: string): Promise<boolean> {
    const stillHasThemes = await this.themes.existsBy({ categoryId: id });

    if (stillHasThemes) {
      throw new ConflictException({ message: `Category ${id} still holds Themes` });
    }

    const { affected } = await this.categories.delete({ id });
    return (affected ?? 0) > 0;
  }

  async createTheme(theme: DeepPartial<ThemeEntity>): Promise<ThemeEntity> {
    const created = this.themes.create(theme);
    const alreadyExists = await this.themes.existsBy({ slug: created.slug });

    if (alreadyExists) {
      throw new ConflictException({ message: `A Theme is already named ${created.name}` });
    }

    await this.refuseUnknownCategory(created.categoryId);
    created.themeObjects = await this.stillStored(theme.themeObjects ?? []);
    return this.themes.save(created);
  }

  findTheme(id: string): Promise<ThemeEntity | null> {
    return this.themes.findOne({ where: { id }, relations: { themeObjects: true } });
  }

  isImageReferenced(path: string): Promise<boolean> {
    return this.themes.existsBy([{ image: path }, { wideImage: path }]);
  }

  async updateTheme(
    theme: DeepPartial<ThemeEntity>,
    expected?: ThemeEntity,
  ): Promise<ThemeEntity | null> {
    return this.themes.manager.transaction(async (manager) => {
      const themes = manager.getRepository(ThemeEntity);
      const stored = await themes.findOne({
        where: { id: theme.id },
        lock: { mode: "pessimistic_write" },
      });
      if (stored === null) return null;
      if (expected && stored.image !== expected.image) {
        throw new ConflictException({
          message: "L’image a changé. Rechargez le thème avant de réessayer.",
        });
      }
      if (expected && stored.updatedAt.getTime() !== expected.updatedAt.getTime()) {
        throw new ConflictException({
          message: "Le thème a changé. Rechargez-le avant de réessayer.",
        });
      }
      const merged = themes.merge(stored, theme);
      await this.refuseUnknownCategory(merged.categoryId);
      if (theme.themeObjects !== undefined) {
        merged.themeObjects = await this.stillStored(theme.themeObjects);
      }
      await themes.save(merged);
      return themes.findOne({ where: { id: merged.id }, relations: { themeObjects: true } });
    });
  }

  // Another tab can delete a Theme Object the form still lists: the write goes on without it.
  private stillStored(
    themeObjects: DeepPartial<ThemeObjectEntity>[],
  ): Promise<ThemeObjectEntity[]> {
    return this.themeObjects.findBy({ id: In(themeObjects.map(({ id }) => id)) });
  }

  // Another tab can drop the Category a write names between the column's load and the save.
  private async refuseUnknownCategory(categoryId: string): Promise<void> {
    const stillExists = await this.categories.existsBy({ id: categoryId });

    if (!stillExists) {
      throw new BadRequestException({
        message: "This Theme names a Category that no longer exists",
      });
    }
  }

  // The switch names no Category, so staging skips the integrity read an authoring write owes.
  async stageTheme(theme: DeepPartial<ThemeEntity>): Promise<ThemeEntity | null> {
    const merged = await this.themes.preload(theme);
    if (merged === undefined) return null;
    await this.themes.save(merged);
    return this.findTheme(merged.id);
  }

  // The Question relation is CASCADE, so Postgres takes the Theme's Questions with it.
  async deleteTheme(id: string): Promise<boolean> {
    const { affected } = await this.themes.delete({ id });
    return (affected ?? 0) > 0;
  }

  createQuestion(question: DeepPartial<QuestionEntity>): Promise<QuestionEntity> {
    return this.questions.save(this.questions.create(question));
  }

  // preload merges onto the stored row, so an authoring save never touches what it left out.
  async updateQuestion(question: DeepPartial<QuestionEntity>): Promise<QuestionEntity | null> {
    const merged = await this.questions.preload(question);
    return merged === undefined ? null : this.questions.save(merged);
  }

  async deleteQuestion(id: string): Promise<boolean> {
    const { affected } = await this.questions.delete({ id });
    return (affected ?? 0) > 0;
  }

  listQuestions(themeId: string | undefined): Promise<QuestionEntity[]> {
    return this.questions.find({
      where: themeId === undefined ? {} : { themeId },
      order: { createdAt: "DESC", id: "DESC" },
    });
  }

  listAnecdotes(): Promise<AnecdoteEntity[]> {
    return this.anecdotes.find({ order: { createdAt: "DESC", id: "DESC" } });
  }

  createAnecdote(anecdote: DeepPartial<AnecdoteEntity>): Promise<AnecdoteEntity> {
    return this.anecdotes.save(this.anecdotes.create(anecdote));
  }

  findAnecdote(id: string): Promise<AnecdoteEntity | null> {
    return this.anecdotes.findOneBy({ id });
  }

  async updateAnecdote(anecdote: DeepPartial<AnecdoteEntity>): Promise<AnecdoteEntity | null> {
    const merged = await this.anecdotes.preload(anecdote);
    return merged === undefined ? null : this.anecdotes.save(merged);
  }

  async deleteAnecdote(id: string): Promise<boolean> {
    const { affected } = await this.anecdotes.delete({ id });
    return (affected ?? 0) > 0;
  }

  listThemeObjects(): Promise<ThemeObjectEntity[]> {
    return this.themeObjects.find();
  }

  createThemeObject(themeObject: DeepPartial<ThemeObjectEntity>): Promise<ThemeObjectEntity> {
    return this.themeObjects.save(this.themeObjects.create(themeObject));
  }

  findThemeObject(id: string): Promise<ThemeObjectEntity | null> {
    return this.themeObjects.findOneBy({ id });
  }

  // The association is CASCADE, so Postgres drops the Theme Object from its Themes, never a Theme.
  async deleteThemeObject(id: string): Promise<boolean> {
    const { affected } = await this.themeObjects.delete({ id });
    return (affected ?? 0) > 0;
  }
}
