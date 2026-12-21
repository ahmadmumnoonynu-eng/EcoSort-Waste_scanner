"""All SQL lives here. One table, a few short queries."""

import json
import os

import pymysql


def connect():
    return pymysql.connect(
        host=os.getenv("DB_HOST", "db"),
        user="ecosort",
        password=os.getenv("DB_PASSWORD", ""),
        database="ecosort",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True,
    )


def shape(row):
    """Turn a database row into plain JSON values for the API."""
    row["top3"] = json.loads(row["top3"])
    row["score"] = round(float(row["score"]), 3)
    row["needs_review"] = bool(row["needs_review"])
    row["created_at"] = row["created_at"].strftime("%Y-%m-%d %H:%M")
    return row


def check():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT 1")


def add_scan(result):
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO scans (predicted, score, top3, needs_review) VALUES (%s, %s, %s, %s)",
            (
                result["predicted"],
                result["score"],
                json.dumps(result["top3"]),
                result["needs_review"],
            ),
        )
        new_id = cur.lastrowid
    return find_scan(new_id)


def find_scan(scan_id):
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT * FROM scans WHERE id=%s", (scan_id,))
        row = cur.fetchone()
    return shape(row) if row else None


def list_scans(page, per_page):
    offset = (page - 1) * per_page
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) AS total FROM scans")
        total = cur.fetchone()["total"]
        cur.execute("SELECT * FROM scans ORDER BY id DESC LIMIT %s OFFSET %s", (per_page, offset))
        rows = cur.fetchall()
    return {"items": [shape(r) for r in rows], "page": page, "per_page": per_page, "total": total}


def set_feedback(scan_id, feedback):
    with connect() as conn, conn.cursor() as cur:
        cur.execute("UPDATE scans SET feedback=%s WHERE id=%s", (feedback, scan_id))
    return find_scan(scan_id)


def delete_scan(scan_id):
    with connect() as conn, conn.cursor() as cur:
        return cur.execute("DELETE FROM scans WHERE id=%s", (scan_id,)) == 1


def stats():
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT COUNT(*) AS total,
                      SUM(needs_review = 1 AND feedback IS NULL) AS waiting,
                      SUM(feedback IS NOT NULL) AS reviewed,
                      SUM(feedback IS NOT NULL AND feedback <> predicted) AS corrected
               FROM scans"""
        )
        counts = cur.fetchone()
        cur.execute("SELECT predicted, COUNT(*) AS n FROM scans GROUP BY predicted")
        by_material = {row["predicted"]: row["n"] for row in cur.fetchall()}
    return {
        "total": counts["total"],
        "waiting": int(counts["waiting"] or 0),
        "reviewed": int(counts["reviewed"] or 0),
        "corrected": int(counts["corrected"] or 0),
        "by_material": by_material,
    }
