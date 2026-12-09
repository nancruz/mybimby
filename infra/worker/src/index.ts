import { type CatalogBucket, type Env, handle } from "./handler.ts";

interface WorkerEnv extends Omit<Env, "CATALOG"> {
  CATALOG: CatalogBucket;
}

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handle(request, env);
  },
};
