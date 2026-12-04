/**
 * One-shot VPS deploy: upload backup, compose up, restore, fix redis URL hint, pm2 restart.
 * Usage (password via env — never commit):
 *   set VPS_SSH_PASSWORD=... && node scripts/vps-deploy-mongo.mjs
 */
import { Client } from "ssh2";
import SftpClient from "ssh2-sftp-client";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.join(__dirname, "..");

const HOST = process.env.VPS_HOST || "187.52.120.181";
const USER = process.env.VPS_SSH_USER || "root";
const PASS = process.env.VPS_SSH_PASSWORD;
const BACKUP_LOCAL =
  process.env.VPS_BACKUP_DIR ||
  path.join(SERVER_ROOT, "backups", "mongodb-20261027-095706");
const REMOTE_BACKUP = "/tmp/mcq-mongo-backup";

if (!PASS) {
  console.error("Set VPS_SSH_PASSWORD in the environment.");
  process.exit(1);
}

function sshExec(conn, command, timeoutMs = 600000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("SSH command timeout")), timeoutMs);
    conn.exec(command, (err, stream) => {
      if (err) {
        clearTimeout(timer);
        reject(err);
        return;
      }
      let stdout = "";
      let stderr = "";
      stream.on("data", (d) => {
        stdout += d.toString();
        process.stdout.write(d);
      });
      stream.stderr.on("data", (d) => {
        stderr += d.toString();
        process.stderr.write(d);
      });
      stream.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          reject(new Error(`Exit ${code}: ${stderr || stdout}`));
          return;
        }
        resolve(stdout);
      });
    });
  });
}

function connectSsh() {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn
      .on("ready", () => resolve(conn))
      .on("error", reject)
      .connect({ host: HOST, port: 22, username: USER, password: PASS });
  });
}

async function uploadDir(sftp, localDir, remoteDir) {
  await sftp.mkdir(remoteDir, true).catch(() => {});
  for (const name of fs.readdirSync(localDir)) {
    const localPath = path.join(localDir, name);
    const remotePath = `${remoteDir}/${name}`;
    const stat = fs.statSync(localPath);
    if (stat.isDirectory()) {
      await uploadDir(sftp, localPath, remotePath);
    } else {
      await sftp.fastPut(localPath, remotePath);
    }
  }
}

async function main() {
  if (!fs.existsSync(BACKUP_LOCAL)) {
    throw new Error(`Local backup not found: ${BACKUP_LOCAL}`);
  }

  console.log("==> Uploading backup via SFTP...");
  const sftp = new SftpClient();
  await sftp.connect({ host: HOST, port: 22, username: USER, password: PASS });
  await sftp.rmdir(REMOTE_BACKUP, true).catch(() => {});
  await uploadDir(sftp, BACKUP_LOCAL, REMOTE_BACKUP);
  await sftp.end();

  const conn = await connectSsh();
  try {
    console.log("\n==> VPS audit...");
    await sshExec(
      conn,
      `set -e
echo "--- docker ---"; docker --version; docker compose version
echo "--- pm2 ---"; pm2 list || true
echo "--- containers ---"; docker ps -a --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | head -20
echo "--- listeners ---"; ss -lntp | egrep ':(9001|6379|27017|27018)\\b' || true
echo "--- find server ---"; find /root /var/www /home -maxdepth 4 -name docker-compose.yml 2>/dev/null | head -10`
    );

    const findServer = await sshExec(
      conn,
      `for d in /root/mcq* /root/*server* /var/www/*/server /home/*/server; do
  [ -f "$d/docker-compose.yml" ] && echo "$d" && break
done
find /root -maxdepth 3 -type f -name docker-compose.yml 2>/dev/null | head -1 | xargs -r dirname`
    );
    const serverDir =
      findServer
        .trim()
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .pop() || "/root/server";

    console.log(`\n==> Using server dir: ${serverDir}`);

    console.log("\n==> Stopping PM2 (write freeze)...");
    await sshExec(conn, `pm2 stop all || true`);

    console.log("\n==> Patch compose localhost bind + docker compose up...");
    const composeUp = [
      `cd "${serverDir}"`,
      "grep -q '127.0.0.1:' docker-compose.yml || sed -i 's|\"\\${MONGO_PORT:-27017}:27017\"|\"127.0.0.1:\\${MONGO_PORT:-27017}:27017\"|; s|\"\\${REDIS_PORT:-6379}:6379\"|\"127.0.0.1:\\${REDIS_PORT:-6379}:6379\"|' docker-compose.yml || true",
      "docker compose up -d mongo redis",
      "sleep 5",
      "docker exec mcq_mongo mongosh -u root -p rootpass --authenticationDatabase admin --eval 'db.adminCommand(\"ping\").ok'",
    ].join(" && ");
    await sshExec(conn, composeUp);

    console.log("\n==> mongorestore...");
    await sshExec(
      conn,
      `set -e
DUMP="${REMOTE_BACKUP}/dump/mcqAnalysis"
docker cp "$DUMP" mcq_mongo:/tmp/mcq-restore-mcqAnalysis
docker exec mcq_mongo mongorestore --username root --password rootpass --authenticationDatabase admin --drop --db mcqAnalysis /tmp/mcq-restore-mcqAnalysis
docker exec mcq_mongo mongosh -u root -p rootpass --authenticationDatabase admin mcqAnalysis --quiet --eval 'const names=db.getCollectionNames().filter(n=>!n.startsWith("system.")).sort(); const out={}; names.forEach(n=>out[n]=db.getCollection(n).countDocuments()); print(EJSON.stringify(out));'`,
      900000
    );

    console.log("\n==> Fix REDIS_URL in .env for PM2 on host...");
    await sshExec(
      conn,
      `cd "${serverDir}" && if [ -f .env ]; then
  grep -q '^REDIS_URL=redis://127.0.0.1:6379' .env || sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://127.0.0.1:6379|' .env
  grep -E '^(MONGODB_URL|MONGO_PORT|REDIS_URL)=' .env || true
fi`
    );

    console.log("\n==> PM2 restart + health...");
    await sshExec(
      conn,
      `cd "${serverDir}" && pm2 restart all --update-env
sleep 10
curl -s -m 60 http://127.0.0.1:9001/health || curl -s -m 10 http://127.0.0.1:9001/ || pm2 describe mcq-server`,
      120000
    );

    console.log("\n==> Compare to atlas-collection-counts.json...");
    await sshExec(
      conn,
      `node -e "
const fs=require('fs'); const {execSync}=require('child_process');
const ref=JSON.parse(fs.readFileSync('${REMOTE_BACKUP}/atlas-collection-counts.json','utf8'));
const out=execSync('docker exec mcq_mongo mongosh -u root -p rootpass --authenticationDatabase admin mcqAnalysis --quiet --eval \\\"const names=db.getCollectionNames().filter(n=>!n.startsWith(\\\\\\\"system.\\\\\\\")).sort(); const o={}; names.forEach(n=>o[n]=db.getCollection(n).countDocuments()); print(JSON.stringify(o));\\\"',{encoding:'utf8'});
const local=JSON.parse(out.trim());
const bad=Object.keys(ref).filter(k=>ref[k]!==local[k]).map(k=>k+': ref='+ref[k]+' local='+(local[k]??'missing'));
if(bad.length){console.error('MISMATCH',bad); process.exit(1);}
console.log('All collection counts match reference. Total docs:',Object.values(local).reduce((a,b)=>a+b,0));
"`
    );
  } finally {
    conn.end();
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
