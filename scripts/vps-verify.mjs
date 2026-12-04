import { Client } from "ssh2";

const PASS = process.env.VPS_SSH_PASSWORD;
if (!PASS) process.exit(1);

const conn = new Client();
conn.on("ready", () => {
  conn.exec(
    `sleep 3
curl -s -m 15 http://127.0.0.1:9001/health || curl -s -m 15 http://127.0.0.1:9001/ || echo HEALTH_FAILED
echo ""
docker ps --filter name=mcq_ --format "{{.Names}} {{.Ports}}"
pm2 logs mcq-server --lines 25 --nostream || true
docker exec mcq_mongo mongosh -u root -p rootpass --authenticationDatabase admin mcqAnalysis --quiet --eval "db.users.countDocuments()"`,
    (err, stream) => {
      stream.on("data", (d) => process.stdout.write(d));
      stream.stderr.on("data", (d) => process.stderr.write(d));
      stream.on("close", (code) => {
        conn.end();
        process.exit(code ?? 0);
      });
    }
  );
}).connect({ host: "187.52.120.181", username: "root", password: PASS });
