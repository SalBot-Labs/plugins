import { DatabaseSync, backup } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Config } from "./config.js";

export class Warehouse {
  readonly db: DatabaseSync;
  readonly directory: string;

  constructor(config: Config) {
    mkdirSync(config.dataDir, { recursive: true });
    this.directory = join(realpathSync(config.dataDir), config.warehouse);
    mkdirSync(this.directory, { recursive: true });
    if (resolve(realpathSync(this.directory)) !== resolve(this.directory))
      throw new Error("Thư mục kho không được là liên kết ra bên ngoài.");
    this.db = new DatabaseSync(join(this.directory, "warehouse.sqlite"), {
      timeout: 5000,
    });
    try {
      const version = String(
        this.get("SELECT sqlite_version() AS version")!.version,
      )
        .split(".")
        .map(Number);
      if (
        version[0] < 3 ||
        (version[0] === 3 &&
          (version[1] < 51 || (version[1] === 51 && version[2] < 3)))
      )
        throw new Error(
          "Insights cần SQLite 3.51.3 trở lên. Hãy dùng runtime Node được hỗ trợ.",
        );
      this.db.exec(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;",
      );
      const schema = Number(this.get("PRAGMA user_version")!.user_version);
      if (schema > 1)
        throw new Error(
          "Kho này được tạo bởi bản Insights mới hơn. Hãy cập nhật plugin.",
        );
      if (schema === 0)
        this.transaction(() => {
          if (Number(this.get("PRAGMA user_version")!.user_version) === 0)
            this.db.exec(
              readFileSync(
                new URL("../migrations/0001_schema.sql", import.meta.url),
                "utf8",
              ),
            );
        });
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  run(sql: string, ...values: SQLInputValue[]) {
    return this.db.prepare(sql).run(...values);
  }
  get(
    sql: string,
    ...values: SQLInputValue[]
  ): Record<string, unknown> | undefined {
    return this.db.prepare(sql).get(...values);
  }
  all(sql: string, ...values: SQLInputValue[]): Record<string, unknown>[] {
    return this.db.prepare(sql).all(...values);
  }

  transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  async backup() {
    const directory = join(this.directory, "backups");
    mkdirSync(directory, { recursive: true });
    const path = join(
      directory,
      `warehouse-${Date.now()}-${randomUUID().slice(0, 8)}.sqlite`,
    );
    await backup(this.db, path);
    return { path };
  }

  close() {
    this.db.close();
  }
}
