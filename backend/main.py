"""EcoSort API. One photo in, one material guess saved to MySQL."""

import pymysql
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import db
from model import LABELS, MAX_BYTES, REVIEW_SCORE, BadImage, predict

app = FastAPI(title="EcoSort")


class Review(BaseModel):
    feedback: str


@app.exception_handler(pymysql.MySQLError)
def database_down(request: Request, error: pymysql.MySQLError):
    return JSONResponse({"detail": "The database is not available."}, status_code=503)


@app.get("/api/health")
def health():
    db.check()
    return {"status": "ok"}


@app.get("/api/model")
def model_info():
    return {"labels": LABELS, "review_score": REVIEW_SCORE}


@app.post("/api/scans", status_code=201)
def new_scan(file: UploadFile = File(...)):
    data = file.file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Please use a photo smaller than 8 MB.")
    try:
        result = predict(data)
    except BadImage as error:
        raise HTTPException(400, str(error)) from error
    return db.add_scan(result)


@app.get("/api/scans")
def scans(page: int = 1, per_page: int = 10):
    page = max(page, 1)
    per_page = min(max(per_page, 1), 50)
    return db.list_scans(page, per_page)


@app.get("/api/scans/{scan_id}")
def scan(scan_id: int):
    row = db.find_scan(scan_id)
    if row is None:
        raise HTTPException(404, "Scan not found.")
    return row


@app.patch("/api/scans/{scan_id}")
def review(scan_id: int, body: Review):
    if body.feedback not in LABELS:
        raise HTTPException(400, "Choose one of the material labels.")
    row = db.set_feedback(scan_id, body.feedback)
    if row is None:
        raise HTTPException(404, "Scan not found.")
    return row


@app.delete("/api/scans/{scan_id}", status_code=204)
def remove(scan_id: int):
    if not db.delete_scan(scan_id):
        raise HTTPException(404, "Scan not found.")


@app.get("/api/stats")
def stats():
    return db.stats()
