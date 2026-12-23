import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { TestProject } from 'vitest/node';

export default async function setup(project: TestProject) {
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  project.provide('mongoUri', server.getUri());
  return () => server.stop();
}
declare module 'vitest' {
  interface ProvidedContext {
    mongoUri: string;
  }
}
