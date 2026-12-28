import { refreshDue,localEnvironment } from './local-refresh.mjs';
import { openLocalDatabase } from './local-db.mjs';
const db=openLocalDatabase();
try {
  const result=await refreshDue(localEnvironment(db));
  console.log(JSON.stringify(result));
} finally {
  db.close();
}
