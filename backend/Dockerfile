FROM python:3.12-slim

WORKDIR /app

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Backend code, and the model code with its files, sit side by side in /app,
# so main.py can still say "from model import predict".
COPY backend/main.py backend/db.py ./
COPY ml/model.py ml/evaluate.py ./
COPY ml/models ./models
COPY backend/tests ./tests

RUN useradd --no-create-home app
USER app

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
