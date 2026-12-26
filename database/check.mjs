import { withCluster } from "./cluster.mjs";

await withCluster(({ psql }) => psql("check.sql"));
console.log(
  "Passed split logs, valid amounts, account isolation and deletion.",
);
