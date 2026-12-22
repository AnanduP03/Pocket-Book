# Browser smoke tests

Five end-to-end checks in real Chrome: signup and onboarding, quick log with Undo, add a bill and mark it paid, set a budget, and two-user isolation. Each test signs up its own throwaway user.

```sh
# A local replica set (transactions need one):
mongod --dbpath /tmp/pb-e2e --port 27099 --replSet rs0 &
mongosh --port 27099 --eval 'rs.initiate()'

E2E_MONGODB_URI="mongodb://127.0.0.1:27099/pocketbook_e2e?replicaSet=rs0" pnpm test:e2e
```

- Uses your installed Google Chrome (`channel: "chrome"`), so there's no browser download.
- The config refuses any `E2E_MONGODB_URI` that isn't localhost, and the helpers clear only the signup rate-limit counters in that database.
- Starts its own `next dev` on port 3470 (`E2E_PORT` to change).
