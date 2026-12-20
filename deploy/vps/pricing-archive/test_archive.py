import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, MagicMock
from uuid import uuid4

import archive
from store import pack, sha


class Bucket(dict):
    def get(self, name):
        return self[name]

    def put(self, name, data):
        self.setdefault(name, data)

    def names(self):
        return list(self.keys())


class StorageTest(unittest.TestCase):
    def test_missing_backup_stops_retirement_even_for_an_existing_local_record(self):
        cloud = Bucket()
        key = str(uuid4())
        body = json.dumps(dict(id=key, observed_on="2026-11-01", provider_slug="test")).encode()
        name, data = pack("quotes", [body])
        conn = MagicMock()
        cur = conn.cursor.return_value
        cur.fetchone.return_value = (500, 1000)
        cur.fetchall.side_effect = [[(key, sha(body), True)], []]
        with tempfile.TemporaryDirectory() as temp, patch.object(archive, "source", return_value=conn), \
                patch.object(archive, "DB", Path(temp)/"pricing.sqlite"), patch.object(archive, "MIN_FREE", 0):
            db = archive.database(archive.DB)
            archive.insert(db, name, data)
            db.close()
            with self.assertRaises(KeyError):
                archive.run(cloud, retire=True)
            self.assertFalse(any("retire(" in call.args[0] for call in cur.execute.call_args_list))

    def test_verified_restore_and_corruption(self):
        cloud = Bucket()
        key = str(uuid4())
        with tempfile.TemporaryDirectory() as temp:
            db = archive.database(Path(temp)/"archive.sqlite")
            for changed in (1, 2):
                row = json.dumps(dict(id=key, observed_on="2026-11-01", provider_slug="test",
                                      amount=changed)).encode()
                name, data = pack("quotes", [row])
                cloud.put(name, data)
                for _ in range(2):
                    archive.insert(db, name, data)
            archive.verify(db, cloud, cloud.names())
            path = Path(temp)/"restored.sqlite"
            archive.restore(cloud, path)
            other = archive.database(path)
            self.assertEqual(other.execute("SELECT count(*) FROM history").fetchone(), (2,))
            other.close()
            cloud[name] = data[:-4]
            with self.assertRaises((OSError, EOFError, ValueError)):
                archive.verify(db, cloud, cloud.names())
            cloud[name] = data
            db.execute("UPDATE history SET body=? WHERE digest=?", (b"damaged", sha(row)))
            with self.assertRaises(ValueError):
                archive.verify(db, cloud, cloud.names())
            db.close()


@unittest.skipUnless(os.environ.get("ARCHIVE_TEST_PORT"), "requires disposable localhost PostgreSQL")
class PostgresTest(unittest.TestCase):
    def test_retention(self):
        c = archive.psycopg2.connect(host="127.0.0.1", port=os.environ["ARCHIVE_TEST_PORT"],
                                     user="testonly", dbname="postgres")
        self.addCleanup(c.close)
        cur = c.cursor()
        cur.execute("""
          SET LOCAL timezone='UTC';
          SET LOCAL neon.max_cluster_size='1GB';
          CREATE ROLE railor_archive;
          CREATE TABLE source_documents(id integer PRIMARY KEY,parser text);
          CREATE TABLE source_snapshots(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
           source_document_id int, fetched_at timestamptz, raw_payload jsonb, storage_path text, extracted_text text);
          CREATE TABLE evidence(snapshot_id uuid references source_snapshots);
          CREATE TABLE quote_snapshots(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
           source_currency text DEFAULT 'USD', destination_currency text DEFAULT 'GBP',
           profile text DEFAULT 'personal', observed_on date, observed_at timestamptz, provider_slug text DEFAULT 'test');
          INSERT INTO source_documents VALUES(1,'public_calculator_quote'),(2,'fee_watch');
          INSERT INTO source_snapshots(source_document_id,fetched_at,raw_payload)
          SELECT doc,now()-age*interval '1 hour',jsonb_build_object('kind',kind,'row','{}'::jsonb)
          FROM (VALUES(1,48,'public_calculator_quote'),(1,49,'public_calculator_quote'),
            (1,1,'public_calculator_quote'),(2,70,'public_calculator_quote'),(1,70,'fee_watch'),
            (1,60,'public_calculator_quote')) x(doc,age,kind);
          INSERT INTO evidence SELECT id FROM source_snapshots WHERE fetched_at=now()-interval '60 hours';
          INSERT INTO quote_snapshots(observed_on,observed_at)
          SELECT current_date-n,now()-n*interval '1 day' FROM unnest(array[89,90,91,92]) n;
          INSERT INTO quote_snapshots(observed_on,observed_at,profile)
          SELECT current_date-n,now()-n*interval '1 day','business' FROM unnest(array[100,101,102]) n;
        """)
        cur.execute(Path(__file__).with_name("access.sql").read_text())
        cur.execute("GRANT EXECUTE ON FUNCTION railor_archive.retire(text,uuid[],text[]) TO railor_archive")
        cur.execute("SET LOCAL ROLE railor_archive")
        for kind, expected in (("quotes", 3), ("raw", 1)):
            cur.execute(f"SELECT id,body,eligible FROM railor_archive.{kind}")
            rows = cur.fetchall()
            self.assertEqual(sum(eligible for _,_,eligible in rows), expected)
            keys = [key for key,_,_ in rows]
            hashes = [sha(body.encode()) for _,body,_ in rows]
            for digests, count in ((["bad"]*len(keys),0), (hashes,expected), (hashes,0)):
                cur.execute("SELECT railor_archive.retire(%s,%s::uuid[],%s::text[])", (kind, keys, digests))
                self.assertEqual(cur.fetchone(), (count,))
        cur.execute("RESET ROLE; SELECT count(*) FROM source_snapshots")
        self.assertEqual(cur.fetchone(), (5,))
        c.rollback()


if __name__ == "__main__":
    unittest.main()
