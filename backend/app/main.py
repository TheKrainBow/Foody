from fastapi import FastAPI, HTTPException

from app import auth, household, recipes, weeks
from app.errors import http_exception_handler

app = FastAPI(title="Foody", docs_url=None, redoc_url=None, openapi_url=None)
app.add_exception_handler(HTTPException, http_exception_handler)
app.include_router(auth.router)
app.include_router(household.router)
app.include_router(recipes.router)
app.include_router(weeks.router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
