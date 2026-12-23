import { DataSource } from "typeorm";

// Resolves the entities exactly as TypeORM does, without a database to connect to.
export class MetadataDataSource extends DataSource {
  override buildMetadatas(): Promise<void> {
    return super.buildMetadatas();
  }
}
