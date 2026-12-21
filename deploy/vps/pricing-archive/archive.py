"""Run on the Railor VPS. Copy first, verify both stores, retire only matching rows."""
import argparse
from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile

import psycopg2
from store import Cloud, KINDS, pack, sha, unpack

DB = Path("pricing.sqlite")
MIN_FREE = 12 * 1024**3


def database(path):
    db = sqlite3.connect(path)
    db.execute("PRAGMA synchronous=FULL")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS history(
          kind TEXT NOT NULL, id TEXT NOT NULL, digest TEXT NOT NULL,
          day TEXT NOT NULL, provider TEXT, backup TEXT NOT NULL, body BLOB NOT NULL,
          PRIMARY KEY(kind,id,digest));
        CREATE INDEX IF NOT EXISTS by_day ON history(kind,day,provider);
        CREATE INDEX IF NOT EXISTS by_pack ON history(backup);
    """)
    return db


def check(db):
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("archive integrity check failed")


def insert(db, name, data):
    with db:
        db.executemany("INSERT INTO history VALUES(?,?,?,?,?,?,?) "
                       "ON CONFLICT(kind,id,digest) DO NOTHING", unpack(name, data))


def restore(cloud, path):
    if path.exists():
        raise FileExistsError("restore requires a new file")
    db = database(path)
    count = 0
    for name in cloud.names():
        insert(db, name, cloud.get(name))
        count += 1
    if not count:
        raise ValueError("no backups found")
    check(db)
    print("Restored", count, "packs", db.execute(
        "SELECT kind,count(*) FROM history GROUP BY kind").fetchall(), flush=True)
    db.close()


def verify(db, cloud, names):
    # Decode the off-site objects into a separate database. Compare every byte,
    # including older revisions. No trust in upload status or a local manifest.
    with tempfile.TemporaryDirectory(dir=".") as folder:
        test = database(Path(folder) / "test.sqlite")
        try:
            for name in sorted(names):
                insert(test, name, cloud.get(name))
                count = 0
                for key, digest, body in db.execute(
                        "SELECT id,digest,body FROM history WHERE backup=?", (name,)):
                    if sha(body) != digest or not test.execute(
                            "SELECT 1 FROM history WHERE kind=? AND backup=? AND id=? AND digest=? AND body=?",
                            (name.split('/')[-2], name, key, digest, body)).fetchone():
                        raise ValueError("restored backup differs from VPS")
                    count += 1
                if not count:
                    raise ValueError("missing pack")
            check(test)
        finally:
            test.close()


def chunks(items, size):
    for pos in range(0, len(items), size):
        yield items[pos:pos+size]


def source():
    path = Path(os.environ["CREDENTIALS_DIRECTORY"]) / "db"
    conn = psycopg2.connect(path.read_text().strip(), connect_timeout=15,
                            application_name="railor-pricing-archive")
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute("SET timezone='UTC'; SET datestyle='ISO, YMD'; "
                    "SET statement_timeout='150s'; SET lock_timeout='2s'")
        cur.execute("SELECT current_user, has_table_privilege(current_user,'public.users','select'),"
                    "has_table_privilege(current_user,'public.source_snapshots','delete')")
        if cur.fetchone() != ("railor_archive", False, False):
            raise ValueError("incorrect database role")
    return conn


def sync(cur, db, cloud, kind):
    # Scan small fingerprints, including old dates, to catch late arrivals and
    # revisions. Only transfer bodies that are missing from the local history.
    cur.execute(f"SELECT id, encode(sha256(convert_to(body,'UTF8')),'hex'), eligible "
                f"FROM railor_archive.{kind}")
    manifest = cur.fetchall()
    # Only the live window fits in memory. The VPS may hold years of older rows.
    def existing(key, digest):
        return db.execute("SELECT backup FROM history WHERE kind=? AND id=? AND digest=?",
                          (kind, key, digest)).fetchone()

    need = sorted(key for key, digest, _ in manifest if not existing(key, digest))
    written = set()
    print(kind, len(manifest), "source rows,", len(need), "new versions", flush=True)
    for ids in chunks(need, 3000):
        if shutil.disk_usage(".").free < MIN_FREE:
            raise OSError("VPS reserve reached")
        cur.execute(f"SELECT body FROM railor_archive.{kind} WHERE id=ANY(%s::uuid[]) ORDER BY id", (ids,))
        bodies = [row[0].encode() for row in cur]
        if len(bodies) != len(ids):
            raise ValueError("source changed while copying")
        name, data = pack(kind, bodies)
        cloud.put(name, data)
        insert(db, name, data)
        written.add(name)
        print(kind, "saved", len(bodies), "rows", flush=True)
    pending = []
    for key, digest, eligible in manifest:
        local = existing(key, digest)
        if not local:
            # A live upsert raced the manifest. It stays in Cloud SQL for the next run.
            if eligible:
                raise ValueError("eligible row changed")
            continue
        if eligible:
            pending.append((key, digest, local[0]))
    return pending, written, len(manifest)


def run(cloud, retire=False, full=False, limit=None):
    if retire and not DB.is_file():
        raise FileNotFoundError("restore VPS archive before enabling retention")
    if shutil.disk_usage(".").free < MIN_FREE + (DB.stat().st_size if full and DB.exists() else 0):
        raise OSError("VPS reserve reached")
    with closing(database(DB)) as db, closing(source()) as conn:
        copy_and_verify(db, conn, cloud, retire, full, limit)


def copy_and_verify(db, conn, cloud, retire, full, limit):
    cur = conn.cursor()
    cur.execute("SELECT * FROM railor_archive.capacity")
    used, cap = cur.fetchone()
    pct = round(100 * used / cap, 2)
    if pct >= 70:
        # Historical log event identifier retained for existing Cloud Monitoring policies.
        cloud.log("neon_capacity", "ERROR" if pct >= 85 else "WARNING", percent=pct)
    pending, names, counts = {}, set(), {}
    for kind in KINDS:
        rows, written, counts[kind] = sync(cur, db, cloud, kind)
        pending[kind] = rows[:limit]
        names.update(written)
        names.update(r[2] for r in pending[kind])
    check(db)
    if full:
        names.update(row[0] for row in db.execute("SELECT DISTINCT backup FROM history"))
    verify(db, cloud, names)
    print("Verified", len(names), "packs. Eligible", {k: len(v) for k,v in pending.items()}, flush=True)
    removed = defaultdict(int)
    if retire:
        for kind, rows in pending.items():
            for batch in chunks(rows, 500):
                ids, hashes, _ = zip(*batch)
                cur.execute("SELECT railor_archive.retire(%s,%s::uuid[],%s::text[])",
                            (kind, list(ids), list(hashes)))
                removed[kind] += cur.fetchone()[0]
            print(kind, "retired", removed[kind], flush=True)
    cloud.log("archive_complete" if retire else "copy_verified", counts=counts,
              retired=dict(removed), packs=len(names), percent=pct)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--restore", type=Path)
    mode.add_argument("--retire", action="store_true")
    parser.add_argument("--full", action="store_true")
    parser.add_argument("--weekly-check", action="store_true")
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    cloud = Cloud()
    try:
        if args.restore:
            restore(cloud, args.restore)
        else:
            import fcntl
            with open(".archive.lock", "a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                now = datetime.now(timezone.utc)
                weekly = args.weekly_check and now.weekday() == 6 and now.hour < 12
                run(cloud, args.retire, args.full or weekly, args.limit)
    except Exception as exc:
        cloud.log("archive_failed", "ERROR", reason=type(exc).__name__)
        raise SystemExit("Archive stopped: " + type(exc).__name__ + " " + str(getattr(exc, 'pgcode', '')))
