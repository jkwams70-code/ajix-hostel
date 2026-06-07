declare module 'better-sqlite3' {
  interface DatabaseOptions {
    readonly readonly?: boolean;
    readonly fileMustExist?: boolean;
    readonly memory?: boolean;
    readonly timeout?: number;
    readonly verbose?: (message: string) => void;
  }

  interface Statement {
    bind(...params: unknown[]): Statement;
    run(...params: unknown[]): RunResult;
    get<T = unknown>(...params: unknown[]): T;
    all<T = unknown>(...params: unknown[]): T[];
    iterate<T = unknown>(...params: unknown[]): IterableIterator<T>;
    pluck(): Statement;
    raw(): Statement;
    columns(): Array<{ name: string; column: string; table: string }>; 
    safeIntegers(toggle?: boolean): Statement;
    defaultSafeIntegers(toggle?: boolean): Statement;
    pragma(pragma: string, options?: { simple?: boolean } | string): unknown;
  }

  interface RunResult {
    readonly changes: number;
    readonly lastInsertRowid: number;
  }

  class Database {
    constructor(filename: string, options?: DatabaseOptions);
    prepare(sql: string): Statement;
    transaction<T extends (...args: unknown[]) => unknown>(fn: T): T;
    close(): void;
    pragma(pragma: string): unknown;
  }
  export default Database;
}
